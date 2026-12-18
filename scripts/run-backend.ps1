# Starts the Live Campus backend on http://localhost:8090 (dev profile).
# Finds Java by itself; Maven comes from PATH or the Maven Wrapper (backend\mvnw.cmd), so it needn't be installed.
# Works in Windows PowerShell 5 (no "&&" anywhere).
#   Usage:  powershell -ExecutionPolicy Bypass -File scripts\run-backend.ps1 [extra Maven arguments]

param([Parameter(ValueFromRemainingArguments = $true)] [string[]] $MavenArgs)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"

function Get-JavaMajor($javaExe) {
    # "java -version" prints to stderr, e.g. 'openjdk version "21.0.5" 2024-10-15'.
    # Windows PowerShell 5 turns redirected stderr into error records, which "Stop" would treat
    # as a failure, so relax that just for this call and read the lines as plain text.
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        $text = (& $javaExe -version 2>&1 | ForEach-Object { "$_" }) -join "`n"
    } finally {
        $ErrorActionPreference = $previous
    }
    if ($text -match 'version "(1\.)?(\d+)') { return [int]$Matches[2] }
    return 0
}

function Test-Jdk($dir) {
    if (-not $dir) { return $false }
    return (Test-Path (Join-Path $dir "bin\javac.exe")) -and (Test-Path (Join-Path $dir "bin\java.exe"))
}

function Find-Jdk {
    # JAVA_HOME and PATH often point at an old Java 8, so look everywhere and take the newest Java 17 or later.
    $found = @()
    if (Test-Jdk $env:JAVA_HOME) { $found += $env:JAVA_HOME }
    $javac = Get-Command javac -ErrorAction SilentlyContinue
    if ($javac) {
        $dir = Split-Path -Parent (Split-Path -Parent $javac.Source)
        if (Test-Jdk $dir) { $found += $dir }
    }
    $roots = @(
        "$env:ProgramFiles\Java", "$env:ProgramFiles\Eclipse Adoptium", "$env:ProgramFiles\Microsoft",
        "$env:ProgramFiles\Zulu", "$env:ProgramFiles\Amazon Corretto", "$env:ProgramFiles\BellSoft",
        "$env:USERPROFILE\.jdks", "$env:LOCALAPPDATA\Programs\Eclipse Adoptium"
    )
    foreach ($r in $roots) {
        if (Test-Path $r) {
            Get-ChildItem $r -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Jdk $_.FullName } |
                ForEach-Object { $found += $_.FullName }
        }
    }
    $best = $null; $bestMajor = 0
    foreach ($d in $found) {
        $m = Get-JavaMajor (Join-Path $d "bin\java.exe")
        if ($m -ge 17 -and $m -gt $bestMajor) { $best = $d; $bestMajor = $m }
    }
    return $best
}

function Find-Maven {
    # Maven on PATH if there is one; otherwise the Maven Wrapper in backend\ downloads Maven once by itself.
    $mvn = Get-Command mvn -ErrorAction SilentlyContinue
    if ($mvn) { return $mvn.Source }
    return (Join-Path $backend "mvnw.cmd")
}

$jdk = Find-Jdk
if (-not $jdk) {
    Write-Host ""
    Write-Host "No Java Development Kit 17 or newer was found (an older Java doesn't work)." -ForegroundColor Red
    Write-Host "Install one, then run this again. The quickest way is:" -ForegroundColor Red
    Write-Host "    winget install EclipseAdoptium.Temurin.21.JDK"
    Write-Host "or download it from https://adoptium.net"
    exit 1
}
$major = Get-JavaMajor (Join-Path $jdk "bin\java.exe")
$env:JAVA_HOME = $jdk
$env:Path = (Join-Path $jdk "bin") + ";" + $env:Path

$maven = Find-Maven

Write-Host "Java:  $jdk (Java $major)"
Write-Host "Maven: $maven"
Write-Host "Starting the backend on http://localhost:8090 ..."

Set-Location $backend
# Maven and the app log to stderr too; never let that stop this script.
$ErrorActionPreference = "Continue"
if (-not $MavenArgs -or $MavenArgs.Count -eq 0) {
    $MavenArgs = @("-Dspring-boot.run.profiles=dev", "spring-boot:run")
}
& $maven @MavenArgs
exit $LASTEXITCODE
