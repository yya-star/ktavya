"""2.5: בדיקת קובצי Word שכתביא ייצא: python-docx קורא אותם ו־LibreOffice ממיר לטקסט (קובץ שלא נפתח = כשל).
usage: python3 docxcheck.py <dir> <probe.json>  → JSON על stdout"""
import json, os, subprocess, sys, tempfile, zipfile
d, probe = sys.argv[1], json.load(open(sys.argv[2]))
out = {}
try:
    import docx  # python-docx
except ImportError:
    docx = None
tmp = tempfile.mkdtemp()
for f in sorted(x for x in os.listdir(d) if x.endswith('.docx')):
    p = os.path.join(d, f); r = {}
    try:
        z = zipfile.ZipFile(p); bad = z.testzip(); r['zip'] = 'ok' if bad is None else 'bad ' + bad
        import xml.dom.minidom
        for n in z.namelist():
            if n.endswith('.xml') or n.endswith('.rels'): xml.dom.minidom.parseString(z.read(n))
        r['xml'] = 'ok'
    except Exception as e: r['xml'] = 'ERR ' + str(e)[:120]
    if docx:
        try:
            D = docx.Document(p); r['paras'] = len(D.paragraphs) > 0; r['tables'] = len(D.tables)
        except Exception as e: r['python-docx'] = 'ERR ' + str(e)[:120]
    try:
        subprocess.run(['soffice', '--headless', '--convert-to', 'txt:Text (encoded):UTF8', '--outdir', tmp, p], capture_output=True, timeout=120)
        t = open(os.path.join(tmp, f[:-5] + '.txt'), encoding='utf-8', errors='replace').read()
        r['libreoffice'] = 'ok' if len(t) > 20 else 'empty'
        r['words'] = all(w in t for w in probe.get(f, []))
    except FileNotFoundError: r['libreoffice'] = 'not installed'
    except Exception as e: r['libreoffice'] = 'ERR ' + str(e)[:120]
    out[f] = r
print(json.dumps(out, ensure_ascii=False))
