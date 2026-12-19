@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (
  echo Node.js 22 or later is required for this optional developer launcher.
  pause
  exit /b 1
)
node scripts\poe-ninja-relay.cjs
pause
