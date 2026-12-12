@echo off
setlocal
cd /d "%~dp0"
if exist "AirDesk.exe" (
    start "" "AirDesk.exe" --host 0.0.0.0 --skip-adb --no-eco
) else (
    call start_airdesk.bat --host 0.0.0.0 --skip-adb --no-eco
)
