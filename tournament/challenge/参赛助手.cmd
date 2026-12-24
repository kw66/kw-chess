@echo off
setlocal
chcp 65001 >nul
title 科王象棋 - AI 棋圣争霸赛
where node.exe >nul 2>nul
if errorlevel 1 (
  echo 请先安装 Node.js 24 或更新版本，再双击参赛助手。
  pause
  exit /b 1
)
node.exe "%~dp0assistant.mjs"
if errorlevel 1 (
  echo.
  pause
  exit /b 1
)
echo.
pause
