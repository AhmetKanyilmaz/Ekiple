@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Ekiple-Yonetim.ps1" %*
set "EKIPLE_EXIT=%ERRORLEVEL%"
if not "%EKIPLE_EXIT%"=="0" (
  echo Kurulum basarisiz oldu. Pencereyi kapatmadan once hatayi kontrol edin.
  if "%~1"=="" pause
)
exit /b %EKIPLE_EXIT%
