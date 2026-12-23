---
name: publish
description: 发布 main 上的当前代码:只推热更新、同版本号的新构建,或新版本号的 GitHub Release(Android APK,标签 APPx.y.z)。仅在主人明确要求发布/发版/推热更新时使用。
---

# 发布新版本

调用本 Skill 即代表主人要求发布。先按「这次发什么」选一条路线,然后按顺序走完,不用中途再确认。

## 规矩

- 任何一步失败或结果不符,立刻停下,说明卡在哪一步、已经做了什么(有没有推过提交、标签、改过 Release)。
- 不覆盖、不移动、不删除已有的标签、Release 和 APK;不强推。要新建的标签或 Release 已存在就停下。唯一会改已有 Release 的是路线 B,并且只按那里写的方式改。
- 仓库是公开的。提交、发布说明和本文件里不写密钥、密码、设备 UDID、本机路径、邮箱等私密信息;不打印 `credentials/` 里的内容,不用 `bash -x` 跑打包脚本。
- 两端都要出包时**先安卓、后 iOS**,并且**两端不同时打包**(它们共用工作区和 prebuild)。
- 每次出包都打标签并推到远程。
- 不跑模拟器测试,只做类型检查和单元测试(主人要求)。发布说明和汇报里不声称没做过的验证。

## 这次发什么

版本号(`expo.version`)平时维持不动,iOS TestFlight 上新版本号会触发 Beta 审核。

| 路线 | 什么时候 | `expo.version` | versionCode / buildNumber | `expo.runtimeVersion` |
| --- | --- | --- | --- | --- |
| **A 只热更新** | 只改了 JS / TS、文案、随 JS 打包的数据和图片 | 不动 | 不动 | **不动** |
| **B 同版本号新构建** | 动了原生 | 不动 | 要出包的端各自递增 | **必须换新号**:`1.9.0` → `1.9.0-2` → `1.9.0-3` |
| **C 新版本号** | 主人明确说这是大版本 | 升(如 `1.10.0`) | 递增 | 换成新版本号 |

不要自己决定走 C。

**怎么判断动了原生**:和这一端上一次构建的标签比(安卓 `APP<版本>` 或最新的 `APP<版本>-b<n>`,iOS 最新的 `IOS<版本>-b<n>`,没有就用当时改 buildNumber 的提交):

```sh
git diff <上次构建的标签>..HEAD -- package.json package-lock.json app.json app.config.js firebase.json \
  plugins modules assets/fonts assets/icon.png assets/splash-icon.png 'assets/android-icon-*'
```

带原生代码的依赖增删或升级、Expo / RN 升级、权限及文案、Info.plist / AndroidManifest、config plugin、`modules/`、图标 / 名称 / 启动图 / 原生字体、scheme、bundle id / package、`updates` 配置,都算动了原生(完整说明见 `docs/hot-update.md`)。版本号、构建号、纯 JS 依赖的变化不算。拿不准就当作动了。

**动原生必须同时换 runtime 号**,在打包前改、和原生改动一起提交;只递增构建号不会改变 runtime,忘了换就会把不兼容的热更新推给旧 build,导致闪退。只有一端动了原生时,可以只设 `expo.android.runtimeVersion` 或 `expo.ios.runtimeVersion`,另一端继续收原来的热更新。换号之前,旧 build 还需要的 JS 要先推出去。改完用 `npx expo-updates runtimeversion:resolve --platform ios`(和 `android`)核对。

## App 内更新依赖的约定

以 `src/lib/update.ts` 为准,发版前看一眼有没有改过:

