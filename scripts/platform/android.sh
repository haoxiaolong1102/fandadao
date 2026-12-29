#!/usr/bin/env bash
# With the installed Android SDK this builds without contacting a remote Gradle service.
set -euo pipefail
cd "$(dirname "$0")/../.."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/opt/homebrew/share/android-commandlinetools}}"
bt="$sdk/build-tools/35.0.0"
jar="$sdk/platforms/android-35/android.jar"
src=platform/android/app/src/main
name="Fandadao-1.1.1-Android.apk"
base="$PWD/tmp/release/apk"
out="$PWD/output/packages"
test -f "$jar"
test -f dist/sw.js
mkdir -p "$base" "$out"
run="$(mktemp -d "$base/android.XXXXXXXX")"
mkdir -p "$run/classes" "$run/assets/www" "$run/res/drawable-nodpi" "$run/dex"
cp -R "$src/res/" "$run/res/"
cp public/brand/app-512.png "$run/res/drawable-nodpi/bowl.png"
cp -R dist/ "$run/assets/www/"
"$bt/aapt2" compile --dir "$run/res" -o "$run/files.zip"
"$bt/aapt2" link -o "$run/base.apk" --manifest "$src/AndroidManifest.xml" -I "$jar" -A "$run/assets" -0 gz -0 webp "$run/files.zip"
javac -encoding UTF-8 --release 8 -classpath "$jar" -d "$run/classes" "$src/java/com/heliuai/fandadao/DiningActivity.java"
jar cf "$run/dining.jar" -C "$run/classes" .
"$bt/d8" --release --min-api 26 --lib "$jar" --output "$run/dex" "$run/dining.jar"
(cd "$run/dex";zip -0q "$run/base.apk" classes.dex)
"$bt/zipalign" -f -p 4 "$run/base.apk" "$run/unsigned.apk"
# Keep the update signing identity in the operator's private home, outside source, installers and logs.
private="${DINE_ANDROID_SIGNING_DIR:-$HOME/.local/share/fandadao/android-signing}"
(
  umask 077
  mkdir -p "$private"
  if [[ ! -f "$private/release.p12" && ! -f "$private/signing.pass" ]]; then
    openssl rand -base64 36 > "$private/signing.pass"
    keytool -genkeypair -noprompt -storetype pkcs12 -keystore "$private/release.p12" \
      -alias fandadao -keyalg RSA -keysize 3072 -validity 11000 -dname "CN=Fandadao Android Release" \
      -storepass:file "$private/signing.pass" -keypass:file "$private/signing.pass"
  fi
  test -s "$private/release.p12" && test -s "$private/signing.pass"
  "$bt/apksigner" sign --ks "$private/release.p12" --ks-key-alias fandadao \
    --ks-pass "file:$private/signing.pass" --v1-signing-enabled true --v2-signing-enabled true \
    --v3-signing-enabled true --v4-signing-enabled false --out "$run/signed.apk" "$run/unsigned.apk"
)
"$bt/zipalign" -c -p 4 "$run/signed.apk"
"$bt/apksigner" verify --verbose --print-certs "$run/signed.apk"
"$bt/aapt" dump badging "$run/signed.apk" | grep -E "^package:|sdkVersion|targetSdkVersion|uses-permission:|launchable-activity"
cp "$run/signed.apk" "$out/$name"
chmod 644 "$out/$name"
shasum -a 256 "$out/$name"
rm -rf "$run"
