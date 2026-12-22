# ניסוי: Word אמיתי פותח קובץ, שומר בלי שינוי (s1), ואז עורך כמו משתמש ושומר (s2). לא נוגע ב־Word פתוח של המשתמש ולא בלוח ההעתקה.
param([Parameter(Mandatory = $true)][string]$Dir)
$ErrorActionPreference = 'Stop'
$w = New-Object -ComObject Word.Application
$mine = ($w.Documents.Count -eq 0)
$w.DisplayAlerts = 0
$log = New-Object Collections.Generic.List[string]
function P($d, $txt) { foreach ($p in $d.Paragraphs) { if ($p.Range.Text -like "*$txt*") { return $p } }; throw "not found: $txt" }
function Step($name, [scriptblock]$b) { try { & $b; $log.Add("ok $name") } catch { $log.Add("FAIL $name : " + $_.Exception.Message) } }
try {
  foreach ($kind in 'point', 'span') {
    $f = Join-Path $Dir "$kind.docx"
    $s1 = Join-Path $Dir "$kind-s1.docx"
    $s2 = Join-Path $Dir "$kind-s2.docx"
    # 1. פתיחה ושמירה בלי שינוי
    Copy-Item -LiteralPath $f -Destination $s1 -Force
    $d = $w.Documents.Open($s1, $false, $false, $false)
    $d.Saved = $false; $d.Save()
    $d.Close(0)
    Copy-Item -LiteralPath $s1 -Destination $s2 -Force
    # 2. עריכות
    $d = $w.Documents.Open($s2, $false, $false, $false)
    Step "$kind insert-middle" { $p = P $d 'פסקה אחת'; $r = $d.Range($p.Range.Start + 5, $p.Range.Start + 5); $r.InsertAfter('נוספת ') }
    Step "$kind delete" { $p = P $d 'פסקה שתיים'; $p.Range.Delete() | Out-Null }
    Step "$kind move-to-end" { $p = P $d 'פסקה שלוש'; $src = $p.Range; $d.Content.InsertParagraphAfter(); $last = $d.Paragraphs.Last.Range; $last.FormattedText = $src.FormattedText; $src.Delete() | Out-Null }
    Step "$kind copy" { $p4 = P $d 'פסקה ארבע'; $p5 = P $d 'פסקה חמש'; $t = $d.Range($p5.Range.End, $p5.Range.End); $t.FormattedText = $p4.Range.FormattedText }
    Step "$kind type-at-start" { $p = P $d 'פסקה חמש'; $r = $d.Range($p.Range.Start, $p.Range.Start); $r.InsertBefore('התחלה ') }
    Step "$kind style" { $p = P $d 'פסקה שש'; $p.Range.Style = -2 }
    Step "$kind replace-all-text" { $p = P $d 'פסקה שבע'; $r = $d.Range($p.Range.Start, $p.Range.End - 1); $r.Text = 'טקסט חדש לגמרי בפסקה' }
    Step "$kind split" { $p = P $d 'פסקה תשע'; $r = $d.Range($p.Range.Start + 9, $p.Range.Start + 9); $r.InsertParagraphAfter() }
    Step "$kind merge" { $p = P $d 'פסקה עשר'; $r = $d.Range($p.Range.End - 1, $p.Range.End); $r.Delete() | Out-Null }
    $d.Save()
    $d.Close(0)
  }
} finally {
  if ($mine) { $w.Quit([ref]0) }
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($w)
}
[IO.File]::WriteAllLines((Join-Path $Dir 'word-log.txt'), $log, (New-Object Text.UTF8Encoding($false)))
