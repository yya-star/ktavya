"""Build the engine lab into <out>: Roshem's layout engine as a page of its own, without the editor.

    python build.py <out> [page folder]

The page folder holds one HTML file and its scripts. Without it, the page of the lab is built.

The engine is taken from ../src as is. Only the modules it needs are copied.
"""
import json
import posixpath
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent
OUT = Path(sys.argv[1])
PAGE = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE
START = ('layout/choose.js', 'io/storage.js', 'doc/schema.js')
IMPORT = re.compile(r"""(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\2""")
modules, outside = set(), {}


def names(text):
    for found in re.finditer(r"import\s*\{([^}]+)\}\s*from\s*'([^.'][^']*)'", text):
        wanted = {part.strip().split(' as ')[0] for part in found[1].split(',') if part.strip()}
        outside.setdefault(found[2], set()).update(wanted)


def take(name):
    if name in modules:
        return
    modules.add(name)
    source, target = SOURCE / 'src' / name, OUT / 'src' / name
    target.parent.mkdir(parents=True, exist_ok=True)
    text = source.read_text(encoding='utf-8')
    if name.endswith('.json'):
        # The browser loads a dictionary only as a module.
        Path(f'{target}.js').write_text('export default ' + text, encoding='utf-8', newline='')
        return
    names(text)

    def follow(found):
        path = found[3]
        if path.startswith('.'):
            take(posixpath.normpath(posixpath.join(posixpath.dirname(name), path)))
            if path.endswith('.json'):
                path += '.js'
        elif path not in outside:
            outside[path] = set()
        return f"{found[1]}'{path}'"

    target.write_text(IMPORT.sub(follow, text), encoding='utf-8', newline='')


shutil.rmtree(OUT / 'src', ignore_errors=True)
for start in START:
    take(start)
(OUT / 'lib').mkdir(parents=True, exist_ok=True)
shutil.copy2(SOURCE / 'vendor/runtime.js', OUT / 'lib')
shutil.copy2(SOURCE / 'vendor/fonts.css', OUT)
paths = {}
for package, wanted in sorted(outside.items()):
    file = 'lib/' + package.replace('/', '-') + '.js'
    # Packages of the interface are imported on the way and are never called during layout.
    known = package.startswith('prosemirror') or package == 'fflate'
    body = f"export const {{ {', '.join(sorted(wanted))} }} = window.KYDependencies" if known else '\n'.join(f'export const {n} = null' for n in sorted(wanted)) + '\nexport default null'
    (OUT / file).write_text(body + '\n', encoding='utf-8')
    paths[package] = './' + file
styles = [f for f in sorted((SOURCE / 'src/styles').glob('*.css')) if not f.name.startswith('11-office')]
(OUT / 'book.css').write_text('\n'.join(f.read_text(encoding='utf-8') for f in styles), encoding='utf-8')
for script in PAGE.glob('*.js'):
    if script.name != 'run.js':
        shutil.copy2(script, OUT)
page = next(PAGE.glob('*.html')).read_text(encoding='utf-8')
(OUT / 'index.html').write_text(page.replace('{{PATHS}}', json.dumps({'imports': paths})), encoding='utf-8')
print(len(modules), 'modules', sum(f.stat().st_size for f in OUT.rglob('*') if f.is_file() and f.suffix != '.json') // 1024, 'KB')
