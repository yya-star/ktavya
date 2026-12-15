# מספר הגרסה בכל המקומות, רשומה ב־WHATS_NEW ופרק חדש ב־STATUS.md.
# שימוש: python bump.py <old> <new> <whatsnew.txt> <status-chapter.md>
# whatsnew.txt – שורה לכל פריט; status-chapter.md – הפרק "מה חדש ב־X.Y" כולו.
import os
import re
import sys

old, new, wn, ch = sys.argv[1:5]
code = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
src = os.path.join(code, 'source')


def edit(p, a, b):
    s = open(p, encoding='utf-8', newline='').read()
    assert a in s, (p, a)
    s = s.replace(a, b, 1)
    open(p, 'w', encoding='utf-8', newline='').write(s)


def at(*parts):
    return os.path.join(src, *parts)


edit(at('src', 'ui', 'shell', 'titlebar.js'), f"APP_VERSION = '{old}'", f"APP_VERSION = '{new}'")
edit(at('src', 'io', 'storage.js'), f"GENERATOR = 'כתביא {old}'", f"GENERATOR = 'כתביא {new}'")
edit(at('windows-exe-go', 'main.go'), f'appVersion = "{old}"', f'appVersion = "{new}"')
edit(at('windows-wails', 'host.go'), f'appVersion = "{old}"', f'appVersion = "{new}"')
edit(at('package.json'), f'"version": "{old}.0"', f'"version": "{new}.0"')
edit(at('word-addin', 'build.sh'), 'V=${1:-' + old + '}', 'V=${1:-' + new + '}')

p = os.path.join(code, 'README.md')
s0 = open(p, encoding='utf-8', newline='').read()
s1 = re.sub(r'\*\*גרסה \d+\.\d+\.\*\*', '**גרסה ' + new + '.**', s0, count=1)
assert s1 != s0 or ('**גרסה ' + new + '.**') in s0, 'README version line'
open(p, 'w', encoding='utf-8', newline='').write(s1)

items = [l.strip() for l in open(wn, encoding='utf-8').read().split('\n') if l.strip()]
entry = '  ' + new + ': [\n' + ',\n'.join("    '" + i.replace("'", "\\'") + "'" for i in items) + '\n  ],\n'
edit(at('src', 'ui', 'shell', 'whatsnew-data.js'), 'export const WHATS_NEW = {\n', 'export const WHATS_NEW = {\n' + entry)

p = os.path.join(code, 'STATUS.md')
s = open(p, encoding='utf-8', newline='').read()
lines = s.split('\n')
lines[0] = re.sub(r'גרסה \d+\.\d+\)', f'גרסה {new})', lines[0])
s = '\n'.join(lines)
head_end = s.index('## שיטת הגרסאות')
s = s[:head_end].replace(old, new) + s[head_end:]
s = s.replace(f', {old} (וגם', f', {old}, {new} (וגם', 1)
chapter = open(ch, encoding='utf-8').read().rstrip('\n') + '\n\n'
i = s.index('## מה חדש ב־' + old)
s = s[:i] + chapter + s[i:]
# תו בקרה (למשל \r שנכנס מ־"\r" בטקסט) משחית את הקובץ – לעצור
assert not any(ord(c) < 32 and c not in '\n\r' for c in s)
open(p, 'w', encoding='utf-8', newline='').write(s)
print('bumped', old, '->', new)
