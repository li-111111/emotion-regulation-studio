@echo off
cd /d "%~dp0"
if not exist .env (
  echo Copy .env.example to .env and configure your model API key first.
  pause
  exit /b 1
)
echo Keep this window open while using cloud planning. Press Ctrl+C to stop.
call npm run gateway
pause
