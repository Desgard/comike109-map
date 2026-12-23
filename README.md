# コ米ケ109

> **不要米的 c109 信息!**

Comic Market 109(2026-12-29 ~ 31)展台地图 App,动漫像素风界面。非官方应用。支持 Android 和 iOS(含折叠屏 iPhone Duo)。

功能:

- **展台与出演**:展台/出演列表与筛选(日期、馆、类型)、中日英与罗马字搜索联想、按展馆/A–Z/五十音排序;展台详情(COS / 无料 / 活动 / 合照);已公布的出场顺序和同人摊位品书(お品書き)。
- **Coser 名单与资料页**:公开账号、核实来源、本届出演;按 X 粉丝数(热度)/A–Z/五十音排序,可按类型(企业/同人)、出展日期、整点出场时段(同时列出该时段有安排的企业摊位)、同人摊位、国籍筛选(没有公开依据的国籍显示「未核实」,不默认成日本);韩国 Coser 显示韩文艺名并可用韩文/拉丁名搜索。
- **展位地图**:西 3/4 与南 3/4 展位地图(点展位弹出当天的 Coser、角色、时段和状态);会场内外 COS 摄影区地图(开放时间和已公开的出场名单);展位按「有 Coser / 有活动 / 两者 / 无料」着色并带图例,可按日期过滤,点展位直接在弹窗里展开 Coser 资料。
- **DAY2(12/30)同人摊位地图**:西 1・2 / 南 1・2 / 东 1・2・3 / 东 7 官方 PDF 底图,可缩放、按摊号或 Coser 查找,只标已核实记录;底图是联网加载后缓存的外站图片,不在仓库里。
- **摊位查询**(地图页「摊位查询」入口):东 1–3・7、西 1・2、南 1・2 全部同人桌位和西 3/4、南 3/4 企业展位按馆查看,可按桌位号(ア01)、社团名、笔名、分类搜索,点桌位看当天社团名录(a/b 分开)、收藏桌位;收藏后生成路线(入场方式/入场口、同馆最近邻、换馆换层文字指引),还能在图上放只存本机的标签点。
- **收藏与其他**:展台和 Coser 收藏(只存本机)与当日时间表、离线可用、界面可切换中文 / English / 日本語(「资料」页;首次按系统语言,中、日以外用英文)。

## 介绍

<p align="center">
  <img src="docs/promo/1-home.png" width="210" alt="主页:查询展台、摊位、出演、名单">
  <img src="docs/promo/2-favorites.png" width="210" alt="收藏 Coser 和展台,自动生成日程排期">
  <img src="docs/promo/3-nav.png" width="210" alt="通过地图和当前位置导航到展台(距离与方向为估算)">
  <img src="docs/promo/4-download.png" width="210" alt="下载:iOS TestFlight、Android APK 1.9.2、Web 二维码">
</p>
<p align="center">查询 · 收藏与日程 · 导航 · 下载</p>

## 截图

<p align="center">
  <img src="docs/screenshots/home.webp" width="170" alt="首页:展台列表与筛选">
  <img src="docs/screenshots/map.webp" width="170" alt="西 3/4 馆展位地图">
  <img src="docs/screenshots/booth-popup.webp" width="170" alt="点展位弹出 Coser 信息">
  <img src="docs/screenshots/favorites.webp" width="170" alt="我的收藏">
</p>
<p align="center">展台列表 · 展位地图 · 点展位看 Coser · 我的收藏</p>

## 数据与图片使用权:已由主人确认

数据来自 <https://c109-cos-photo-watch.mellowcastle64.chatgpt.site/>(源码仓库:<https://github.com/KIRITOSAKURA/c109-cos-map>,仓库里没有许可证文件),图片直接引用各外站(X、PR TIMES、各厂商官网等),展台坐标和中文名提取自该页面源码。

原网页的数据和图片是主人自己的或已获许可(主人于 2026-12-13 确认)。

更新内置数据:`npm run data:update`(抓取在线页面和 `/api/events`,页面脚本只解析字面量、不执行)。摊位查询的桌位网格、企业展位尺寸和各日社团名录(来自コミケラボ公开名录,2026-12-14 快照,约 3 万条)用 `npm run data:lookup`(或 `node scripts/extract-lookup.mjs --page page.html`)生成到 `src/data/lookup/`;它们是字符串模块,只在打开查询页时才加载解析,约占 Android 包体 0.7 MB(压缩后)。DAY2 同人底图由原站从 Comiket 官方 PDF 渲染,版权归 Comiket 准备会,因此只引用原站地址、不提交进本仓库。

