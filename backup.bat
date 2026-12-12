@echo off
setlocal
cd /d "%~dp0"
set MSG=%~1
if "%MSG%"=="" set MSG=chore: automated backup checkpoint %DATE% %TIME%

echo [Codewise] Ensuring environment files and local database are untracked...
git reset HEAD .env backend/.env backend/data/db.json >nul 2>&1

echo [Codewise] Staging changes...
git add -A
git reset HEAD .env backend/.env backend/data/db.json >nul 2>&1

echo [Codewise] Creating checkpoint commit...
git commit -m "%MSG%"

echo [Codewise] Pushing to GitHub...
git push origin main

echo.
echo [Codewise] Backup finished successfully!
pause
