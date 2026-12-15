# HANDOFF חדש מהקודם: מעדכן מספרי גרסה ושמות קבצים ומוסיף שורת סיכום לגרסה.
# שימוש: python handoff.py <old> <new> <next> <tests> <summary-line-file>
# הקבצים ב־versions\<גרסה>\ שליד תיקיית code.
import os
import re
import sys

old, new, nxt, tests, line_file = sys.argv[1:6]
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..', 'versions'))
s = open(os.path.join(root, old, f'Ktavya-HANDOFF-{old}.md'), encoding='utf-8').read()


def rep(a, b, must=True):
    global s
    if a not in s:
        if must:
            print('MISSING:', a[:70])
        return
    s = s.replace(a, b)


rep(f'מעודכן לגרסה {old}', f'מעודכן לגרסה {new}')
rep(f'Ktavya-STATUS-{old}.md', f'Ktavya-STATUS-{new}.md')
rep(f'Ktavya-source-{old}.zip', f'Ktavya-source-{new}.zip')
rep(f'versions/{old}/', f'versions/{new}/')
rep(f'Ktavya-{old}-exe.zip', f'Ktavya-{new}-exe.zip')
rep(f'Ktavya-Setup-{old}.zip', f'Ktavya-Setup-{new}.zip')
rep(f'5. הגרסה הבאה: **{new}**.', f'5. הגרסה הבאה: **{nxt}**.')
rep(f'הפרקים של 3.20–{old})', f'הפרקים של 3.20–{new})')
# מספר הבדיקות בכל מקום שהוא מופיע
s = re.sub(r'ב־\d+\.\d+ \(Windows\): \*\*\d+ עוברות\*\*', f'ב־{new} (Windows): **{tests} עוברות**', s)
s = re.sub(r'\(\d+ ב־\d+\.\d+\) לפני הפצה', f'({tests} ב־{new}) לפני הפצה', s)
# טעויות שהשתרשו בגרסאות קודמות של המסמך (אחרי התיקון – לא נמצאות, ולא קורה כלום)
rep('%LOCALAPPDATA%Ktavyadataprint', '%LOCALAPPDATA%\\Ktavya\\data\\print', must=False)
rep(
    '6. **קבצים גדולים מ־25KB:** אין (מ־3.32). כשקובץ מתקרב ל־25KB',
    '6. **קבצים גדולים מ־40KB:** אין (הגבלה של 40KB מ־3.44). כשקובץ מתקרב ל־40KB',
    must=False,
)
line = open(line_file, encoding='utf-8').read().strip()
marker = f'- הפירוט המלא של כל גרסה: בראש `Ktavya-STATUS-{new}.md`'
rep(marker, line + '\n' + marker)
# נתיבי Windows בטקסט (כמו %LOCALAPPDATA%\Ktavya\data) – לבדוק שהקווים הנטויים לא נבלעו
assert '%LOCALAPPDATA%Ktavya' not in s, 'Windows path lost its backslashes'
assert '\t' not in s and not any(ord(c) < 32 and c not in '\n\r' for c in s)
open(os.path.join(root, new, f'Ktavya-HANDOFF-{new}.md'), 'w', encoding='utf-8', newline='').write(s)
print('handoff', new, 'written')
