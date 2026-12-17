# Run from a clean Windows session with both Ktavya editions closed.
# No elevation. Only starts the two specified apps and observes their visible windows.
param(
  [Parameter(Mandatory=$true)][string]$Original,
  [string]$New = (Join-Path $PSScriptRoot '..\dist\Ktavya-3.59-Wails3-r2.exe'),
  [int]$Runs = 3
)
$ErrorActionPreference = 'Stop'
$baseDir = Join-Path $env:TEMP ('Ktavya-bench-' + [guid]::NewGuid().ToString('N'))
$results = @()
$oldBase = $env:KTAVYA_HOME_BASE
function Measure-KtavyaWindow([string]$Edition,[string]$Program,[int]$Run) {
  $programPath = (Resolve-Path -LiteralPath $Program).Path
  $env:KTAVYA_HOME_BASE = Join-Path $baseDir $Edition
  [void](New-Item -ItemType Directory -Force -Path $env:KTAVYA_HOME_BASE)
  $oldIDs = @(Get-Process | Select-Object -ExpandProperty Id)
  $watch = [Diagnostics.Stopwatch]::StartNew()
  $root = Start-Process -FilePath $programPath -PassThru
  $visible = $null
  while ($watch.Elapsed.TotalSeconds -lt 60) {
    $visible = Get-Process -Name 'msedge','chrome',$root.ProcessName -ErrorAction SilentlyContinue |
      Where-Object { $oldIDs -notcontains $_.Id -and $_.MainWindowHandle -ne 0 -and ($_.Id -eq $root.Id -or $_.MainWindowTitle -match 'כתביא') } |
      Select-Object -First 1
    if ($visible) { break }
    Start-Sleep -Milliseconds 60
  }
  $shown = $watch.ElapsedMilliseconds
  if (!$visible) { throw "No new window detected for $Edition. Close it before retrying." }
  Start-Sleep -Seconds 10
  $procs = @(Get-CimInstance -ClassName Win32_Process)
  $tree = @([int]$root.Id,[int]$visible.Id) | Sort-Object -Unique
  do {
    $children = @($procs | Where-Object { $tree -contains $_.ParentProcessId -and $tree -notcontains $_.ProcessId } | Select-Object -ExpandProperty ProcessId)
    $tree = @($tree) + $children
  } while ($children.Count -gt 0)
  $sample = @($procs | Where-Object { $tree -contains $_.ProcessId })
  $sum = ($sample | Measure-Object -Property PrivatePageCount -Sum).Sum
  $row = [pscustomobject]@{Edition=$Edition; Run=$Run; FirstVisibleWindowMs=$shown; PrivateMiB=[math]::Round($sum/1MB,1); Processes=$sample.Count}
  Write-Host ($row | Format-List | Out-String)
  [void](Read-Host 'Close the measured window normally and press Enter')
  if (!$root.WaitForExit(60000)) { throw 'Launcher is still running. Close it normally.' }
  return $row
}
try {
  for ($i=1; $i -le $Runs; $i++) {
    $results += Measure-KtavyaWindow 'Original' $Original $i
    $results += Measure-KtavyaWindow 'Wails3' $New $i
    $results | Export-Csv -NoTypeInformation -Encoding UTF8 -Path (Join-Path $baseDir 'results.csv')
  }
  Write-Host "Measurements and temporary profiles: $baseDir"
} finally { $env:KTAVYA_HOME_BASE = $oldBase }
