# Starts the Live Campus backend on http://localhost:8090 (dev profile).
# Finds Java and Maven by itself, so neither has to be on PATH.
# Works in Windows PowerShell 5 (no "&&" anywhere).
#   Usage:  powershell -ExecutionPolicy Bypass -File scripts\run-backend.ps1 [extra Maven arguments]

param([Parameter(ValueFromRemainingArguments = $true)] [string[]] $MavenArgs)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$MavenVersion = "3.9.11"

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
    if (Test-Jdk $env:JAVA_HOME) { return $env:JAVA_HOME }
    $javac = Get-Command javac -ErrorAction SilentlyContinue
    if ($javac) {
        $dir = Split-Path -Parent (Split-Path -Parent $javac.Source)
        if (Test-Jdk $dir) { return $dir }
    }
    $roots = @(
        "$env:ProgramFiles\Java", "$env:ProgramFiles\Eclipse Adoptium", "$env:ProgramFiles\Microsoft",
        "$env:ProgramFiles\Zulu", "$env:ProgramFiles\Amazon Corretto", "$env:ProgramFiles\BellSoft",
        "$env:USERPROFILE\.jdks", "$env:LOCALAPPDATA\Programs\Eclipse Adoptium"
    )
    $found = @()
    foreach ($r in $roots) {
        if (Test-Path $r) {
            Get-ChildItem $r -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Jdk $_.FullName } |
                ForEach-Object { $found += $_.FullName }
        }
    }
    # Prefer the newest one that is at least Java 17.
    $best = $null; $bestMajor = 0
    foreach ($d in $found) {
        $m = Get-JavaMajor (Join-Path $d "bin\java.exe")
        if ($m -ge 17 -and $m -gt $bestMajor) { $best = $d; $bestMajor = $m }
    }
    return $best
}

function Find-Maven {
    $mvn = Get-Command mvn -ErrorAction SilentlyContinue
    if ($mvn) { return $mvn.Source }
    $dists = Join-Path $env:USERPROFILE ".m2\wrapper\dists"
    if (Test-Path $dists) {
        $cmd = Get-ChildItem $dists -Recurse -Filter "mvn.cmd" -ErrorAction SilentlyContinue |
            Where-Object { $_.Directory.Name -eq "bin" } | Sort-Object FullName -Descending | Select-Object -First 1
        if ($cmd) { return $cmd.FullName }
    }
    return $null
}

function Install-Maven {
    $target = Join-Path $env:USERPROFILE ".m2\wrapper\dists\live-campus-maven-$MavenVersion"
    $mvnCmd = Join-Path $target "apache-maven-$MavenVersion\bin\mvn.cmd"
    if (Test-Path $mvnCmd) { return $mvnCmd }

    $base = "https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/$MavenVersion"
    $zipName = "apache-maven-$MavenVersion-bin.zip"
    $zip = Join-Path $env:TEMP $zipName
    Write-Host "Downloading Maven $MavenVersion (first run only)..."
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $ProgressPreference = "SilentlyContinue"
    Invoke-WebRequest -UseBasicParsing -Uri "$base/$zipName" -OutFile $zip
    $expected = ((Invoke-WebRequest -UseBasicParsing -Uri "$base/$zipName.sha512").Content.ToString().Trim() -split '\s+')[0]
    $actual = (Get-FileHash -Algorithm SHA512 $zip).Hash
    if ($actual -ne $expected.ToUpper()) {
        Remove-Item $zip -Force
        throw "The Maven download didn't match its published checksum, so it wasn't used. Try again."
    }
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    Expand-Archive -Path $zip -DestinationPath $target -Force
    Remove-Item $zip -Force
    return $mvnCmd
}

$jdk = Find-Jdk
if (-not $jdk) {
    Write-Host ""
    Write-Host "No Java Development Kit (version 17 or newer) was found." -ForegroundColor Red
    Write-Host "Install one, then run this again. The quickest way is:" -ForegroundColor Red
    Write-Host "    winget install EclipseAdoptium.Temurin.21.JDK"
    Write-Host "or download it from https://adoptium.net"
    exit 1
}
$major = Get-JavaMajor (Join-Path $jdk "bin\java.exe")
if ($major -lt 17) {
    Write-Host "Java $major was found at $jdk, but Live Campus needs Java 17 or newer." -ForegroundColor Red
    exit 1
}
$env:JAVA_HOME = $jdk
$env:Path = (Join-Path $jdk "bin") + ";" + $env:Path

$maven = Find-Maven
if (-not $maven) { $maven = Install-Maven }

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
