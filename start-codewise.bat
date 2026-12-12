@echo off
echo Starting Codewise...
cd /d "%~dp0"
if not exist "package.json" (
  echo ERROR: package.json was not found. Open this script from the codewise-frontend project folder.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing Codewise dependencies for the first run...
  call npm install
  if errorlevel 1 (
    echo Failed to install dependencies.
    pause
    exit /b 1
  )
)

call npm run dev
if errorlevel 1 (
  echo Codewise did not start. Review the error above.
  pause
)
