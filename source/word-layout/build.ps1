# Compiles the Word add-in (RoshemWord.dll) with the .NET Framework 4.8 compiler and runs its checks.
# The Roshem setup installs the DLL (installer\ktavya.nsi, section "רושם ל־Word").
# Usage: build.ps1 [-out <folder>]   Prints the DLL path and version on the last two lines.
param([string]$out = (Join-Path $PSScriptRoot 'out'))
$ErrorActionPreference = 'Stop'
$src = Join-Path $PSScriptRoot 'src'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { throw '.NET Framework 4.8 compiler not found' }
$version = [regex]::Match((Get-Content (Join-Path $src 'RoshemApp.cs') -Raw -Encoding UTF8), 'const string Version="([^"]+)"').Groups[1].Value
if (-not $version) { throw 'Version not found in RoshemApp.cs' }
New-Item -ItemType Directory -Force $out | Out-Null
$dll = Join-Path $out 'RoshemWord.dll'
$refs = '-r:System.dll,System.Core.dll,System.Drawing.dll,System.Xml.dll,System.Runtime.Serialization.dll,System.Xml.Linq.dll,System.Web.Extensions.dll,System.IO.Compression.dll,System.Windows.Forms.dll,Microsoft.CSharp.dll'
$files = Get-ChildItem $src -Filter *.cs | Sort-Object Name | ForEach-Object FullName

function Invoke-Csc([string[]]$argv) {
    $log = & $csc -nologo @argv
    if ($LASTEXITCODE -ne 0) { $log | Write-Host; throw 'Compilation failed' }
}
Invoke-Csc (@('-target:library', '-platform:anycpu', '-optimize+', '-codepage:65001', '-warn:0', "-out:$dll", $refs) + $files)

# The pages of the pane when the engine of Roshem is chosen.
$engine = Join-Path $out 'engine'
if (Test-Path $engine) { Remove-Item $engine -Recurse -Force }
# Their builder is not in this repository yet. Without it the add-in is built without them, and says so when the engine is chosen.
$lab = Join-Path $PSScriptRoot '..\word-engine-lab\build.py'
if (Test-Path $lab) {
    python $lab $engine (Join-Path $PSScriptRoot 'engine') | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Engine pages failed' }
} else { Write-Warning 'word-engine-lab is missing: the pages of the Roshem engine are not built' }

# The checks run in a separate process, so the DLL is not left loaded here.
$runner = Join-Path $out 'checks.exe'
Invoke-Csc @('-target:exe', "-out:$runner", (Join-Path $PSScriptRoot 'tools\checks.cs'))
& $runner $dll
if ($LASTEXITCODE -ne 0) { throw 'Add-in checks failed' }
Remove-Item $runner
$dll
$version
