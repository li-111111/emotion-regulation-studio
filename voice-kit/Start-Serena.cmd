@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\crispasr.exe" goto :missing
if not exist "models\qwen3-tts-customvoice.gguf" goto :missing
if not exist "models\qwen3-tts-tokenizer.gguf" goto :missing
echo Starting Serena at 127.0.0.1:8801. Keep this window open while using local voice.
"runtime\crispasr.exe" --server --host 127.0.0.1 --port 8801 --backend qwen3-tts-customvoice -m "models\qwen3-tts-customvoice.gguf" --codec-model "models\qwen3-tts-tokenizer.gguf" -l zh -t 6 --no-punctuation
set "studio_voice_exit=%errorlevel%"
if not "%studio_voice_exit%"=="0" pause
exit /b %studio_voice_exit%

:missing
echo Voice files are missing. Extract the entire ZIP into one folder.
pause
exit /b 1
