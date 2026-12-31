# Builds a setup for the Word add-in alone, to try a new add-in version over an installed Roshem.
# Usage: setup.ps1 -out <folder>   Prints the setup path.
param([Parameter(Mandatory)][string]$out)
$ErrorActionPreference = 'Stop'
$work = Join-Path $PSScriptRoot 'out'
$dll, $version = & (Join-Path $PSScriptRoot 'build.ps1') -out $work | Select-Object -Last 2
New-Item -ItemType Directory -Force $out | Out-Null
$setup = Join-Path (Resolve-Path $out) "Roshem-Word-Test-Setup-$version.exe"
Push-Location (Join-Path $PSScriptRoot '..\installer')
try {
    & 'C:\Program Files (x86)\NSIS\makensis.exe' -V2 "-DWORDDLL=$dll" "-DWORDENGINE=$(Join-Path $work 'engine')" "-DWORDVER=$version" "-DOUTFILE=$setup" wordonly.nsi | Write-Host
    if ($LASTEXITCODE -ne 0) { throw 'makensis failed' }
} finally { Pop-Location }
$setup
