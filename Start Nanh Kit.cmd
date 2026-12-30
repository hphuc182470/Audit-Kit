@echo off
title Nanh Kit
where node >nul 2>nul
if not errorlevel 1 goto run
echo Nanh Kit needs Node.js, a free program.
choice /c YN /m "Install it now"
if errorlevel 2 exit /b 1
winget install -e --id OpenJS.NodeJS.LTS
echo Close this window, then start Nanh Kit again.
pause
exit /b 0
:run
node "%~dp0app\server.js"
if errorlevel 1 pause
