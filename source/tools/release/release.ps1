# בניית הפצה X.Y לתיקייה versions\X.Y שליד code: HTML, exe, מתקין, zip-ים, STATUS.
# שימוש (מכל מקום): powershell -File release.ps1 -v 3.55 [-privacy '<מחרוזת שאסור שתופיע בקבצים>']
# לפני: bump.py (מספרי הגרסה), הרצת הבדיקות. אחרי: handoff.py.
param([Parameter(Mandatory = $true)][string]$v, [string]$privacy = '')
$ErrorActionPreference = 'Stop'
$code = (Resolve-Path "$PSScriptRoot\..\..\..").Path
$root = Split-Path $code -Parent
$out = "$root\versions\$v"
$src = "$code\source"
$env:Path = 'C:\Program Files\Go\bin;' + $env:Path
if (Test-Path "$out\Ktavya-$v.exe") { throw "versions\$v already has a build" }
New-Item -ItemType Directory -Force $out | Out-Null
Set-Location $src
python build.py KtavYad.html | Out-Null
Copy-Item "$src\KtavYad.html" "$out\Ktavya-$v.html"
Copy-Item "$src\KtavYad.html" "$src\windows-exe-go\KtavYad.html"
Set-Location "$src\windows-exe-go"
$t = go test -count=1 ./... 2>&1 | Select-Object -Last 1
"go test: $t"
# מפעיל Edge – גיבוי נייד (לא מותקן)
go build -ldflags "-H windowsgui -s -w" -o "$out\Ktavya-$v-Edge.exe" .
# המפעיל הראשי: Wails (windows-wails\build.py בונה את ה־HTML בעצמו ומריץ גם את הבדיקות של שני המפעילים)
$wout = Join-Path $env:TEMP "ktavya-wails-$v"
python "$src\windows-wails\build.py" --test --out $wout | Select-Object -Last 1
if ($LASTEXITCODE) { throw "Wails build failed: $LASTEXITCODE" }
Copy-Item "$wout\Ktavya-$v-Wails3.exe" "$out\Ktavya-$v.exe"
Remove-Item $wout -Recurse -Force
Set-Location "$src\installer"
& 'C:\Program Files (x86)\NSIS\makensis.exe' "-DVERSION=$v" "-DAPPEXE=$out\Ktavya-$v.exe" "-DOUTFILE=$out\Ktavya-Setup-$v.exe" ktavya.nsi | Select-Object -Last 1
Remove-Item "$src\KtavYad.html", "$src\windows-exe-go\KtavYad.html" -ErrorAction SilentlyContinue
Compress-Archive -Path "$out\Ktavya-$v.exe" -DestinationPath "$out\Ktavya-$v-exe.zip" -Force
Compress-Archive -Path "$out\Ktavya-Setup-$v.exe" -DestinationPath "$out\Ktavya-Setup-$v.zip" -Force
# קוד המקור: בלי git, node_modules, קבצים בנויים (גם out – תוצרי המפעיל הניסיוני), קובצי Python מהודרים, תוצרים מבחוץ (incoming)
# ובלי STATUS.md (יומן פנימי – נשמר בנפרד כ־Ktavya-STATUS-X.Y.md)
$stage = Join-Path $env:TEMP "ktavya-release-$v"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory $stage | Out-Null
robocopy $code "$stage\code" /E /XD node_modules .git __pycache__ incoming "$code\out" /XF *.exe *.pyc KtavYad.html STATUS.md /NFL /NDL /NJH /NJS | Out-Null
# robocopy: 0–7 הצלחה (1 = הועתקו קבצים), 8 ומעלה – שגיאה
if ($LASTEXITCODE -ge 8) { throw "robocopy failed: $LASTEXITCODE" }
$global:LASTEXITCODE = 0
Compress-Archive -Path "$stage\code\*" -DestinationPath "$out\Ktavya-source-$v.zip" -Force
Compress-Archive -Path "$out\Ktavya-source-$v.zip" -DestinationPath "$out\Ktavya-source-$v-pc.zip" -CompressionLevel NoCompression -Force
Remove-Item $stage -Recurse -Force
Copy-Item "$code\STATUS.md" "$out\Ktavya-STATUS-$v.md"
if ($privacy) {
  $n = (Select-String -Path "$out\*.md", "$out\*.html" -Pattern $privacy -SimpleMatch | Measure-Object).Count
  "privacy matches: $n"
}
Get-ChildItem $out | Select-Object Name, Length | Format-Table -AutoSize | Out-String
