#!/usr/bin/env bash
set -euo pipefail
destination=tmp/release
version=v24.24.0
mkdir -p "$destination"
for platform in "$@"; do
  case "$platform" in
    win-x64) ext=zip; expected=97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc;;
    darwin-arm64) ext=tar.gz; expected=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14;;
    darwin-x64) ext=tar.gz; expected=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272;;
    *) echo "Unknown platform" >&2; exit 2;;
  esac
  dir="node-$version-$platform"
  file="$dir.$ext"
  archive="$destination/$file"
  if [ ! -f "$archive" ]; then
    curl --fail --location --proto '=https' --proto-redir '=https' --retry 2 "https://nodejs.org/dist/$version/$file" -o "$archive.part"
    mv "$archive.part" "$archive"
  fi
  printf "%s  %s\n" "$expected" "$archive" | shasum -a 256 -c -
  mkdir -p "$destination/$dir"
  if [ "$ext" = zip ]; then
    unzip -oq "$archive" "$dir/node.exe" "$dir/LICENSE" -d "$destination"
  else
    tar -xzf "$archive" -C "$destination" "$dir/bin/node" "$dir/LICENSE"
  fi
done
