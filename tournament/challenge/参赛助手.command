#!/bin/sh
cd "$(dirname "$0")" || exit 1
if command -v node >/dev/null 2>&1; then
  node ./assistant.mjs
else
  echo '请先安装 Node.js 24 或更新版本，再打开参赛助手。'
fi
printf '\n按回车键关闭窗口。'
read -r reply
