#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export COPYFILE_DISABLE=1
base="$(mktemp -d "$PWD/tmp/release/ios.XXXXXXXX")"
project="$base/Fandadao"
assets="$project/Resources/Assets.xcassets"
icon="platform/art/icons"
out="$PWD/output/packages/Fandadao-1.1.1-iOS-Xcode.zip"
mkdir -p "$project/Sources" "$assets/AppIcon.appiconset" "$assets/Mark.imageset" "$assets/Night.colorset" output/packages
cp platform/apple/iOS/App.swift platform/apple/Shared/DineWeb.swift "$project/Sources/"
cp platform/apple/iOS/{README.md,project.yml} tmp/release/runtime/{NOTICES.txt,DATA.md} "$project/"
cp platform/apple/iOS/PrivacyInfo.xcprivacy "$project/Resources/"
cp -R dist "$project/Resources/www"
# Only discard the unused alpha channel of the existing full-bleed master.
test "$(magick identify -format '%[opaque]' "$icon/I13-full-1024.png")" = True
magick "$icon/I13-full-1024.png" -alpha off -strip PNG24:"$assets/AppIcon.appiconset/AppIcon.png"
cp "$icon/I13-128.png" "$assets/Mark.imageset/mark.png"
cp "$icon/I13-256.png" "$assets/Mark.imageset/mark@2x.png"
magick "$icon/I13-512.png" -resize 384x384 "$assets/Mark.imageset/mark@3x.png"
cat > "$assets/Contents.json" <<'EOF'
{"info":{"author":"xcode","version":1}}
EOF
cat > "$assets/AppIcon.appiconset/Contents.json" <<'EOF'
{"images":[{"idiom":"universal","platform":"ios","size":"1024x1024","filename":"AppIcon.png"}],"info":{"author":"xcode","version":1}}
EOF
cat > "$assets/Mark.imageset/Contents.json" <<'EOF'
{"images":[{"idiom":"universal","scale":"1x","filename":"mark.png"},{"idiom":"universal","scale":"2x","filename":"mark@2x.png"},{"idiom":"universal","scale":"3x","filename":"mark@3x.png"}],"info":{"author":"xcode","version":1}}
EOF
cat > "$assets/Night.colorset/Contents.json" <<'EOF'
{"colors":[{"idiom":"universal","color":{"color-space":"srgb","components":{"red":"0.043","green":"0.055","blue":"0.078","alpha":"1.000"}}}],"info":{"author":"xcode","version":1}}
EOF
(
  cd "$project"
  swiftc -frontend -parse -target arm64-apple-ios16.0 Sources/*.swift
  swiftc -frontend -parse -target arm64-apple-ios16.0-simulator Sources/*.swift
  xcodegen generate
  plutil -lint Info.plist Resources/PrivacyInfo.xcprivacy Fandadao.xcodeproj/project.pbxproj
  grep -q 'www in Resources' Fandadao.xcodeproj/project.pbxproj
  grep -q 'PrivacyInfo.xcprivacy in Resources' Fandadao.xcodeproj/project.pbxproj
  test "$(find Resources/www/maps -name '*.json.gz'|wc -l | tr -d ' ')" = 12
  test -f Resources/www/sw.js && test -f Resources/www/index.html
  diff -qr Resources/www "$OLDPWD/dist"
  test -f Fandadao.xcodeproj/xcshareddata/xcschemes/Fandadao.xcscheme
  if xcrun -sdk iphonesimulator --show-sdk-path >/dev/null 2>&1; then
    xcodebuild -scheme Fandadao -project Fandadao.xcodeproj -derivedDataPath "$base/build" \
      -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build > "$base/xcode.log"
  else
    echo 'No iPhone simulator SDK. Project structure and Swift syntax only.'
  fi
)
(cd "$base"; zip -rq -X project.zip Fandadao -x '*.DS_Store' '*/xcuserdata/*')
unzip -tq "$base/project.zip"
mv "$base/project.zip" "$out"
printf '%s\n' "$project" > tmp/release/latest-ios
shasum -a 256 "$out"
