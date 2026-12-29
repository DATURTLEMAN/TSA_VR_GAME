@echo off
setlocal EnableExtensions
title VR Medical Simulation - Meta Quest 2 / 3 over Wi-Fi
cd /d "%~dp0"

rem Serves dist\ over HTTPS on this PC's LAN address so Meta Quest Browser can
rem open it and start an immersive WebXR session.
rem
rem HTTPS is not optional here: WebXR is only available in a secure context,
rem and unlike localhost a LAN address is not secure over plain HTTP. So this
rem uses the default certificate mode of scripts\serve.mjs, which generates a
rem self-signed certificate once and lists every address this PC has.
rem
rem Full instructions: QUEST_2_INSTALL.md

set "PORT=8443"
set "URL=https://localhost:%PORT%/"

where node >nul 2>nul
if errorlevel 1 goto nonode

rem Reuse a server that is already up on this port.
curl -sk -o nul --max-time 2 "%URL%" >nul 2>nul
if not errorlevel 1 goto ready

echo Starting the HTTPS server on port %PORT% ...
start "MedSim Quest server" /min cmd /c node "scripts\serve.mjs" dist --port=%PORT%

set /a tries=0
:wait
curl -sk -o nul --max-time 2 "%URL%" >nul 2>nul
if not errorlevel 1 goto ready
set /a tries+=1
if %tries% geq 30 goto failed
timeout /t 1 >nul
goto wait

:failed
echo.
echo   The server did not answer on port %PORT%.
echo   Close any other MedSim server window, then run this to see the reason:
echo.
echo       node scripts\serve.mjs dist --port=%PORT%
echo.
pause
exit /b 1

:ready
rem First IPv4 address, i.e. the one the headset can reach over Wi-Fi.
set "LANIP="
for /f "tokens=2 delims=:" %%A in ('ipconfig ^| findstr /c:"IPv4"') do if not defined LANIP set "LANIP=%%A"
set "LANIP=%LANIP: =%"

echo.
echo   ============================================================
echo    Put the headset on and open this in Meta Quest Browser:
echo.
if defined LANIP echo        https://%LANIP%:%PORT%/
if not defined LANIP echo        (this PC has no LAN address - check Wi-Fi/Ethernet)
echo.
echo    On this PC:  %URL%
echo   ============================================================
echo.
echo   First visit only: the certificate is self-signed, so the browser
echo   warns once. Choose "Advanced" then "Proceed".
echo.
echo   Then press "Enter VR" in the headset.
echo.

where adb >nul 2>nul
if errorlevel 1 goto noadb
echo   Checking the USB link to the headset ...
adb reverse tcp:%PORT% tcp:%PORT% >nul 2>nul
if errorlevel 1 goto adbnolink
echo   USB link ready. Alternative address (no certificate warning):
echo        https://localhost:%PORT%/
echo.
goto done

:adbnolink
echo   adb is installed but no headset answered. Enable Developer Mode and
echo   connect the USB cable, then run this file again for that option.
echo.
goto done

:noadb
echo   Optional: install Android Platform Tools for the USB (adb) option, which
echo   reaches the same server at https://localhost:%PORT%/ with no warning.
echo.
goto done

:done
echo   Keep the minimised "MedSim Quest server" window open while testing.
echo   Close it to stop serving.
echo.
pause
exit /b 0

:nonode
echo.
echo   Node.js was not found on PATH.
echo   Install the LTS build from https://nodejs.org/ and run this file again.
echo.
pause
exit /b 1
