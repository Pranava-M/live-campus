# Starts all of Live Campus, each part in its own window:
#   backend (http://localhost:8090), website (http://localhost:5180) and, when there is something to count,
#   the camera counter. Then opens the website.
# Works in Windows PowerShell 5 (no "&&" anywhere).
#   Usage:  powershell -ExecutionPolicy Bypass -File scripts\start-dev.ps1 [-Demo]
#   -Demo   count people in a public sample video instead of CCTV, to try it without cameras.

param([switch] $Demo)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backend  = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$settings = Join-Path $root "camera-agent\cameras.json"

function Test-Tool($name, $hint) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        Write-Host "Missing '$name'. $hint" -ForegroundColor Red
        exit 1
    }
}

# Starts one part in its own PowerShell window. With LIVECAMPUS_LOG_DIR set (used by CI), it runs hidden
# and writes its output to <name>.out.log and <name>.err.log there instead.
function Start-Part($name, [string[]] $psArgs) {
    if ($env:LIVECAMPUS_LOG_DIR) {
        New-Item -ItemType Directory -Force -Path $env:LIVECAMPUS_LOG_DIR | Out-Null
        Start-Process powershell -WindowStyle Hidden -ArgumentList $psArgs `
            -RedirectStandardOutput (Join-Path $env:LIVECAMPUS_LOG_DIR "$name.out.log") `
            -RedirectStandardError (Join-Path $env:LIVECAMPUS_LOG_DIR "$name.err.log")
    } else {
        Start-Process powershell -ArgumentList (@("-NoExit") + $psArgs)
    }
}

function Test-Up($url) {
    try {
        $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
        return $r.StatusCode -lt 500
    } catch {
        return $false
    }
}

# A camera settings file counts as filled in once it no longer has the example's placeholder address.
function Test-CamerasReady {
    if (-not (Test-Path $settings)) { return $false }
    $text = Get-Content $settings -Raw
    return -not ($text -match 'camera-ip' -or $text -match 'PASTE' -or $text -match 'CHANGE_ME')
}

Test-Tool "node" "Install Node.js 20 or newer:  winget install OpenJS.NodeJS.LTS  (or https://nodejs.org), then run this again."
Test-Tool "npm"  "Install Node.js 20 or newer:  winget install OpenJS.NodeJS.LTS  (or https://nodejs.org), then run this again."

if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
    Write-Host "Installing the website's packages (first run only, about a minute)..."
    Push-Location $frontend
    $ErrorActionPreference = "Continue"
    npm install
    $ok = $LASTEXITCODE -eq 0
    $ErrorActionPreference = "Stop"
    Pop-Location
    if (-not $ok) {
        Write-Host "npm install failed. Check the internet connection and run this again." -ForegroundColor Red
        exit 1
    }
}

if (Test-Up "http://localhost:8090/actuator/health") {
    Write-Host "The backend is already running on http://localhost:8090."
} else {
    Write-Host "Starting the backend on http://localhost:8090 (its own window)..."
    # run-backend.ps1 finds Java itself and uses the Maven Wrapper, so Maven needn't be installed.
    $runBackend = Join-Path $PSScriptRoot "run-backend.ps1"
    Start-Part "backend" @("-ExecutionPolicy", "Bypass", "-File", "`"$runBackend`"")
}

if (Test-Up "http://localhost:5180") {
    Write-Host "The website is already running on http://localhost:5180."
} else {
    Write-Host "Starting the website on http://localhost:5180 (its own window)..."
    # Doubling ' keeps a folder name like "Ravi's files" from ending the quoted path early.
    $frontendQuoted = $frontend -replace "'", "''"
    Start-Part "frontend" @("-Command", "Set-Location -LiteralPath '$frontendQuoted'; npm run dev")
}

Write-Host "Waiting for the backend. The first run downloads Maven and the libraries, so it can take a few minutes..."
$deadline = (Get-Date).AddMinutes(10)
while (-not (Test-Up "http://localhost:8090/actuator/health")) {
    if ((Get-Date) -gt $deadline) {
        Write-Host "The backend didn't start within 10 minutes. Look at its window for the error." -ForegroundColor Red
        exit 1
    }
    Start-Sleep -Seconds 3
}
Write-Host "Backend is up." -ForegroundColor Green

$runCamera = Join-Path $PSScriptRoot "run-camera.ps1"
if ($Demo) {
    Write-Host "Starting the camera counter on the sample video (its own window)..."
    Start-Part "camera" @("-ExecutionPolicy", "Bypass", "-File", "`"$runCamera`"", "--demo")
} elseif (Test-CamerasReady) {
    Write-Host "Starting the camera counter for the cameras in camera-agent\cameras.json (its own window)..."
    Start-Part "camera" @("-ExecutionPolicy", "Bypass", "-File", "`"$runCamera`"")
} else {
    if (-not (Test-Path $settings)) {
        Copy-Item (Join-Path $root "camera-agent\cameras.example.json") $settings
    }
    Write-Host ""
    Write-Host "No cameras yet. To add CCTV, open camera-agent\cameras.json, put each camera's name and stream" -ForegroundColor Yellow
    Write-Host "address (rtsp://...) in it, save, and run start.cmd again. To try it without cameras, run start-demo.cmd." -ForegroundColor Yellow
}

try { Start-Process "http://localhost:5180" } catch { }
Write-Host ""
Write-Host "Live Campus is open at http://localhost:5180" -ForegroundColor Green
Write-Host "The first account you create becomes the admin. In this local setup the verification email"
Write-Host "is shown on the screen instead of being sent."
Write-Host "To stop, close the backend, website and camera counter windows."
