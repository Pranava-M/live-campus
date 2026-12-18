@echo off
rem Double-click to start Live Campus. Needs Java 17+ and Node.js 20+ (Python 3.9+ for cameras).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-dev.ps1"
if errorlevel 1 if not defined LIVECAMPUS_NO_PAUSE pause
