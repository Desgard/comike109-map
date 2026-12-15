# 热更新(EAS Update)

App 用 `expo-updates` 从 EAS 拉 JS 和资源的更新,项目:<https://expo.dev/accounts/devguajps-team/projects/c109-map>。
安装包仍然在本机构建(`npm run apk` / `npm run ipa`),不走 EAS Build。

## 首次启用

**已经装在用户手机上的 1.8.5 及更早版本里没有 expo-updates,收不到任何热更新。**
要先提升 `expo.version`(以及 versionCode / buildNumber),发一个带 expo-updates 的新包(GitHub Release / TestFlight),
用户装上之后,针对这个版本推送的更新才会生效。

## 推送

1. 本机登录一次:`npx eas-cli login`。令牌不要写进仓库、提交或聊天。
2. 工作区要干净,并且停在想发布的提交上(`eas update` 打包的是**当前目录里的文件**,未提交的改动也会被发出去)。
3. `credentials/` 里要有 Firebase 配置文件(`app.config.js` 会检查)。
4. 推送:

   ```sh
   npm run update -- "修复展台搜索"
   ```

   等价于 `eas update --channel production --environment production --input-dir .expo/eas-update --non-interactive --message "…"`。
   导出目录特意放在 `.expo/` 下:`eas update` 默认导出到 `dist/`,而本项目的 `dist/` 放着 APK / ipa 产物。

想先验证、不影响用户,发到测试分支(没有渠道指向它,线上 App 不会收到):

```sh
npx eas-cli update --branch test-setup --environment production --input-dir .expo/eas-update --non-interactive --message "test"
```

## 用户什么时候看到

- App 冷启动时在后台检查并下载(`checkAutomatically: ON_LOAD`,`fallbackToCacheTimeout: 0`),启动不等网络。
- 下载好的更新在**下一次冷启动**应用,不会强制重启。
- 离线或请求失败时,用已缓存的更新,没有就用安装包自带的 JS。
- 「资料」页版本号下面有一行小字显示当前是自带内容、在线更新,还是已下载待生效。
- 「资料」页的「检查更新」先查有没有新安装包,没有再查并下载热更新,下完可以「立即重启」或「稍后」(稍后即下次冷启动生效)。
- 开发构建(`__DEV__`)不检查更新。

## 什么能热更,什么必须发新包

可以热更:JS / TS 代码、界面、文案与 i18n、随 JS 打包的数据和图片。

必须提升版本号并发新包:

- 新增、删除或升级带原生代码的模块(包括新装一个 expo-* 原生库),以及 `modules/` 下的原生代码
- Expo SDK / React Native 升级
- 新增或修改系统权限及其说明文案、Info.plist、AndroidManifest
- config plugin(含 `plugins/`)、`app.config.js` 里影响原生工程的部分
- App 图标、名称、启动图、原生内嵌字体、scheme、bundle id / package
- `updates` 配置本身(url、channel、检查策略)

## runtimeVersion 规则

`runtimeVersion` 是 `{ "policy": "appVersion" }`,即等于 `app.json` 的 `expo.version`。
更新只会发给 runtimeVersion 完全相同的安装包:在 `1.9.0` 上推的更新,`1.9.1` 的包收不到。

- **只要有原生改动,就必须改 `expo.version`。** 这个策略不会检测原生差异;版本号没改就推送依赖新原生代码的 JS,旧包会崩溃。
  只改 versionCode / buildNumber 不算,runtimeVersion 不会变。
- 代码里已经合入了还没发版的原生改动时,不要用当前版本号往 production 推;从已发版的提交(或它的修复分支)上推。
- 只有热更内容时不要改 `expo.version`,否则现有安装包收不到。
- Android 和 iOS 共用版本号,一次推送默认两端都发;只发一端加 `-p ios` 或 `-p android`。

## 渠道

渠道由 `app.json` 的 `updates.requestHeaders["expo-channel-name"]` 写死为 `production`
(本地构建没有 eas.json 的 build profile)。`prebuild` 时写入 `Expo.plist` 和 `AndroidManifest.xml`。

## 回滚

先找到出问题的更新组 ID:

```sh
npx eas-cli update:list --branch production
```

- 撤掉最新一次推送(回到它之前的那次;之前没有就回到安装包自带的 JS):

  ```sh
  npx eas-cli update:rollback <groupId> -m "回滚:原因"
  ```

- 或者把某个已知正常的更新组重新发布一次:

  ```sh
  npx eas-cli update:republish --group <groupId> -m "回到上一个版本"
  ```

- 或者 `git revert` 之后照常 `npm run update -- "..."`。

回滚同样是「下次检查时下载、再下次冷启动生效」,用户可能要重开两次 App。
