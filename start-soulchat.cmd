@echo off
setlocal
cd /d "%~dp0"
set "SC_HOME=.local\soulchat-deploy"
set "SC_MODEL=%SC_HOME%\SoulChat2.0-Qwen2-7B-Q4_K_M.gguf"
if not exist "%SC_HOME%\engine\llama-server.exe" goto missing
if not exist "%SC_MODEL%" goto missing
echo Starting SoulChat on 127.0.0.1:8001. Keep this window open. Press Ctrl+C to stop.
"%SC_HOME%\engine\llama-server.exe" -m "%SC_MODEL%" --alias SoulChat2.0-Qwen2-7B --host 127.0.0.1 --port 8001 -ngl 99 -c 4096 --parallel 1 --chat-template chatml --no-webui --no-slots --log-disable
if errorlevel 1 pause
exit /b
:missing
echo Local model or inference engine missing. See README.md for the required deployment files.
pause
exit /b 1
