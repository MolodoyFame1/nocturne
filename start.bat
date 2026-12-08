@echo off
setlocal
title Nocturne
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
if not exist node_modules call npm install
call npm start
goto end
:nonode
echo Node.js not found. Install the LTS version from https://nodejs.org and run again.
:end
pause
