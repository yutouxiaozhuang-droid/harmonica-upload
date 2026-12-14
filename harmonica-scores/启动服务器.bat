@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 口琴训练库 - 本机服务器
echo.
echo   口琴训练库 - 本机服务器
echo   ================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   [错误] 没有检测到 Node.js。
  echo   请先安装 Node.js（https://nodejs.org 下载 LTS 版，一路下一步）。
  echo   安装完成后重新双击本文件。
  echo.
  pause
  exit /b
)

echo   正在启动服务，请保持此窗口开着...
echo.
node server.js
echo.
echo   服务已停止。
pause
