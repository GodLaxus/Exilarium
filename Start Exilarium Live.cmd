@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22 or later is required for the optional live-rate launcher.
  echo Open index.html directly to use Exilarium offline.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:48231/ in your browser after Exilarium is ready.
node scripts\poe-ninja-relay.cjs
pause