## 崩溃报告与使用统计

**默认不采集。** 首次启动弹窗征求同意,同意后才启用 Google Firebase(Crashlytics、Google Analytics)发送匿名的崩溃和使用数据;不同意也能使用全部功能,「资料」页可随时开启或关闭。不收集广告 ID、搜索内容和收藏内容。隐私政策:<https://www.desgard.com/comike109/privacy.html>。
Off by default. The app asks on first launch and sends anonymous crash and usage data only if you agree.
初回起動時に確認し、同意した場合のみ匿名のクラッシュ情報と利用状況を送信します。

自动采集在 `firebase.json` 里关掉,开启逻辑在 `src/state/telemetry.tsx`;`modules/crash-consent` 让 Crashlytics 的开关立即生效。关闭时删掉本机未发送的崩溃记录,并重置统计用的随机标识。

同意之后,主动上报的只有页面浏览 `screen_view`,页面名是固定的 `booths` / `map` / `favorites` / `info` / `booth_detail` / `coser_detail`,不带是哪个展台或 Coser。另有 SDK 自动采集的基本事件(首次打开、会话、停留时长、应用/系统更新等)、设备型号、系统版本、语言、按 IP 推断的大致地区和随机生成的实例 ID;崩溃时上报堆栈和设备状态。广告相关开关在 `firebase.json` 里全部关闭。

构建前需要把 Firebase 控制台下载的两个配置文件放进 `credentials/`(已 gitignore,**不要提交**),缺少时构建会直接报错:

- `credentials/google-services.json`
- `credentials/GoogleService-Info.plist`

自己 fork 的话换成自己 Firebase 项目的文件(Android 包名 / iOS Bundle ID 要一致)。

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
- 发版到 GitHub:在 Claude Code 里输入 `/publish`。步骤写在 [`.claude/skills/publish/SKILL.md`](.claude/skills/publish/SKILL.md),其他 agent 照着这个文件做即可。
- 版本号平时不动:只改 JS 走热更新,动原生时只调高 `versionCode` / `buildNumber` 并换 `expo.runtimeVersion`,大版本才调高 `expo.version`(见 [`docs/hot-update.md`](docs/hot-update.md))。`expo.version`(x.y.z)是唯一的版本号:标签 `APPx.y.z`、Release 标题 `コ米ケ109 APP x.y.z`、附件 `c109-map-x.y.z.apk`(APP1.0 ~ APP1.3 是旧编号,保持原样)。
- **App 内更新**(1.3.0 起,仅 Android):启动时查本仓库的最新 GitHub Release,附件 `c109-map-<版本>.apk` 的版本号更高、或版本号相同而附件 label 里的 versionCode 更高,就提示下载安装。所以发版要发正式 Release(不能是草稿或预发布)、标为 Latest,附件保持脚本生成的文件名,并用同一把签名密钥。
- 用户第一次更新要允许本应用"安装未知应用";Google Play Protect 可能提示没见过这个应用,可扫描后安装,或在"更多详情"里选不扫描直接安装。装 1.2.0 及更早版本的人需要手动装一次新版。

## iOS:装到自己的 iPhone

开发时直接装到自己的手机(给别人测试见下一节的 TestFlight)。需要 Xcode、CocoaPods 和已登录 Xcode 的 Apple ID(付费开发者团队签的包有效期 1 年,免费账号只有 7 天)。

```sh
npx expo prebuild -p ios --clean
cd ios                             # 首次 pod install 会下载 Firebase(Swift Package)
xcrun devicectl list devices        # 找到自己手机的 UDID
xcodebuild -workspace C109MAP.xcworkspace -scheme C109MAP -configuration Release \
  -destination 'id=<UDID>' -derivedDataPath build -allowProvisioningUpdates \
  DEVELOPMENT_TEAM=<团队ID> CODE_SIGN_STYLE=Automatic build
xcrun devicectl device install app --device <UDID> build/Build/Products/Release-iphoneos/C109MAP.app
xcrun devicectl device process launch --device <UDID> com.c109map.app
```

