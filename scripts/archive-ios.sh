#!/bin/bash
# 归档并导出上传 App Store Connect(TestFlight)用的 ipa。只在本机生成文件,不上传。
# 用法:scripts/archive-ios.sh <团队ID>   (或设环境变量 APPLE_TEAM_ID)
# 产物:dist/ios/<版本>-<build>/ 下的 C109MAP.xcarchive 和 export/*.ipa
set -euo pipefail
cd "$(dirname "$0")/.."

TEAM_ID="${1:-${APPLE_TEAM_ID:-}}"
[ -n "$TEAM_ID" ] || { echo "用法:$0 <团队ID>(或设 APPLE_TEAM_ID)" >&2; exit 1; }

# 默认不让 Xcode 改动开发者后台。设 ALLOW_PROVISIONING_UPDATES=1 后,
# 自动签名可能会注册 App ID、创建分发证书和描述文件。
PROVISIONING=()
[ "${ALLOW_PROVISIONING_UPDATES:-}" = 1 ] && PROVISIONING=(-allowProvisioningUpdates)

VERSION="$(node -p 'require("./app.json").expo.version')"
BUILD="$(node -p 'require("./app.json").expo.ios.buildNumber')"
OUT="$PWD/dist/ios/$VERSION-$BUILD"
ARCHIVE="$OUT/C109MAP.xcarchive"
rm -rf "$OUT"
mkdir -p "$OUT"

npx expo prebuild -p ios --clean

xcodebuild archive -workspace ios/C109MAP.xcworkspace -scheme C109MAP -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath ios/build -archivePath "$ARCHIVE" \
  ${PROVISIONING[@]+"${PROVISIONING[@]}"} DEVELOPMENT_TEAM="$TEAM_ID" CODE_SIGN_STYLE=Automatic

# destination=export:只导出到本地。build 号以 app.json 为准,不让 Xcode 自动改。
OPTIONS="$OUT/ExportOptions.plist"
plutil -create xml1 "$OPTIONS"
plutil -insert method -string app-store-connect "$OPTIONS"
plutil -insert destination -string export "$OPTIONS"
plutil -insert teamID -string "$TEAM_ID" "$OPTIONS"
plutil -insert signingStyle -string automatic "$OPTIONS"
plutil -insert manageAppVersionAndBuildNumber -bool NO "$OPTIONS"
plutil -insert uploadSymbols -bool YES "$OPTIONS"

xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportPath "$OUT/export" \
  -exportOptionsPlist "$OPTIONS" ${PROVISIONING[@]+"${PROVISIONING[@]}"}

echo "IPA: $(ls "$OUT"/export/*.ipa)"
