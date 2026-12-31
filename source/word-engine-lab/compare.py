"""Compare the two engines on prepared lab folders: python compare.py <folder>..."""
import json
import re
import sys
from pathlib import Path


def starts(pages, part):
    """Where lines and pages begin, as places in the text without spaces."""
    text, lines, sheets = '', [], []
    for page in pages:
        # The text of a column is read down, and the columns from right to left.
        sheets.append(len(text))
        for line in page[part]:
            if line['t']:
                lines.append(len(text))
                # The add-in writes a point after the number of a note.
                text += re.sub(r'(\d+)\.', r'\1', line['t']) if part == 'notes' else line['t']
    return text, lines, sheets


def off_level(pages, part):
    """Lines of the left column that have no line of the right column at the same height."""
    off = total = 0
    for page in pages:
        rows = [r for r in page[part] if not r.get('whole') and r.get('w', 0) < 500]
        if not rows:
            continue
        edges = sorted({round(r['x']) for r in rows})
        middle = (edges[0] + edges[-1]) / 2
        if edges[-1] - edges[0] < 150:
            continue
        right = [r.get('b', r['y']) for r in rows if r['x'] > middle]
        for r in rows:
            if r['x'] <= middle and right:
                y = r.get('b', r['y'])
                if y <= max(right) + 1:
                    total += 1
                    off += min(abs(y - q) for q in right) > 1.5
    return off, total


for folder in map(Path, sys.argv[1:]):
    old = json.loads((folder / 'input.json').read_text(encoding='utf-8'))
    new = json.loads((folder / 'report.json').read_text(encoding='utf-8'))
    print('==', folder.name, '| pages: roshem', len(new['pages']), 'add-in', len(old['pages']), '| engine', new['engine'])
    print('   ms first/typed: roshem', new['first'], new['typed'], '(all pages drawn', str(new['all']) + ') add-in', old['ms'], old['typed'], '| heap MB', new['heap'])
    print('   fonts missing in the page:', [f for f, ok in new['fonts'].items() if not ok] or 'none', '| of', len(new['fonts']), '| warnings', new['notes'])
    for part in ('body', 'notes'):
        a, la, pa = starts(old['pages'], part)
        b, lb, pb = starts(new['pages'], part)
        if not a and not b:
            continue
        same = len(set(la) & set(lb)) if a == b else None
        first = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
        print(f'   {part}: letters {len(a)}/{len(b)}', 'same text' if a == b else f'text differs at {first}',
              f'| lines {len(la)}/{len(lb)}', f'same starts {same}' if same is not None else '',
              '| off level: add-in %d/%d, roshem %d/%d' % (*off_level(old['pages'], part), *off_level(new['pages'], part)))