装出来的是独立 Release 包,不需要开发服务器。手机要解锁、开启开发者模式(设置 → 隐私与安全性);首次安装如提示未受信任,在 设置 → 通用 → VPN 与设备管理 里信任证书。Bundle ID 被占用时改 `app.json` 的 `ios.bundleIdentifier`。

## iOS:TestFlight(内部测试)

只做内部测试(App Store Connect 里的用户,不过 Beta 审核),不做外部测试,暂不上架 App Store。

```sh
npm run ipa -- <团队ID>     # 或设 APPLE_TEAM_ID;产物:dist/ios/<版本>-<build>/export/
```

脚本会重新生成 `ios/`,归档并按 `app-store-connect` 方式导出,**不上传**。

- 同一版本号每次上传前,把 `app.json` 的 `expo.ios.buildNumber` 加 1。
- 默认不让 Xcode 改动开发者后台。首次导出需要分发证书和描述文件,确认后用 `ALLOW_PROVISIONING_UPDATES=1 npm run ipa -- <团队ID>`(自动签名可能注册 App ID、创建证书)。
- 上传前要先在 App Store Connect 建好 App 记录(Bundle ID `com.c109map.app`)。上传可用 Xcode Organizer 打开 `.xcarchive` 后 Distribute App。
- 归档时 Crashlytics 的构建脚本会把 dSYM 传给 Firebase。

## 折叠屏与宽屏

左右安全区在根布局统一内缩。iPhone Duo 例外:标签栏用系统原生 `UITabBarController`(需 iOS 27.1+ SDK 构建),系统把它放进右侧状态栏区域;为此页面容器铺到屏幕边缘,左右避让由 `components/Sides.tsx` 在各页面处理。其他设备和 Android 保持原底部标签栏。展开成横屏时:地图上的展台弹窗变成右侧面板,摄影区变成左图右文,详情页限宽。

## 数据更新

- App 启动、回到前台、以及打开期间每 90 秒请求一次 `/api/events`;成功后缓存在本机。安装包里内置一份快照,第一次打开就断网也能用。
- 摄影区的官方会场图直连 comiket.co.jp;场外防灾公园示意图和限制事项文字是照网页手工移植的(`src/components/PhotoAreas.tsx`),网页改了要手动跟。
- 图片看过一次就缓存在磁盘;「资料」页可一次预下载全部图片。
- 展台坐标、中文名、归并表、来源页的 Coser 主页名单、搜索别名与读音、已核实的 Coser 账号、站主社交链接、官方链接、摄影区范围和开放时间写死在来源页面里,用脚本重新提取(顺带更新内置快照):

  ```sh
  npm run data:update
  npm test
  ```

  脚本把页面脚本解析成语法树、只读取字面量,从不执行页面代码。页面结构变了会报错而不是写入坏数据。**这部分静态资料要重新打包才会生效**;只有 `/api/events` 的内容是在线更新的,新展台若没有坐标会出现在列表里但不在地图上。

## 界面与素材

- 界面文字全部在 `src/lib/i18n.ts`(中/英/日三套,缺一条类型检查会报错)。展台名、Coser 名、角色名保持原文(英、日界面用主办方原名);公告备注、图片说明、摄影区位置说明等数据里的中文没有译文,照原样显示。
- 图标、吉祥物(拿相机的猫)和启动图是本项目原创,源数据在 `src/art/sprites.json`,改完跑 `node scripts/make-art.mjs` 重新生成 PNG。
- 字体是[缝合像素字体 Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font) 12px 比例版(简中字形,含日文假名与汉字),SIL OFL 1.1,允许随 APK 分发;许可文本在 `assets/fonts/OFL.txt` 和 `assets/fonts/LICENSES/`。个别符号字体里没有,回退到系统字体。

## 目录

```
scripts/extract.mjs     数据提取
scripts/build-apk.sh    打 APK
scripts/archive-ios.sh  归档/导出 iOS(TestFlight)
scripts/make-art.mjs    生成图标和启动图
assets/fonts/           像素字体与许可
src/art/                原创像素素材
src/data/               生成的数据(不要手改)
src/lib/                归并/搜索/资料页/地图换算(纯函数,tests/ 覆盖)
src/state/              数据缓存、收藏、筛选
src/app/                页面(expo-router)
src/components/         列表卡片、地图、图片
```
