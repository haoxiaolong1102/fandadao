#!/bin/zsh
# 双击启动同一局域网内的饭搭岛。按 Control+C 停止。
set -e
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v npm >/dev/null || ! command -v node >/dev/null; then
  echo "请先安装 Node.js 22.13 或更高版本，再重新打开。"
  exit 1
fi
if [[ ! -x node_modules/.bin/tsx || ! -x node_modules/.bin/vite ]]; then
  npm ci
fi
port="$(node --import dotenv/config --input-type=module -e "process.stdout.write(process.env.PORT || '5173')")"
home="http://127.0.0.1:$port/"
function dinnerAppReady() {
  curl --silent --fail --max-time 1 "$home" | grep --quiet '<title>饭搭岛'
}
if dinnerAppReady; then
  echo "饭搭岛已在运行。"
  open "$home"
  exit 0
fi
npm run build
echo "同一局域网的朋友可扫码加入。请保持本窗口打开，按 Control+C 停止。"
(
  for n in {1..30}; do
    if dinnerAppReady; then
      open "$home"
      exit 0
    fi
    sleep 0.4
  done
) &
exec npm run share
