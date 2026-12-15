@echo off
REM Jarvis PC Windows 11 Startup Helper
REM Place this file inside: %APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup
set "JARVIS_URL=http://localhost:3000"
start "Jarvis PC" "%JARVIS_URL%"
