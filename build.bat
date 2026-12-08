@echo off
setlocal
title Nocturne - build
cd /d "%~dp0"
echo.
echo  Nocturne: building the installer
echo  Folder: %cd%
echo.
echo %cd% | findstr /i /c:"\Temp\" >nul
if %errorlevel%==0 goto fromzip
where node >nul 2>nul
if errorlevel 1 goto nonode
echo [1/2] Installing dependencies (internet needed, 1-3 min)...
call npm install
if errorlevel 1 goto fail
echo [2/2] Building installer...
call npm run dist
if errorlevel 1 goto fail
echo.
echo  DONE. The installer is in the "dist" folder: Nocturne-Setup-1.0.2.exe
explorer dist
goto end
:fromzip
echo  ERROR: the archive was not extracted. Right-click the zip - Extract All, then run build.bat from the extracted folder.
goto end
:nonode
echo  ERROR: Node.js not found. Install the LTS version from https://nodejs.org , restart this window and run build.bat again.
goto end
:fail
echo  ERROR: build failed. See the red text above. Common fix: enable Windows "Developer Mode" or run build.bat as Administrator.
:end
echo.
pause
