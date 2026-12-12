@echo off
setlocal
cd /d "%~dp0"

set "PASHUSAHAY_BACKEND_URL=http://127.0.0.1:8080"
set "AI_API_URL=http://127.0.0.1:5000"
set "WA_DRIVE_FOLDER=whatsapp"

echo ============================================
echo   Anaya Sen AI - PashuSahay WhatsApp Bot
echo ============================================
echo.

echo [1/3] Checking PashuSahay backend on port 8080...
netstat -ano | findstr /R /C:":8080 .*LISTENING" >nul
if errorlevel 1 (
  echo       Starting backend with Anaya model...
  pushd "%~dp0..\backend"
  start "PashuSahay Backend (Anaya)" /min cmd /c "node src/server.js"
  popd
  timeout /t 8 /nobreak >nul
) else (
  echo       Backend already running.
)

echo.
echo [2/3] Checking analysis helper on port 5000...
netstat -ano | findstr /R /C:":5000 .*LISTENING" >nul
if errorlevel 1 (
  echo       Starting Python analysis server...
  start "PashuRaksha Analysis Server" /min cmd /c "python server.py"
  timeout /t 12 /nobreak >nul
) else (
  echo       Analysis server already running.
)

echo.
echo [3/3] Starting WhatsApp bot...
echo       AI persona : Anaya Sen AI (anaya.gguf)
echo       Drive folder: whatsapp/{chats,media}
echo       Session is SAVED. Scan QR only if asked.
echo.
node bot.js
pause
