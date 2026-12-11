@echo off
rem Instala a Ponte das Etiquetas (ScanLog) neste computador, sem administrador.
rem Copia o programa para %LOCALAPPDATA%\ScanLogPonte, abre agora e
rem passa a abrir sozinho quando o Windows liga (pasta Inicializar).
rem Para remover: instalar-ponte.bat /remover
setlocal
set "DESTINO=%LOCALAPPDATA%\ScanLogPonte"
set "INICIAR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\ScanLog Ponte Etiquetas.vbs"

taskkill /f /fi "WINDOWTITLE eq ScanLogPonte" >nul 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*ponte-etiquetas.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }" >nul 2>&1

if /i "%~1"=="/remover" (
  del "%INICIAR%" >nul 2>&1
  rmdir /s /q "%DESTINO%" >nul 2>&1
  echo Ponte removida.
  pause
  exit /b 0
)

if not exist "%~dp0ponte-etiquetas.ps1" (
  echo Coloque o arquivo ponte-etiquetas.ps1 na mesma pasta deste instalador.
  pause
  exit /b 1
)
mkdir "%DESTINO%" >nul 2>&1
copy /y "%~dp0ponte-etiquetas.ps1" "%DESTINO%\ponte-etiquetas.ps1" >nul

> "%INICIAR%" echo CreateObject("WScript.Shell").Run "powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""%DESTINO%\ponte-etiquetas.ps1""", 0, False

wscript "%INICIAR%"
echo.
echo Ponte das Etiquetas instalada e aberta.
echo Volte para a pagina de Etiquetas e clique em "procurar de novo".
echo.
pause
