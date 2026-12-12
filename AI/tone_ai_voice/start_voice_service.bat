@echo off
setlocal
cd /d "%~dp0"

echo ============================================
echo   PashuSahay - Multi-Language Voice Service
echo   (Anaya female / Arjun male, same tone)
echo ============================================
echo.

if "%VOICE_PORT%"=="" set "VOICE_PORT=5055"

echo [1/2] Checking Python packages...
python -c "import edge_tts, flask, flask_cors" 1>nul 2>nul
if errorlevel 1 (
  echo       Installing voice dependencies...
  python -m pip install -r requirements.txt
)

echo [2/2] Starting voice service on http://127.0.0.1:%VOICE_PORT%
echo       The Node backend calls this automatically when it is running.
echo       Press Ctrl+C to stop.
echo.
python fast_voice_service.py
pause
