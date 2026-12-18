@echo off
rem Double-click to try Live Campus with a public sample video instead of CCTV.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-dev.ps1" -Demo
if errorlevel 1 if not defined LIVECAMPUS_NO_PAUSE pause
