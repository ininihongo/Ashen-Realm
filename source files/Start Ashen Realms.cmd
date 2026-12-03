@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\node.exe" goto missing
set "OPTIONS="
if exist "host.env" set "OPTIONS=--env-file=host.env"
"runtime\node.exe" %OPTIONS% worker\local-host.mjs --open-browser
pause
exit /b
:missing
echo The bundled runtime is missing. Extract the full Windows Portable ZIP before opening this launcher.
pause
exit /b 1
