@echo off
setlocal enabledelayedexpansion
echo ============================================================
echo  Maciota Technical SEO - Instalador do Host Nativo (Scripts)
echo ============================================================
echo.

set "EXT_ID=%~1"
if "%EXT_ID%"=="" (
  echo Abra chrome://extensions e copie o ID da extensao Maciota Technical SEO.
  set /p EXT_ID="Cole o ID da extensao: "
)

if "%EXT_ID%"=="" (
  echo [ERRO] ID da extensao nao informado.
  pause
  exit /b 1
)

set "HOST_DIR=%~dp0"
set "HOST_BAT=%HOST_DIR%maciota-host.bat"
set "HOST_BAT_JSON=%HOST_BAT:\=\\%"
set "MANIFEST_PATH=%HOST_DIR%com.maciota.seo_runner.json"

(
echo {
echo   "name": "com.maciota.seo_runner",
echo   "description": "Maciota Technical SEO Local Script Runner",
echo   "path": "%HOST_BAT_JSON%",
echo   "type": "stdio",
echo   "allowed_origins": [
echo     "chrome-extension://%EXT_ID%/"
echo   ]
echo }
) > "%MANIFEST_PATH%"

reg add "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.maciota.seo_runner" /ve /t REG_SZ /d "%MANIFEST_PATH%" /f >nul
reg add "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.maciota.seo_runner" /ve /t REG_SZ /d "%MANIFEST_PATH%" /f >nul

echo.
echo [OK] Host Nativo registrado com sucesso!
echo Manifesto: %MANIFEST_PATH%
echo Extensao:  chrome-extension://%EXT_ID%/
echo.
echo Agora voce pode executar scripts Python, .bat e npm direto pela extensao.
pause
