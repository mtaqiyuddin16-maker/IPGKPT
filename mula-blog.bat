@echo off
setlocal
cd /d "%~dp0"
title Sejarah Pendidikan Malaysia - Pelayan Blog

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js belum dipasang.
  echo Sila muat turun dan pasang Node.js 18 atau lebih baharu dari https://nodejs.org/
  echo.
  pause
  exit /b 1
)

echo.
echo Memulakan blog Sejarah Pendidikan Malaysia...
echo.
start "Pelayan Blog - Sejarah Pendidikan Malaysia" /D "%~dp0" cmd /k node server.js
timeout /t 2 >nul
start "" "http://localhost:3000"
exit /b 0
