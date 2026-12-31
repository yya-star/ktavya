# Shows a Word document laid out by Roshem's engine next to the pages of the add-in. Nothing is installed or changed.
# Usage: try.ps1 [-doc <file.docx>] [-seconds <n>]   Without -doc a file is asked for.
param([string]$doc, [int]$seconds = 0)
$ErrorActionPreference = 'Stop'
if (-not $doc) {
    Add-Type -AssemblyName System.Windows.Forms
    $ask = New-Object System.Windows.Forms.OpenFileDialog
    $ask.Filter = 'Word (*.docx)|*.docx'
    if ($ask.ShowDialog() -ne 'OK') { return }
    $doc = $ask.FileName
}
$doc = (Resolve-Path -LiteralPath $doc).Path
$out = Join-Path $PSScriptRoot 'out'
# The pages hold the text of the document, so they stay in the temporary folder and are removed at the end.
$page = Join-Path $env:TEMP ('roshem-lab-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $out, $page | Out-Null
$dll = Join-Path $PSScriptRoot '..\word-layout\out\RoshemWord.dll'
if (-not (Test-Path $dll)) { $dll = (& (Join-Path $PSScriptRoot '..\word-layout\build.ps1') | Select-Object -Last 2)[0] }
$reader = Join-Path $out 'reader.exe'
$lab = Join-Path $out 'lab.exe'
try {
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" -nologo -codepage:65001 '-r:System.Drawing.dll' '-r:System.Web.Extensions.dll' "-out:$reader" (Join-Path $PSScriptRoot 'reader.cs')
    if ($LASTEXITCODE) { throw 'reader.cs was not compiled' }
    if (-not (Test-Path $lab)) {
        $env:CGO_ENABLED = '0'
        Push-Location $PSScriptRoot
        try { & 'C:\Program Files\Go\bin\go.exe' build -tags production -ldflags '-s -w -H windowsgui' -o $lab . } finally { Pop-Location }
        if ($LASTEXITCODE) { throw 'main.go was not compiled' }
    }
    python (Join-Path $PSScriptRoot 'build.py') $page
    if ($LASTEXITCODE) { throw 'The page was not built' }
    & $reader $dll $doc $page
    if ($LASTEXITCODE) { throw 'The document was not read' }
    $given = @("`"$page`"")
    if ($seconds) { $given += $seconds }
    Start-Process $lab -ArgumentList $given -Wait
    if (Test-Path "$page\window.json") { Get-Content "$page\window.txt" | ForEach-Object { "ready after $_ ms" } } else { 'The window closed before the pages were ready' }
} finally { Remove-Item -Recurse -Force $page }
