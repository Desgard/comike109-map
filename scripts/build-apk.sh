#!/bin/bash
# 在本机打一个独立运行的 release APK(JS 打包在内,不需要开发服务器)。
# 产物:dist/c109-map-<版本>.apk
set -euo pipefail
cd "$(dirname "$0")/.."

export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
[ -x "$JAVA_HOME/bin/keytool" ] || { echo "缺 JDK 17:brew install openjdk@17" >&2; exit 1; }
[ -d "$ANDROID_HOME" ] || { echo "缺 Android SDK:$ANDROID_HOME" >&2; exit 1; }

# 签名密钥只生成一次。以后的更新必须用同一把,否则朋友得卸载重装——请备份 credentials/。
STORE="$PWD/credentials/release.keystore"
PASSFILE="$PWD/credentials/keystore-password"
if [ ! -f "$STORE" ]; then
  mkdir -p credentials
  openssl rand -hex 16 > "$PASSFILE"
  chmod 600 "$PASSFILE"
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$STORE" -alias c109map -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass "$(cat "$PASSFILE")" -keypass "$(cat "$PASSFILE")" -dname "CN=C109 MAP"
fi

npx expo prebuild -p android --clean --no-install
PASS="$(cat "$PASSFILE")"
(cd android && NODE_ENV=production ./gradlew assembleRelease \
  -PreactNativeArchitectures=arm64-v8a,armeabi-v7a \
  -Pandroid.injected.signing.store.file="$STORE" \
  -Pandroid.injected.signing.store.password="$PASS" \
  -Pandroid.injected.signing.key.alias=c109map \
  -Pandroid.injected.signing.key.password="$PASS")

VERSION="$(node -p 'require("./app.json").expo.version')"
mkdir -p dist
cp android/app/build/outputs/apk/release/app-release.apk "dist/c109-map-$VERSION.apk"
"$ANDROID_HOME/build-tools/36.1.0/apksigner" verify --print-certs "dist/c109-map-$VERSION.apk" | head -2
echo "APK: $PWD/dist/c109-map-$VERSION.apk"
# App 内更新靠这个附件 label 认出同版本号的新构建,上传到 Release 时必须设上。
echo "Release 附件 label: c109-map-$VERSION.apk (versionCode $(node -p 'require("./app.json").expo.android.versionCode'))"