- 查的是 `releases/latest`:必须是正式 Release(非草稿、非预发布)并标为 Latest。
- Latest 的标签必须是 `APP<x.y.z>`:iOS 只认这个格式。所以**不要给 `APP<版本>-b<n>` 这类构建标签建 Release**。
- Latest 里必须有且只有一个名为 `c109-map-<x.y.z>.apk` 的附件:旧客户端只认这个名字,留档或待替换的 APK 用 `old-` / `next-` 开头的名字。
- 这个附件的 label 必须是 `c109-map-<x.y.z>.apk (versionCode <n>)`:新客户端靠它认出同版本号的新构建。
- 签名密钥必须和上一版相同,否则装不上。

## 命名

`<版本>` = `app.json` 的 `expo.version`(`x.y.z`),`<n>` = 这一端的构建号(versionCode 或 buildNumber)。

| 项目 | 新版本号(C) | 同版本号新构建(B) |
| --- | --- | --- |
| 安卓标签 | `APP<版本>` | `APP<版本>-b<n>`(只是 git 标签,不建 Release) |
| iOS 标签 | `IOS<版本>-b<n>` | `IOS<版本>-b<n>` |
| Release | 新建 `APP<版本>`,标题 `コ米ケ109 APP <版本>` | 沿用已有的 `APP<版本>`,标题不变,换附件、改说明 |
| 附件名 | `c109-map-<版本>.apk` | `c109-map-<版本>.apk`(上一个构建改名为 `old-c109-map-<版本>-<旧n>.apk`) |
| 附件 label | `c109-map-<版本>.apk (versionCode <n>)` | 同左,`<n>` 是新 versionCode |

附件名前缀不要改:已安装的旧版靠它做 App 内更新,GitHub 也会改掉非 ASCII 的文件名。

APP1.0 ~ APP1.3 是旧的独立编号(和 App 版本号无关),保持原样,不改名、不补打新标签,也不要接着往下编。

## 路线 A:只热更新

1. 做下面第 1 步的工作区检查(签名密钥和 `gh` 不需要),再跑 `npm run typecheck && npm test`。
2. 按上面的 diff 命令确认两端从各自上次构建以来都没有原生改动,并确认两端解析出的 runtime 号等于要覆盖的安装包的 runtime 号。
3. 代码先提交并 `git push origin main`。
4. `npm run update -- "<一句话说明>"`(两端都发;只发一端在后面加 `-p ios` 或 `-p android`)。
5. 汇报 update group ID、runtime 号、平台、对应提交,以及没做真机验证。回滚方法见 `docs/hot-update.md`。

不打包、不改版本号和构建号、不建 Release。

## 路线 B:同版本号新构建

在下面「步骤」的基础上,只有这些不同:

- 第 2 步:不升 `expo.version`;`expo.android.versionCode` 加 1,换 `expo.runtimeVersion`。Latest 必须就是 `APP<版本>`,本次标签是 `APP<版本>-b<n>`。
- 第 3 步:「更新历史」里 `<版本>` 的条目按需补充这次的变化,不新增版本条目。
- 第 5 步:versionName 与上一版相同,versionCode 更大。
- 第 7 步:说明在现有 Release 说明的基础上改(`gh release view APP<版本> --json body -q .body`),写上这次的变化,更新 versionCode 和 SHA-256。
- 第 8 步换成下面这段。先传新包并核对,最后两次改名才让它生效,中间任何一步失败,线上仍是旧包:

  ```sh
  git tag -a APP<版本>-b<n> -m "コ米ケ109 APP <版本> (versionCode <n>)"
  git push origin APP<版本>-b<n>

  UP=$(mktemp -d); cp "$APK" "$UP/next-c109-map-<版本>-<n>.apk"
  gh release upload APP<版本> "$UP/next-c109-map-<版本>-<n>.apk#c109-map-<版本>.apk (versionCode <n>)"
  gh api 'repos/{owner}/{repo}/releases/latest' --jq '.assets[] | "\(.id) \(.name) \(.label) \(.digest)"'
  # 核对新附件的 digest 等于第 5 步的 SHA-256,记下旧附件 ID <旧ID> 和新附件 ID <新ID>。然后连着做两次改名:
  gh api -X PATCH 'repos/{owner}/{repo}/releases/assets/<旧ID>' -f name='old-c109-map-<版本>-<旧n>.apk' -f label='old-c109-map-<版本>-<旧n>.apk'
  gh api -X PATCH 'repos/{owner}/{repo}/releases/assets/<新ID>' -f name='c109-map-<版本>.apk' -f label='c109-map-<版本>.apk (versionCode <n>)'
  gh release edit APP<版本> --notes-file <说明文件>
  ```

  第二次改名失败就立刻把旧附件改回 `c109-map-<版本>.apk`,再停下汇报。不用 `--clobber`(它先删后传)。
