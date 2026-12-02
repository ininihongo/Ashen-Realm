@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\node.exe" goto missing
if not exist "host.env" goto configure
"runtime\node.exe" --env-file=host.env worker\local-host.mjs --sync-now
pause
exit /b
:configure
echo GitHub backups are not set up. Open GitHub Backup - Start Here.txt to get started.
pause
exit /b 1
:missing
echo The bundled runtime is missing. Extract the full Windows Portable ZIP before opening this launcher.
pause
exit /b 1
