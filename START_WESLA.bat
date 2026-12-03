@echo off
chcp 65001 >nul
title WESLA - وِصلة
cd /d "%~dp0"
echo.
echo ============================================
echo          WESLA - وِصلة
echo       Starting your marketplace...
echo ============================================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed.
  echo Please install the LTS version from https://nodejs.org/
  echo Then run START_WESLA.bat again.
  pause
  exit /b 1
)
if not exist "data" mkdir data
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3030"
node server.js
if errorlevel 1 (
  echo.
  echo WESLA stopped because of an error.
  pause
)
