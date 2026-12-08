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
def imports(path, matches):
    name = matches.group(2)
    if name.startswith('.'):
        name = 'ky/' + posixpath.normpath(posixpath.join(path.parent.as_posix(),name))
    return matches.group(1) + "'" + name + "'"
for path in sorted((ROOT / 'src').rglob('*.js')):
    rel = path.relative_to(ROOT)
    source = re.sub(r"""(\bfrom\s+|\bimport\s*\(\s*)['"]([.\w/-]+)['"]""", lambda m: imports(rel,m),path.read_text(encoding='utf-8'))
    modules['ky/' + rel.as_posix()] = module_url(source)
    for names, name in re.findall(r"import\s*\{([^}]+)\}\s*from\s*'(prosemirror-[\w-]+|fflate)'",source):
        keys = {x.strip().split(' as ')[0] for x in names.split(',')}
        modules.setdefault(name,set()).update(keys)
for key, val in list(modules.items()):
    if isinstance(val,set):
        modules[key] = module_url('export const {' + ','.join(sorted(val)) + '} = window.KYDependencies')
# 3.0: Moveable (MIT) כמודול שנטען רק בפתיחת עלון
mv = (ROOT / 'vendor/moveable.min.js').read_text(encoding='utf-8')
modules['moveable'] = module_url('var module={exports:{}},exports=module.exports;\n' + mv + '\nexport default module.exports;')
# 3.0: Floating UI, SortableJS ו־Fuse.js (רישיונות MIT / Apache-2.0)
core = (ROOT / 'vendor/floating-ui.core.umd.min.js').read_text(encoding='utf-8')
dom = (ROOT / 'vendor/floating-ui.dom.umd.min.js').read_text(encoding='utf-8')
modules['floating-ui'] = module_url('const __c={};(function(exports,module){' + core + '\n})(__c,{exports:__c});const __d={};(function(exports,module,require){' + dom + '\n})(__d,{exports:__d},()=>__c);\nexport const {computePosition,autoUpdate,flip,shift,offset,size,limitShift,hide}=__d;')
srt = (ROOT / 'vendor/Sortable.min.js').read_text(encoding='utf-8')
modules['sortablejs'] = module_url('var module={exports:{}},exports=module.exports;\n' + srt + '\nexport default module.exports;')
modules['fuse'] = module_url((ROOT / 'vendor/fuse.basic.min.mjs').read_text(encoding='utf-8'))
css = '\n'.join((ROOT / x).read_text(encoding='utf-8') for x in ['vendor/fonts.css','src/styles.css'])
runtime = (ROOT / 'vendor/runtime.js').read_text(encoding='utf-8').replace('</script','<\\/script')
out.write_bytes(('<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="connect-src &apos;none&apos;; img-src data: blob:; object-src &apos;none&apos;; frame-src &apos;none&apos;"><title>כתביא – מעבד תמלילים תורני</title><style>'+css+'</style></head><body><noscript>יש להפעיל JavaScript לכתיבה.</noscript><script>'+runtime+'</script><script type="importmap">'+json.dumps({'imports':modules})+'</script><script type="module">import "ky/src/main.js"</script></body></html>').encode('utf-8'))
