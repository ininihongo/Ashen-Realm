@echo off
setlocal
cd /d "%~dp0"
if exist "host.env" goto edit
if not exist "host.env.example" goto missing
copy /-Y "host.env.example" "host.env" >nul
if errorlevel 1 goto failed
:edit
start "" notepad.exe "%CD%\host.env"
exit /b 0
:missing
echo host.env.example is missing. Extract the portable game again and retry.
pause
exit /b 1
:failed
echo Could not create host.env. Extract the game to a folder you can write to, then retry.
pause
exit /b 1
