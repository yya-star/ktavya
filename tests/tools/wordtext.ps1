# 3.38: Word אמיתי ככלי בדיקה (Windows בלבד, לא חלק מהתוכנה): פותח כל ‎.docx בתיקייה לקריאה בלבד ושומר את כל הטקסט שלו
# (גוף, הערות שוליים וסיום, כותרות עליונות ותחתונות) ל־<שם>.word.txt ב־UTF-8. קובץ ש־Word לא פתח → <שם>.word.txt.err עם ההודעה.
# usage: powershell -NoProfile -ExecutionPolicy Bypass -File wordtext.ps1 -Dir <תיקייה>
# אם Word כבר היה פתוח עם מסמכים של המשתמש – לא סוגרים אותו בסוף (רק את הקבצים שנפתחו כאן). לא נוסף לרשימת הקבצים האחרונים.
param([Parameter(Mandatory = $true)][string]$Dir)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object Text.UTF8Encoding($false)
$w = New-Object -ComObject Word.Application
$mine = ($w.Documents.Count -eq 0)
$w.DisplayAlerts = 0
try {
  foreach ($f in Get-ChildItem -LiteralPath $Dir -Filter *.docx) {
    $out = Join-Path $Dir ($f.BaseName + '.word.txt')
    $d = $null
    try {
      # Open(FileName, ConfirmConversions, ReadOnly, AddToRecentFiles)
      $d = $w.Documents.Open($f.FullName, $false, $true, $false)
      $t = New-Object Text.StringBuilder
      foreach ($s in $d.StoryRanges) { $r = $s; while ($r) { [void]$t.Append($r.Text); [void]$t.Append("`n"); $r = $r.NextStoryRange } }
      [IO.File]::WriteAllText($out, $t.ToString(), $utf8)
    } catch {
      [IO.File]::WriteAllText($out + '.err', $_.Exception.Message, $utf8)
    } finally {
      if ($d) { $d.Close(0) }
    }
  }
} finally {
  if ($mine) { $w.Quit([ref]0) }   # wdDoNotSaveChanges; ב־Word הפרמטר הוא ByRef
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($w)
}
