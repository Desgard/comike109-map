# 热更新(EAS Update)

App 用 `expo-updates` 从 EAS 拉 JS 和资源的更新,项目:<https://expo.dev/accounts/devguajps-team/projects/c109-map>。
安装包仍然在本机构建(`npm run apk` / `npm run ipa`),不走 EAS Build。

## 首次启用

**已经装在用户手机上的 1.8.5 及更早版本里没有 expo-updates,收不到任何热更新**,要先装 1.9.0 起的安装包。

## 推送

1. 本机登录一次:`npx eas-cli login`。令牌不要写进仓库、提交或聊天。
2. 确认这次推给谁:`app.json` 的 `expo.runtimeVersion` 必须等于目标安装包的 runtime 号,并且从那次构建以来没有原生改动(见下面「runtimeVersion 规则」)。
3. 工作区要干净,并且停在想发布的提交上(`eas update` 打包的是**当前目录里的文件**,未提交的改动也会被发出去)。
4. `credentials/` 里要有 Firebase 配置文件(`app.config.js` 会检查)。
5. 推送:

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

版本号平时固定不动(现在是 1.9.0;iOS TestFlight 上新版本号会触发 Beta 审核)。三种情况:

| 这次改了什么 | 做法 | `expo.version` | versionCode / buildNumber | `expo.runtimeVersion` |
| --- | --- | --- | --- | --- |
| 只有 JS / TS、界面、文案与 i18n、随 JS 打包的数据和图片 | 只推热更新 | 不动 | 不动 | **不动** |
| 有原生改动 | 发同版本号的新构建 | 不动 | 递增 | **换新号**(`1.9.0` → `1.9.0-2` → `1.9.0-3`) |
| 主人决定发大版本 | 发新版本 | 升(如 `1.10.0`) | 递增 | 换成新版本号(`1.10.0`) |

以下都算原生改动:

- 新增、删除或升级带原生代码的模块(包括新装一个 expo-* 原生库),以及 `modules/` 下的原生代码
- Expo SDK / React Native 升级
- 新增或修改系统权限及其说明文案、Info.plist、AndroidManifest
- config plugin(含 `plugins/`)、`app.config.js` 里影响原生工程的部分、`firebase.json`
- App 图标、名称、启动图、原生内嵌字体、scheme、bundle id / package
- `updates` 配置本身(url、channel、检查策略)

判断有没有动原生:和这一端**上一次构建的标签**比,看下面这些路径的 diff(版本号、构建号、纯 JS 依赖的变化不算;拿不准就当作动了):

```sh
git diff <上次构建的标签>..HEAD -- package.json package-lock.json app.json app.config.js firebase.json \
  plugins modules assets/fonts assets/icon.png assets/splash-icon.png 'assets/android-icon-*'
```

## runtimeVersion 规则

`app.json` 的 `expo.runtimeVersion` 是手写的字符串(现在是 `"1.9.0"`),和 `expo.version` 无关,不用 `policy`。
更新只会发给 runtime 号完全相同的安装包;没有任何东西会自动检测原生差异。

- **动了原生就必须在打包前换 runtime 号,和原生改动一起提交。** 只递增 versionCode / buildNumber 不会改变 runtime,忘了换就会把不兼容的 JS 推给旧 build,导致闪退。
- **只改 JS 时不要换**,否则现有安装包收不到。
- 换号之后,main 上推的更新只到新 build;还要给旧 build 修问题时,从旧 runtime 的提交(或它的修复分支)上推。
- 换号之前,把旧 build 还需要的 JS 先推出去(尤其是「检查更新」相关的:旧 build 要靠它得知有新 APK)。
- runtime 号是两端共用的。只有一端动了原生、又不想让另一端断掉热更新时,只给那一端加 `expo.android.runtimeVersion` 或 `expo.ios.runtimeVersion`(优先于顶层的值)。
- 一次推送默认两端都发;只发一端加 `-p ios` 或 `-p android`。

查看当前两端解析出的 runtime 号:

```sh
npx expo-updates runtimeversion:resolve --platform ios
npx expo-updates runtimeversion:resolve --platform android
```

## 同版本号新构建怎么被发现

Android 的「检查更新」先比版本号,版本号相同再比 versionCode。远端的 versionCode 写在 Latest Release 里
APK 附件的 label 上(`c109-map-1.9.0.apk (versionCode 19)`),附件名和标签都不变,所以旧客户端照常工作;
label 或本机 build 号读不到时只比版本号。iOS 只比版本号,新 build 由 TestFlight 自己通知。发布步骤见 `/publish` 技能。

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
