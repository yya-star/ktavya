# מה שרד: לכל פסקה בגוף – הטקסט, הסימניות שבה (ואם היא בתחילת הפסקה), מזהי Word ‏(w14:paraId/textId); והאם החלק הנסתר item2 נשמר
import sys, zipfile, re, os
here = os.path.dirname(os.path.abspath(__file__))

def paras(path):
    z = zipfile.ZipFile(path)
    d = z.read('word/document.xml').decode('utf-8')
    body = d[d.index('<w:body>'):]
    out = []
    for m in re.finditer(r'<w:p[ >].*?</w:p>', body, flags=re.S):
        p = m.group(0)
        txt = ''.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>', p))
        pid = re.search(r'w14:paraId="([0-9A-F]+)"', p)
        tid = re.search(r'w14:textId="([0-9A-F]+)"', p)
        bms = []
        for b in re.finditer(r'<w:bookmarkStart [^>]*w:name="(_kt[^"]+)"', p):
            before = p[:b.start()]
            atStart = not re.search(r'<w:t[^>]*>[^<]+</w:t>', before)
            bms.append(b.group(1) + ('' if atStart else '(באמצע)'))
        out.append((txt, bms, pid.group(1) if pid else '-', tid.group(1) if tid else '-'))
    custom = {}
    for n in z.namelist():
        if re.match(r'customXml/item\d+\.xml$', n):
            s = z.read(n).decode('utf-8', 'replace')
            custom[n] = ('hints' if 'urn:ktavya:hints' in s else 'meta' if 'urn:ktavya:meta' in s else '?') + (' intact' if ('_ktp1' in s or '_kts1' in s or 'urn:ktavya:meta' in s) else '')
    return out, custom

res = []
for kind in ('point', 'span'):
    s1, c1 = paras(os.path.join(here, f'{kind}-s1.docx'))
    s2, c2 = paras(os.path.join(here, f'{kind}-s2.docx'))
    ids1 = {t: (pid, tid) for t, _, pid, tid in s1}
    res.append(f'===== {kind}  customXml s1: {c1}  s2: {c2}')
    for t, bms, pid, tid in s2:
        same = ''
        if t in ids1:
            same = 'paraId זהה' if ids1[t][0] == pid else 'paraId שונה'
            same += ', textId זהה' if ids1[t][1] == tid else ', textId שונה'
        res.append(f'{t[:40]:<42} | {",".join(bms) or "—":<22} | {same}')
open(os.path.join(here, 'result.txt'), 'w', encoding='utf-8').write('\n'.join(res))
