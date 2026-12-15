"""2.5: בדיקת קובצי Word שכתביא ייצא: python-docx קורא אותם ותוכנת אופיס חיצונית פותחת וממירה לטקסט (קובץ שלא נפתח = כשל).
3.38: התוכנה החיצונית לפי מה שמותקן (או KY_OFFICE=word|onlyoffice|libreoffice), והמפתח בתוצאה הוא שמה:
  word        – Word אמיתי (Windows, דרך tests/tools/wordtext.ps1)
  onlyoffice  – x2t של ONLYOFFICE (tests/tools/oo.js)
  libreoffice – soffice (ברירת המחדל ב־Linux, כמו עד 3.37)
usage: python3 docxcheck.py <dir> <probe.json>  → JSON על stdout"""
import json, os, shutil, subprocess, sys, tempfile, zipfile
if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8')
TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')
d, probe = sys.argv[1], json.load(open(sys.argv[2], encoding='utf-8'))


def has_word():
    if os.name != 'nt': return False
    try:
        import winreg
        winreg.CloseKey(winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, 'Word.Application'))
        return True
    except OSError: return False


def has_x2t():
    try: return subprocess.run(['node', '-e', 'process.exit(require(process.argv[1]).available()?0:1)', os.path.join(TOOLS, 'oo.js')], capture_output=True, timeout=30).returncode == 0
    except Exception: return False


ENGINE = os.environ.get('KY_OFFICE') or ('word' if has_word() else 'onlyoffice' if os.name == 'nt' and has_x2t() else 'libreoffice')
SOFFICE = shutil.which('soffice') or next((p for p in [os.path.join(os.environ.get(v, ''), 'LibreOffice', 'program', 'soffice.exe') for v in ('ProgramFiles', 'ProgramFiles(x86)')] if os.path.exists(p)), 'soffice')
tmp = tempfile.mkdtemp()
if ENGINE == 'word':  # פעם אחת לכל הקבצים – הפעלת Word איטית
    subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', os.path.join(TOOLS, 'wordtext.ps1'), '-Dir', d], capture_output=True, timeout=600)


def office_text(p, f):
    """הטקסט כפי שהתוכנה החיצונית קראה אותו; FileNotFoundError = התוכנה לא מותקנת"""
    base = f[:-5]
    if ENGINE == 'word':
        e = os.path.join(d, base + '.word.txt.err')
        if os.path.exists(e): raise RuntimeError(open(e, encoding='utf-8', errors='replace').read().strip())
        w = os.path.join(d, base + '.word.txt')
        if not os.path.exists(w): raise RuntimeError('Word did not run (wordtext.ps1)')
        return open(w, encoding='utf-8', errors='replace').read()
    out = os.path.join(tmp, base + '.txt')
    if ENGINE == 'onlyoffice':
        subprocess.run(['node', os.path.join(TOOLS, 'oo.js'), p, out], capture_output=True, timeout=180)
    else:
        subprocess.run([SOFFICE, '--headless', '--convert-to', 'txt:Text (encoded):UTF8', '--outdir', tmp, p], capture_output=True, timeout=120)
    return open(out, encoding='utf-8-sig', errors='replace').read()


out = {}
try:
    import docx  # python-docx
except ImportError:
    docx = None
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
        t = office_text(p, f)
        r[ENGINE] = 'ok' if len(t) > 20 else 'empty'
        r['words'] = all(w in t for w in probe.get(f, []))
    except FileNotFoundError: r[ENGINE] = 'not installed'
    except Exception as e: r[ENGINE] = 'ERR ' + str(e)[:120]
    out[f] = r
print(json.dumps(out, ensure_ascii=False))
