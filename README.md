# C109 MAP

Comic Market 109(2026-12-29 ~ 31)展台地图 App,动漫像素风界面。非官方应用。当前以 Android 为准(iOS 代码仍在,本版未验证)。

功能:展台/出演列表与筛选(日期、馆、类型、搜索)、展台详情(COS / 无料 / 活动 / 合照)、西 3/4 与南 3/4 展位地图(点展位弹出当天的 Coser、角色、时段和状态)、会场内外 COS 摄影区地图(开放时间和已公开的出场名单)、收藏与当日时间表、离线可用。

## 数据与图片使用权:已由主人确认

数据来自 <https://c109-cos-photo-watch.mellowcastle64.chatgpt.site/>(源码仓库:<https://github.com/KIRITOSAKURA/c109-cos-map>,仓库里没有许可证文件),图片直接引用各外站(X、PR TIMES、各厂商官网等),展台坐标和中文名提取自该页面源码。

原网页的数据和图片是主人自己的或已获许可(主人于 2026-12-13 确认)。

## 运行

需要 Node 22+。Android 需要 JDK 17(`brew install openjdk@17`)和 Android SDK。

```sh
npm install
npm run android    # 编译并装到 Android 模拟器/手机(开发版;需设好 JAVA_HOME、ANDROID_HOME)
npm run typecheck
npm test
```

## Android:给朋友的 APK

```sh
npm run apk        # 产物:dist/c109-map-<版本>.apk
```

独立的 release 包,不依赖开发服务器,支持 arm64-v8a 和 armeabi-v7a 手机。把 APK 文件直接发给朋友,对方点开后按提示允许"安装未知来源应用"即可。

- 首次打包会在 `credentials/` 生成签名密钥(已 gitignore)。**请备份**:以后的更新必须用同一把,否则朋友要卸载重装(收藏会丢)。
- 发新版前把 `app.json` 的 `expo.version` 调高,并加上/调高 `expo.android.versionCode`。

## iOS:装到自己的 iPhone(可选)

本版只在 Android 上验证过。iOS 需要 Xcode 和 CocoaPods。不走 TestFlight,也不上架。用 Xcode 直接签名安装:

1. Xcode → Settings → Accounts 登录 Apple ID。付费开发者账号签的包有效期 1 年;免费账号只有 **7 天**,过期要重装(活动在 12/29–31,免费账号请在 12/25 之后再装)。
2. iPhone 用数据线连 Mac,手机上点"信任";打开 设置 → 隐私与安全性 → 开发者模式(会重启)。
3. 生成原生工程并在 Xcode 里选团队:

   ```sh
   npx expo prebuild -p ios
   open ios/C109MAP.xcworkspace
   ```

   在 target C109MAP → Signing & Capabilities 勾选 *Automatically manage signing*,Team 选自己的账号。
4. 回到终端装 release 版(不需要开发服务器):

   ```sh
   npx expo run:ios --device --configuration Release
   ```

5. 免费账号首次打开前,在 设置 → 通用 → VPN 与设备管理 里信任开发者证书。

如果 `com.c109map.app` 这个 Bundle ID 提示已被占用,改 `app.json` 的 `ios.bundleIdentifier` 后从第 3 步重来。

## 数据更新

- App 启动、回到前台、以及打开期间每 90 秒请求一次 `/api/events`;成功后缓存在本机。安装包里内置一份快照,第一次打开就断网也能用。
- 摄影区的官方会场图直连 comiket.co.jp;场外防灾公园示意图和限制事项文字是照网页手工移植的(`src/components/PhotoAreas.tsx`),网页改了要手动跟。
- 图片看过一次就缓存在磁盘;「资料」页可一次预下载全部图片。
- 展台坐标、中文名、归并表、关注名单、官方链接、摄影区范围和开放时间写死在来源页面里,用脚本重新提取(顺带更新内置快照):

  ```sh
  npm run data:update
  npm test
  ```

  脚本把页面脚本解析成语法树、只读取字面量,从不执行页面代码。页面结构变了会报错而不是写入坏数据。**这部分静态资料要重新打包才会生效**;只有 `/api/events` 的内容是在线更新的,新展台若没有坐标会出现在列表里但不在地图上。

## 界面与素材

- 图标、吉祥物(拿相机的猫)和启动图是本项目原创,源数据在 `src/art/sprites.json`,改完跑 `node scripts/make-art.mjs` 重新生成 PNG。
- 字体是[缝合像素字体 Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font) 12px 比例版(简中字形,含日文假名与汉字),SIL OFL 1.1,允许随 APK 分发;许可文本在 `assets/fonts/OFL.txt` 和 `assets/fonts/LICENSES/`。个别符号字体里没有,回退到系统字体。

## 目录

```
scripts/extract.mjs     数据提取
scripts/build-apk.sh    打 APK
scripts/make-art.mjs    生成图标和启动图
assets/fonts/           像素字体与许可
src/art/                原创像素素材
src/data/               生成的数据(不要手改)
src/lib/                归并/筛选/地图换算(纯函数,tests/ 覆盖)
src/state/              数据缓存、收藏、筛选
src/app/                页面(expo-router)
src/components/         列表卡片、地图、图片
```
