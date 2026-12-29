@echo off
setlocal EnableExtensions
title VR Medical Simulation - local app
cd /d "%~dp0"

rem Launcher for the local simulation build.
rem
rem   1. Starts the zero-dependency static server from scripts\serve.mjs
rem   2. Waits for it to answer on localhost
rem   3. Opens Chrome (or Edge) in app mode: no tabs, no address bar
rem
rem Plain HTTP is correct here: localhost counts as a secure context, so WebXR
rem works and no certificate warning appears. The default HTTPS mode is only
rem needed when a headset loads the page across the LAN.
rem
rem SteamVR must be running with SteamVR selected as the OpenXR runtime before
rem you press Enter VR. See LOCAL_APP_SETUP.md.

set "PORT=3000"
set "URL=http://localhost:%PORT%/"
set "PF86=%ProgramFiles(x86)%"

where node >nul 2>nul
if errorlevel 1 goto nonode

rem Reuse a server that is already up on this port.
curl -s -o nul --max-time 2 "%URL%" >nul 2>nul
if not errorlevel 1 goto launch

echo Starting the local server on port %PORT% ...
start "MedSim local server" /min cmd /c node "scripts\serve.mjs" dist --http --port=%PORT%

set /a tries=0
:wait
curl -s -o nul --max-time 2 "%URL%" >nul 2>nul
if not errorlevel 1 goto launch
set /a tries+=1
if %tries% geq 25 goto failed
timeout /t 1 >nul
goto wait

:failed
echo.
echo   The server did not answer on port %PORT%.
echo   Close any other MedSim server window, then run this to see the reason:
echo.
echo       node scripts\serve.mjs dist --http --port=%PORT%
echo.
pause
exit /b 1

:launch
rem Chromium is required: WebXR needs Chromium's OpenXR backend on Windows.
set "BROWSER="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%PF86%\Google\Chrome\Application\chrome.exe" set "BROWSER=%PF86%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%PF86%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%PF86%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

if not defined BROWSER goto fallback

start "" "%BROWSER%" --app="%URL%"
exit /b 0

:fallback
echo Chrome and Edge were not found in the usual places.
echo Opening your default browser instead - press Enter VR once the page loads.
start "" "%URL%"
exit /b 0

:nonode
echo.
echo   Node.js was not found on PATH.
echo   Install the LTS build from https://nodejs.org/ and run this file again.
echo.
pause
exit /b 1
