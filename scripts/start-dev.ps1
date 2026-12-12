# Starts the Live Campus backend and frontend, each in its own window.
# Works in Windows PowerShell 5 (no "&&" anywhere).
#   Usage:  powershell -ExecutionPolicy Bypass -File scripts\start-dev.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

function Test-Tool($name, $hint) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        Write-Host "Missing '$name'. $hint" -ForegroundColor Red
        exit 1
    }
}

Test-Tool "java" "Install JDK 17 or newer (https://adoptium.net)."
Test-Tool "mvn"  "Install Apache Maven 3.9+ (https://maven.apache.org/download.cgi) and add it to PATH."
Test-Tool "node" "Install Node.js 20 or newer (https://nodejs.org)."
Test-Tool "npm"  "Install Node.js 20 or newer (https://nodejs.org)."

$backend  = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"

if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
    Write-Host "Installing frontend packages (first run only)..."
    Push-Location $frontend
    npm install
    Pop-Location
}

Write-Host "Starting backend on http://localhost:8080 ..."
Start-Process powershell -ArgumentList @(
    "-NoExit", "-Command",
    "Set-Location '$backend'; mvn `"-Dspring-boot.run.profiles=dev`" spring-boot:run"
)

Write-Host "Starting frontend on http://localhost:5173 ..."
Start-Process powershell -ArgumentList @(
    "-NoExit", "-Command",
    "Set-Location '$frontend'; npm run dev"
)

Write-Host ""
Write-Host "Give the backend about 30 seconds the first time, then open http://localhost:5173"
Write-Host "The first account you create becomes the admin."