- 第 9 步:下载地址不变,SHA-256 应是新包的;解析检查里旧 build 号(`<旧n>`)应输出 `true`。
- iOS 要出包时在安卓全部完成之后再做:`expo.ios.buildNumber` 加 1(动了原生同样要换 runtime 号),`npm run ipa`,打 `IOS<版本>-b<n>` 并推送。上传 TestFlight 要主人另行要求。

## 步骤

以下是路线 C 的完整步骤(路线 B 按上面列的差异执行)。以下命令都在仓库根目录运行。临时文件放进 `mktemp -d` 新建的目录,不要放进仓库。

### 1. 检查工作区

```sh
git branch --show-current        # 必须是 main
git status --porcelain           # 必须为空
git fetch origin --tags && git status -sb   # 不能落后于 origin/main
test -f credentials/release.keystore && test -f credentials/keystore-password && echo ok
test -s credentials/google-services.json && test -s credentials/GoogleService-Info.plist && echo firebase-ok   # 只检查存在,不打印内容
gh auth status
gh release list
```

Firebase 配置文件缺失时停下,让主人从 Firebase 控制台(项目 c109-map)下载放回 `credentials/`,不要提交进仓库。

有没提交的改动就停下问主人,不要自己带进发布。**签名密钥缺失时绝对不要运行打包脚本**(它会生成一把新密钥,旧用户就无法覆盖安装了),停下让主人恢复备份。

### 2. 确定版本号和标签

下载上一版(Latest)的 APK,记下它的版本号,后面比对签名也用它:

```sh
PREV_DIR=$(mktemp -d)
gh release download --pattern 'c109-map-*.apk' --dir "$PREV_DIR"   # 不给标签 = Latest
BT="${ANDROID_HOME:-$HOME/Library/Android/sdk}/build-tools/36.1.0"
"$BT/aapt" dump badging "$PREV_DIR"/*.apk | head -1
node -p 'const e=require("./app.json").expo; `${e.version} ${e.android.versionCode}`'
```

- `expo.version` 必须高于上一版的 versionName,`expo.android.versionCode` 必须大于上一版的 versionCode。
- 不满足就升:`npm version <x.y.z> --no-git-tag-version`(改 `package.json` 和 lock),再手动改 `app.json` 的 `expo.version`、`versionCode` 和 `runtimeVersion`。
- `app.json` 和 `package.json` 的版本号要一致。
- 本次标签就是 `APP<版本>`。确认它本地和远端都不存在:`git tag -l 'APP*'`、`git ls-remote --tags origin`。

### 3. 检查

先确认 App 内「更新历史」里有这一版:`src/data/changelog.json` 里 `<版本>` 的条目已存在、四语齐全、没有 `"draft": true`、`date` 是发布日(日本时间)。没有就按 `docs/changelog.md` 补上,并在第 6 步和版本号一起提交。它随包发出去,所以要在打包之前改。

```sh
npm run typecheck && npm test
```

### 4. 打包

```sh
npm run apk      # 产物 dist/c109-map-<版本>.apk,用 credentials/ 里现有的密钥签名
git status --porcelain   # 打包不应改动仓库文件;有改动就停下查清
```

### 5. 确认签名和版本

`PREV_DIR`、`BT` 同第 2 步(换了一个 shell 就重新赋值)。`apksigner` 需要 Java。

