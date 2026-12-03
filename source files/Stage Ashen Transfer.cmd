@echo off
setlocal DisableDelayedExpansion
cd /d "%~dp0"
if not exist "runtime\node.exe" goto missing
echo For trusted players only. Verify their sender fingerprint with them separately.
powershell -NoProfile -Command "$p=Read-Host 'Full path to received JSON file'; $f=Read-Host 'Verified sender fingerprint'; if ($f -cnotmatch '^[a-f0-9]{64}$') {throw 'Bad fingerprint'}; $o=@(); if(Test-Path -LiteralPath 'host.env') {$o+= '--env-file=host.env'}; & '.\runtime\node.exe' @o worker/local-host.mjs --stage-transfer $p.Trim([char]34) $f; exit $LASTEXITCODE"
pause
exit /b
:missing
echo The bundled runtime is missing. Extract the full Windows Portable ZIP before opening this launcher.
pause
exit /b 1
