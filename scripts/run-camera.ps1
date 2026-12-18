# Starts the Live Campus camera counter.
# First run: makes a private Python environment in camera-agent\.venv and installs the person detector.
# Works in Windows PowerShell 5 (no "&&" anywhere).
#   Usage:  powershell -ExecutionPolicy Bypass -File scripts\run-camera.ps1 [--demo] [--once] [--preview]

param([Parameter(ValueFromRemainingArguments = $true)] [string[]] $CounterArgs)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$agent = Join-Path $root "camera-agent"
$venv = Join-Path $agent ".venv"
$venvPython = Join-Path $venv "Scripts\python.exe"
$settings = Join-Path $agent "cameras.json"

function Find-Python {
    $candidates = @()
    $py = Get-Command py -ErrorAction SilentlyContinue
    if ($py) { $candidates += , @($py.Source, "-3") }
    $python = Get-Command python -ErrorAction SilentlyContinue
    if ($python -and $python.Source -notlike "*WindowsApps*") { $candidates += , @($python.Source) }
    foreach ($dir in @("$env:USERPROFILE\anaconda3", "$env:USERPROFILE\miniconda3", "$env:LOCALAPPDATA\Programs\Python\Python312",
                       "$env:LOCALAPPDATA\Programs\Python\Python311", "$env:LOCALAPPDATA\Programs\Python\Python310")) {
        $exe = Join-Path $dir "python.exe"
        if (Test-Path $exe) { $candidates += , @($exe) }
    }
    foreach ($c in $candidates) {
        $exe = $c[0]
        $extra = @($c | Select-Object -Skip 1)
        $previous = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        $version = (& $exe @extra -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>&1 | ForEach-Object { "$_" }) -join ""
        $ErrorActionPreference = $previous
        if ($version -match '^3\.(\d+)$' -and [int]$Matches[1] -ge 9) { return , $c }
    }
    return $null
}

$isDemo = $CounterArgs -contains "--demo"
if (-not $isDemo -and -not (Test-Path $settings)) {
    Copy-Item (Join-Path $agent "cameras.example.json") $settings
    Write-Host ""
    Write-Host "Created camera-agent\cameras.json. Fill it in, then run this again:" -ForegroundColor Yellow
    Write-Host "  - name:   what students see, e.g. Main mess"
    Write-Host "  - source: the camera's stream address (rtsp://...), or 0 for this computer's webcam"
    Write-Host "Each camera shows up in Live Campus by itself. To try it without cameras, run start-demo.cmd."
    Write-Host "This file stays on this computer. It is never committed to git."
    exit 1
}

if (-not (Test-Path $venvPython)) {
    $python = Find-Python
    if (-not $python) {
        Write-Host "Python 3.9 or newer wasn't found. Install it with:" -ForegroundColor Red
        Write-Host "    winget install Python.Python.3.12"
        exit 1
    }
    $exe = $python[0]
    $extra = @($python | Select-Object -Skip 1)
    Write-Host "Creating the camera counter's Python environment (first run only)..."
    & $exe @extra -m venv $venv
    if ($LASTEXITCODE -ne 0) { Write-Host "Couldn't create the Python environment." -ForegroundColor Red; exit 1 }
    Write-Host "Installing the person detector. This downloads about 1 GB the first time..."
    $ErrorActionPreference = "Continue"
    & $venvPython -m pip install --upgrade pip
    & $venvPython -m pip install -r (Join-Path $agent "requirements.txt")
    if ($LASTEXITCODE -ne 0) {
        Remove-Item -Recurse -Force $venv
        Write-Host "Installing the requirements failed. Check the internet connection and run this again." -ForegroundColor Red
        exit 1
    }
}

$ErrorActionPreference = "Continue"
Set-Location $agent
& $venvPython (Join-Path $agent "counter.py") @CounterArgs
exit $LASTEXITCODE