```sh
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
APK="dist/c109-map-$(node -p 'require("./app.json").expo.version').apk"
"$BT/apksigner" verify --print-certs "$APK" | grep 'SHA-256 digest'
"$BT/apksigner" verify --print-certs "$PREV_DIR"/*.apk | grep 'SHA-256 digest'
"$BT/aapt" dump badging "$APK" | grep -E '^package|^native-code'
shasum -a 256 "$APK"
```

两个证书指纹必须完全相同;包名 `com.c109map.app`,versionName / versionCode 和 `app.json` 一致,含 arm64-v8a 和 armeabi-v7a。

### 6. 提交并推送 main

第 2 步升过版本的话,提交 `package.json`、`package-lock.json`、`app.json`(只提交这些)。然后:

```sh
git push origin main     # 普通推送;被拒绝就停下,不要强推
```

### 7. 写发布说明

上一个标签取 Latest Release 的(`gh release view --json tagName -q .tagName`),新旧两种编号混在一起,不要按标签名排序去猜。内容来自 `git log <上一个标签>..HEAD` 和实际 diff,用中文写给使用者看,只写用户能感知的变化(跳过开发流程类提交)。上一版之后有多个版本号时要一起写全。「匿名数据」那一行每次都保留;上一版是 1.5.x 或更早时,还要在「本次更新」里写明:从 1.6.0 起开始收集匿名崩溃和使用数据。写到临时文件,格式沿用之前的(`gh release view` 可看):

```markdown
Comic Market 109(2026-12-29 ~ 31)展台地图 App。非官方应用。

**本次更新**
- ……

**匿名数据**:应用会收集匿名的崩溃报告和使用数据(Google Firebase),不收集广告 ID、搜索内容和收藏内容。

**Android 安装**:下载下面的 `c109-map-<版本>.apk`,打开后按提示允许「安装未知来源应用」。支持 arm64-v8a 和 armeabi-v7a 手机,装过旧版可直接覆盖,收藏保留。

APK 内部版本号为 <版本>(versionCode <n>)。
SHA-256:`<第 5 步的值>`
```

「收藏保留」之类的话,本次若改过存储方式要先查代码确认。功能被去掉了也要写明。

### 8. 打标签、发 Release

```sh
git tag -a APP<版本> -m "コ米ケ109 APP <版本>"
git push origin APP<版本>
gh release create APP<版本> "$APK#c109-map-<版本>.apk (versionCode <n>)" --verify-tag --latest \
  --title "コ米ケ109 APP <版本>" --notes-file <说明文件>
```

### 9. 核实

```sh
gh release view APP<版本> --json isDraft,isPrerelease,assets,url
CHECK_DIR=$(mktemp -d)
curl -fsSL -o "$CHECK_DIR/app.apk" "https://github.com/Desgard/comike109-map/releases/download/APP<版本>/c109-map-<版本>.apk"
shasum -a 256 "$CHECK_DIR/app.apk" "$APK"      # 两个值必须相同
```

再用 App 自己的解析代码读线上的 `releases/latest`,两个「上一版」的值换成第 2 步看到的:

```sh
npx tsx -e "import { LATEST_API, parseRelease, parseTagRelease, isNewerRelease } from './src/lib/update';
fetch(LATEST_API).then(r => r.json()).then(j => { const n = parseRelease(j); console.log(n?.version, n?.versionCode, n?.url, !!n && isNewerRelease(n, '<上一版版本号>', '<上一版versionCode>'), parseTagRelease(j)?.version); });"
```

应输出版本号、新 versionCode、`APP<版本>` 下的下载地址、`true`,以及 iOS 读到的版本号 `<版本>`。

### 10. 汇报

给主人:版本号、Release 链接、哪些没验证(至少包括:没跑模拟器;没在 Android 真机上安装和走一遍 App 内更新,除非这次确实做了)。
