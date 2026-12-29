#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
export COPYFILE_DISABLE=1
root="$PWD/tmp/release"
stage="$(mktemp -d "$root/mac.XXXXXXXX")"
app="$stage/disk/饭搭岛.app"
exe="$app/Contents/MacOS"
assets="$app/Contents/Resources"
icons="$stage/Island.iconset"
dmg="$PWD/output/packages/Fandadao-1.1.1-macOS-universal.dmg"
mkdir -p "$exe" "$assets" "$icons" output/packages
cp platform/apple/Mac/Info.plist "$app/Contents/"
plutil -lint "$app/Contents/Info.plist"
cp -R "$root/runtime" "$assets/runtime"
ln -s /Applications "$stage/disk/Applications"
for px in 16 32 128 256 512; do
  cp "platform/art/icons/I13-$px.png" "$icons/icon_${px}x${px}.png"
  cp "platform/art/icons/I13-$((px*2)).png" "$icons/icon_${px}x${px}@2x.png"
done
iconutil -c icns -o "$assets/Island.icns" "$icons"
bash scripts/platform/node-runtime.sh darwin-arm64 darwin-x64
for arch in arm64 x64; do
  machine=arm64
  if [ "$arch" = x64 ]; then machine=x86_64; fi
  node="$root/node-v24.24.0-darwin-$arch"
  cp "$node/bin/node" "$exe/node-$arch"
  codesign --verify --strict "$exe/node-$arch"
  cp "$node/LICENSE" "$assets/LICENSE-node.txt"
  swiftc -swift-version 5 -warnings-as-errors -O -target "$machine-apple-macos13.0" \
    platform/apple/Shared/DineWeb.swift platform/apple/Mac/App.swift -o "$stage/client-$arch"
done
lipo -create "$stage/client-arm64" "$stage/client-x64" -output "$exe/Fandadao"
lipo -info "$exe/Fandadao"
codesign --force --sign "${DINE_MAC_IDENTITY:--}" "$app"
codesign --verify --deep --strict --verbose=1 "$app"
for mode in desktop mobile; do "$exe/Fandadao" "--verify-$mode"; done
printf '%s\n' "$stage" > "$root/latest-mac"
if [ "${1:-}" = --test ]; then exit 0; fi
hdiutil create -quiet -ov -fs HFS+ -volname "饭搭岛 1.1.1" -format ULMO -srcfolder "$stage/disk" "$dmg"
hdiutil verify "$dmg" > "$stage/verify.txt"
mkdir "$stage/mount"
hdiutil attach -quiet -readonly -nobrowse -mountpoint "$stage/mount" "$dmg"
trap 'hdiutil detach -quiet "$stage/mount"' EXIT
codesign --verify --deep --strict --verbose=1 "$stage/mount/饭搭岛.app"
"$stage/mount/饭搭岛.app/Contents/MacOS/Fandadao" --verify-desktop
shasum -a 256 "$dmg"
