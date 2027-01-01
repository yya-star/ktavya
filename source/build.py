"""Build a single offline HTML from the editable ES modules with stock Python."""
from pathlib import Path
import base64
import json
import posixpath
import re
import sys
ROOT = Path(__file__).resolve().parent
out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'KtavYad.html'
def module_url(source):
    return 'data:text/javascript;base64,' + base64.b64encode(source.encode()).decode()
modules = {}
needs = {}
wanted = []
taken = []
def imports(path, matches):
    name = matches.group(2)
    if name.startswith('.'):
        name = 'ky/' + posixpath.normpath(posixpath.join(path.parent.as_posix(),name))
    wanted.append((name,path.as_posix()))
    return matches.group(1) + "'" + name + "'"
for path in sorted((ROOT / 'src').rglob('*.js')):
    rel = path.relative_to(ROOT)
    source = re.sub(r"""(\bfrom\s+|\bimport\s*\(\s*)['"]([.\w/-]+)['"]""", lambda m: imports(rel,m),path.read_text(encoding='utf-8'))
    modules['ky/' + rel.as_posix()] = module_url(source)
    needs['ky/' + rel.as_posix()] = re.findall(r"^(?:import|export|\})[^'\n]*\bfrom\s+'(ky/[^']+)'",source,re.M)
    for names, name in re.findall(r"import\s*\{([^}]+)\}\s*from\s*'(prosemirror-[\w-]+|fflate)'",source):
        keys = {x.strip().split(' as ')[0] for x in names.split(',')}
        modules.setdefault(name,set()).update(keys)
        taken += [(rel.as_posix(),name,key) for key in keys if key]
# מילונים ונתונים (JSON) – מודול שמייצא את התוכן, כדי שהקובץ יישאר JSON רגיל שאפשר לערוך בנפרד
for path in sorted((ROOT / 'src').rglob('*.json')):
    rel = path.relative_to(ROOT)
    modules['ky/' + rel.as_posix()] = module_url('export default ' + json.dumps(json.loads(path.read_text(encoding='utf-8')), ensure_ascii=False))
for key, val in list(modules.items()):
    if isinstance(val,set):
        modules[key] = module_url('export const {' + ','.join(sorted(val)) + '} = window.KYDependencies')
# Moveable (MIT) כמודול שנטען רק בפתיחת עלון
mv = (ROOT / 'vendor/moveable.min.js').read_text(encoding='utf-8')
modules['moveable'] = module_url('var module={exports:{}},exports=module.exports;\n' + mv + '\nexport default module.exports;')
# Floating UI, SortableJS ו־Fuse.js (רישיונות MIT / Apache-2.0)
core = (ROOT / 'vendor/floating-ui.core.umd.min.js').read_text(encoding='utf-8')
dom = (ROOT / 'vendor/floating-ui.dom.umd.min.js').read_text(encoding='utf-8')
modules['floating-ui'] = module_url('const __c={};(function(exports,module){' + core + '\n})(__c,{exports:__c});const __d={};(function(exports,module,require){' + dom + '\n})(__d,{exports:__d},()=>__c);\nexport const {computePosition,autoUpdate,flip,shift,offset,size,limitShift,hide}=__d;')
srt = (ROOT / 'vendor/Sortable.min.js').read_text(encoding='utf-8')
modules['sortablejs'] = module_url('var module={exports:{}},exports=module.exports;\n' + srt + '\nexport default module.exports;')
modules['fuse'] = module_url((ROOT / 'vendor/fuse.basic.min.mjs').read_text(encoding='utf-8'))
# ייבוא של קובץ שאינו קיים נכשל בדפדפן רק כשהמודול נטען, ולפעמים רק בלחיצה. לכן הבנייה נעצרת עליו
lost = sorted({f'{path}: אין {name}' for name, path in wanted if name not in modules})
# גם שם שהספרייה החיצונית לא מייצאת. בספריות של runtime.js הוא ערך ריק, והתקלה מתגלה רק כשקוראים לו
offered = set(re.findall(r'(\w+):',(ROOT / 'vendor/runtime.js').read_text(encoding='utf-8').rsplit('window.KYDependencies={',1)[1]))
lost += sorted(f'{path}: אין {key} ב־{name}' for path, name, key in taken if key not in offered)
if lost:
    sys.stderr.reconfigure(encoding='utf-8')
    sys.exit('\n'.join(lost))
# כל המודולים שנטענים בפתיחה, ברשימה אחת אחרי main.js: הדפדפן מבקש את כולם יחד במקום לגלות אותם שכבה אחרי שכבה,
# והפתיחה קצרה יותר. סדר ההרצה נשאר לפי main.js, כי הוא הראשון
startup = ['ky/src/main.js']
for name in startup:
    startup += [n for n in dict.fromkeys(needs.get(name, ())) if n not in startup]
# העיצוב מפוצל ל־src/styles/NN-*.css; מחברים לפי סדר השמות (זהה בדיוק ל־styles.css הקודם)
# סמל התוכנה (גם בשורת המשימות של חלון Edge במצב יישום)
icons = ''.join('<link rel="icon" type="image/png" sizes="%sx%s" href="data:image/png;base64,%s">' % (n, n, base64.b64encode((ROOT / f'src/app-icon-{n}.png').read_bytes()).decode()) for n in (64, 192))
# מראה הממשק (11-office.css) והמראה הניסיוני (11-office-lab.css) – כל אחד בתג משלו, כדי שהמתג בהגדרות יחליף ביניהם
# ולא יערבב אותם (main.js applyTheme). שניהם אחרונים, כמו מקומו של 11 בסדר הקבצים
LOOKS = ('11-office.css', '11-office-lab.css')
css = (ROOT / 'vendor/fonts.css').read_text(encoding='utf-8') + '\n' + ''.join(p.read_text(encoding='utf-8') for p in sorted((ROOT / 'src/styles').glob('*.css')) if p.name not in LOOKS)
look = (ROOT / 'src/styles' / LOOKS[0]).read_text(encoding='utf-8')
look_lab = (ROOT / 'src/styles' / LOOKS[1]).read_text(encoding='utf-8')
runtime = (ROOT / 'vendor/runtime.js').read_text(encoding='utf-8').replace('</script','<\\/script')
out.write_bytes(('<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">'+icons+'<meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="connect-src &apos;self&apos;; img-src data: blob:; object-src &apos;none&apos;; frame-src &apos;self&apos; blob:"><title>רושם – כתיבה שעושה רושם</title><style>'+css+'</style><style id="ky-look">'+look+'</style><style id="ky-look-lab" media="not all">'+look_lab+'</style></head><body><noscript>יש להפעיל JavaScript לכתיבה.</noscript><script>'+runtime+'</script><script type="importmap">'+json.dumps({'imports':modules})+'</script><script type="module">'+';'.join(f'import "{n}"' for n in startup)+'</script></body></html>').encode('utf-8'))
