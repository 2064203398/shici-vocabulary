@echo off
cd /d "%~dp0"
for /f "tokens=5" %%p in ('netstat -aon ^| findstr ":8765" ^| findstr "LISTENING"') do set SERVER_PID=%%p
if not defined SERVER_PID start "" /min cmd /c "py -m http.server 8765 --bind 127.0.0.1"
timeout /t 1 /nobreak >nul
start "" http://127.0.0.1:8765
