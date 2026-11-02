@echo off
cd /d "%~dp0\.."
echo.
echo  Publicando OPPROS en Firebase...
echo  -----------------------------------
firebase deploy --only hosting
echo.
echo  Listo! Visita: https://oppros.web.app
pause
