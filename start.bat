@echo off
cd /d "%~dp0"
echo Starting LiveTalk at http://localhost:8765  (close this window to stop)
start "" http://localhost:8765/index.html
python -m http.server 8765
