@echo off
setlocal
cd /d "%~dp0"

set "PASHUSAHAY_BACKEND_URL=http://127.0.0.1:8080"
set "AI_API_URL=http://127.0.0.1:5000"
set "WA_DRIVE_FOLDER=whatsapp"

echo ============================================
echo  PashuSahay WhatsApp Bot - Fresh Session
echo ============================================
echo.
echo  STEP 1: Deleting old WhatsApp session...
if exist wa-session (
  rmdir /s /q wa-session
  echo  Old session deleted.
) else (
  echo  No old session found.
)
echo.
echo  STEP 2: Starting bot with Anaya backend.
echo  Scan the QR with WhatsApp - Linked Devices.
echo  Chats and media will be mirrored to whatsapp/{chats,media}.
echo.
pause
node bot.js
