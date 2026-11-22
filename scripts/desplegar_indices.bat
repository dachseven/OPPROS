@echo off
cd /d "%~dp0\.."
echo.
echo  ========================================================
echo  Desplegando indices y reglas en Cloud Firestore (oppros)
echo  ========================================================
firebase deploy --only firestore:indexes,firestore:rules
echo.
echo  Listo! Los indices se estan construyendo en Cloud Firestore.
echo  Podes seguir el estado en la consola:
echo  https://console.firebase.google.com/project/oppros/firestore/indexes
pause
