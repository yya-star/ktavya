#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
חילוץ טקסט, ביאורים וקשרים מקובץ ״כתב יד״ (.ktav) – בלי התוכנה.
שימוש:
    python ktav_extract.py חיבור.ktav            # טקסט עם ציונים והערות בסוף, לפי מערכת
    python ktav_extract.py חיבור.ktav --json     # רשימת פסקאות והערות עם מזהים ועוגנים
דרישות: Python 3.8 ומעלה בלבד (ללא ספריות נוספות).
"""
import json
import sys

HEB = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']
TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']
HUND = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק']


def gematria(n):
    if n <= 0:
        return str(n)
    out = ''
    if n >= 1000:
        out += gematria(n // 1000) + '׳'
        n %= 1000
    out += HUND[n // 100]
    r = n % 100
    if r == 15:
        out += 'טו'
    elif r == 16:
        out += 'טז'
    else:
        out += TENS[r // 10] + HEB[r % 10]
    return out


def label(fmt, n):
    g = gematria(n)
    return {
        'heb': g, 'heb-g': g + '׳', 'paren-heb': '(' + g + ')', 'bracket-heb': '[' + g + ']',
        'num': str(n), 'paren-num': '(' + str(n) + ')', 'bracket-num': '[' + str(n) + ']',
        'star': '*' * (((n - 1) % 4) + 1), 'star1': '*', 'none': '',
    }.get(fmt, str(n))


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    with open(sys.argv[1], encoding='utf-8') as f:
        data = json.load(f)
    meta = data.get('meta', {})
    systems = {s['id']: s for s in meta.get('systems', [])}
    counters = {}
    notes = {}   # sys -> [(label, text, id)]
    paras = []

    def inline(node):
        out = ''
        for c in node.get('content', []):
            t = c.get('type')
            if t == 'text':
                out += c.get('text', '')
            elif t == 'hard_break':
                out += '\n'
            elif t == 'note':
                sid = c['attrs'].get('sys')
                s = systems.get(sid, {'name': sid, 'markFmt': 'num'})
                counters[sid] = counters.get(sid, 0) + 1
                lab = label(s.get('markFmt', 'num'), counters[sid]) or '°'
                out += lab
                text = inline(c)
                notes.setdefault(sid, []).append((lab, text, c['attrs'].get('id')))
        return out

    def block(node, depth=0):
        t = node.get('type')
        if t in ('paragraph', 'heading'):
            txt = inline(node)
            paras.append({'id': node.get('attrs', {}).get('id'), 'type': t,
                          'level': node.get('attrs', {}).get('level'), 'text': txt})
        else:
            for c in node.get('content', []):
                block(c, depth + 1)

    block(data['doc'])
    if '--json' in sys.argv:
        print(json.dumps({'orphans': data.get('orphans', []), 'paragraphs': paras, 'notes': {systems.get(k, {}).get('name', k): [
            {'label': l, 'text': t, 'id': i} for (l, t, i) in v] for k, v in notes.items()}}, ensure_ascii=False, indent=1))
        return 0
    print(meta.get('title', ''))
    print()
    for p in paras:
        if p['type'] == 'heading':
            print('#' * (p['level'] or 1), p['text'])
        else:
            print(p['text'])
        print()
    for sid, lst in notes.items():
        print('====', systems.get(sid, {}).get('name', sid), '====')
        for (l, t, _) in lst:
            print(l, t)
        print()
    def all_text(node):
        if node.get('type') == 'text':
            return node.get('text', '')
        return ''.join(all_text(child) for child in node.get('content', []))
    for item in data.get('orphans', []):
        print('ביאור מנותק', item.get('id', ''), all_text(item.get('json', {})))
    return 0


if __name__ == '__main__':
    sys.exit(main())
