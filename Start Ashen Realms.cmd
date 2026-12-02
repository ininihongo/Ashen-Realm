@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS first, then reopen this file.
  pause
  exit /b 1
)
set "OPTIONS="
if exist "host.env" set OPTIONS=--env-file=host.env
node %OPTIONS% worker\local-host.mjs --open-browser
pause
