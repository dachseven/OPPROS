@echo off
cd /d "%~dp0\.."
echo ====================================================
echo Ejecutando Suite de Pruebas de OPPROS...
echo ====================================================
node tests/run_all.js
pause
