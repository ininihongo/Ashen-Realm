@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\node.exe" goto missing
echo Leave this window open. Use a trusted LAN or private VPN. Do not open a router port.
set "OPTIONS="
if exist "host.env" set "OPTIONS=--env-file=host.env"
"runtime\node.exe" %OPTIONS% worker\local-host.mjs --lan --open-browser
pause
exit /b
:missing
echo The bundled runtime is missing. Extract the full Windows Portable ZIP before opening this launcher.
pause
exit /b 1
