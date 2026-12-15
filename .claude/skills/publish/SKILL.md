---
name: publish
description: 把 main 上的当前版本发布成 GitHub Release(Android APK,标签 APPx.y.z)。仅在主人明确要求发布/发版时使用。
---

# 发布新版本

把当前 `main` 打成 Android release APK,发到本仓库的 GitHub Release。调用本 Skill 即代表主人要求发布,按顺序走完,不用中途再确认。

## 规矩

- 任何一步失败或结果不符,立刻停下,说明卡在哪一步、已经做了什么(有没有推过提交、标签)。
- 不覆盖、不移动、不删除已有的标签和 Release;不强推。同名标签或 Release 已存在就停下。
- 仓库是公开的。提交、发布说明和本文件里不写密钥、密码、设备 UDID、本机路径、邮箱等私密信息;不打印 `credentials/` 里的内容,不用 `bash -x` 跑打包脚本。
- 不跑模拟器测试,只做类型检查和单元测试(主人要求)。发布说明和汇报里不声称没做过的验证。

## App 内更新依赖的约定

以 `src/lib/update.ts` 为准,发版前看一眼有没有改过:

- 查的是 `releases/latest`:必须是正式 Release(非草稿、非预发布)并标为 Latest。
- 附件名必须是 `c109-map-<x.y.z>.apk`(ASCII,`scripts/build-apk.sh` 生成的就是这个名字,不要改名)。
- 按附件名里的版本号判断新旧,所以它必须高于上一版,并和 `app.json` 的 `expo.version` 一致。
- 签名密钥必须和上一版相同,否则装不上。

## 版本号与命名

唯一的版本号是 `app.json` 的 `expo.version`(`x.y.z`,下文写作 `<版本>`),一次发布里处处用它:

| 项目 | 格式 |
| --- | --- |
| 标签 | `APP<版本>` |
| Release 标题 | `コ咪ケ109 APP <版本>` |
| 附件 | `c109-map-<版本>.apk` |

附件名前缀不要改:已安装的旧版靠它做 App 内更新,GitHub 也会改掉非 ASCII 的文件名。

APP1.0 ~ APP1.3 是旧的独立编号(和 App 版本号无关),保持原样,不改名、不补打新标签,也不要接着往下编。

## 步骤

以下命令都在仓库根目录运行。临时文件放进 `mktemp -d` 新建的目录,不要放进仓库。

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
- 不满足就升版本:`npm version <x.y.z> --no-git-tag-version`(改 `package.json` 和 lock),再手动改 `app.json` 的 `expo.version` 和 `versionCode`。功能更新升中间位,只修问题升末位。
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
git tag -a APP<版本> -m "コ咪ケ109 APP <版本>"
git push origin APP<版本>
gh release create APP<版本> "$APK" --verify-tag --latest \
  --title "コ咪ケ109 APP <版本>" --notes-file <说明文件>
```

### 9. 核实

```sh
gh release view APP<版本> --json isDraft,isPrerelease,assets,url
CHECK_DIR=$(mktemp -d)
curl -fsSL -o "$CHECK_DIR/app.apk" "https://github.com/Desgard/comike109-map/releases/download/APP<版本>/c109-map-<版本>.apk"
shasum -a 256 "$CHECK_DIR/app.apk" "$APK"      # 两个值必须相同
```

再用 App 自己的解析代码读线上的 `releases/latest`,把 `<上一版版本号>` 换成第 2 步看到的值:

```sh
npx tsx -e "import { LATEST_API, parseRelease, isNewerVersion } from './src/lib/update';
fetch(LATEST_API).then(r => r.json()).then(j => { const n = parseRelease(j); console.log(n?.version, n?.url, !!n && isNewerVersion(n.version, '<上一版版本号>')); });"
```

应输出新版本号、新标签下的下载地址和 `true`。

### 10. 汇报

给主人:版本号、Release 链接、哪些没验证(至少包括:没跑模拟器;没在 Android 真机上安装和走一遍 App 内更新,除非这次确实做了)。
