@echo off
rem Kaynnistaa prototyypin paikallisen palvelimen ja avaa sen selaimeen.
cd /d "%~dp0"
start "" http://localhost:8765/
py palvelin.py
