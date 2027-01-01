"""Write licenses.txt: the licenses of everything in the page engine, from the sources it was built from.

    python licenses.py <WordCraft folder>     (build.sh runs it)
"""
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
LINE = '=' * 78
NAMES = re.compile(r'(licen[cs]e|copying|notice|copyright)', re.I)
HEAD = """The page engine of "עמודי Word" (word-pages.wasm.gz) is built from WordCraft, version 0.22.0,
commit {commit}
https://github.com/storytold/wordcraft
Copyright (c) 2026 ArtCraft Team and the WordCraft contributors. MIT or Apache-2.0.
Changes: source/word-pages/engine.patch. Part of the Hebrew support is from
https://github.com/tareq-halaby/wordcraft (feat/hebrew-rtl-port). MIT or Apache-2.0.

Below: the licenses of WordCraft, of the fonts built into the engine, and of the libraries linked into it.
"""


def cargo(root, *args):
    return subprocess.run(['cargo', *args], cwd=root, check=True, capture_output=True, text=True, encoding='utf-8').stdout


def linked(root):
    """The packages that are really linked into the engine for the browser."""
    tree = cargo(root, 'tree', '-p', 'word-pages', '--target', 'wasm32-unknown-unknown', '-e', 'normal', '--prefix', 'none', '-f', '{p}')
    names = {tuple(line.split()[:2]) for line in tree.splitlines() if line.strip()}
    meta = json.loads(cargo(root, 'metadata', '--format-version', '1'))
    return [p for p in meta['packages'] if (p['name'], 'v' + p['version']) in names]


def texts(folder):
    """License files of a package, or of the repository it is a folder of."""
    while folder != folder.parent:
        found = sorted(p for p in folder.iterdir() if p.is_file() and NAMES.search(p.name) and p.suffix not in ('.rs', '.py'))
        if found or any((folder / mark).exists() for mark in ('.git', '.cargo-ok')):
            return found
        folder = folder.parent
    return []


def main(root):
    section = lambda title, body: f'{LINE}\n{title}\n{LINE}\n\n{body.strip()}\n'
    parts = [HEAD.format(commit=text(HERE / 'commit.txt').strip())]
    for file in [root / 'LICENSE-MIT', root / 'LICENSE-APACHE', *sorted((root / 'assets/fonts').glob('OFL-*.txt'))]:
        parts.append(section('WordCraft: ' + file.relative_to(root).as_posix(), text(file)))
    seen, without = {}, []
    for p in sorted(linked(root), key=lambda p: (p['name'], p['version'])):
        if p['source'] is None and p['name'].startswith('word'):
            continue
        folder = Path(p['manifest_path']).parent
        name = f"{p['name']} {p['version']} ({p['license']}) {p['repository'] or ''}".strip()
        files = texts(folder)
        if not files:
            without.append(f"{name}. Authors: {', '.join(p['authors']) or 'not stated'}")
        for file in files:
            body = text(file)
            seen.setdefault(same(body), (body, []))[1].append(name)
    parts += [section('\n'.join(dict.fromkeys(names)), body) for body, names in seen.values()]
    if without:
        parts.append(section('Packages that come without a license file. Their license is as stated here; the texts are above.', '\n'.join(without)))
    (HERE / 'licenses.txt').write_text('\n'.join(parts), encoding='utf-8', newline='\n')
    print(len(seen), 'license texts;', len(without), 'packages without one')


def same(body):
    """The words that tell two texts apart. The Apache license says the same with and without its appendix."""
    words = re.sub(r'[^a-z0-9]+', ' ', body.lower()).strip()
    end = words.find('end of terms and conditions')
    return 'apache 2.0' if end > 0 and words.startswith('apache license version 2 0') and len(words) < 12000 else words


def text(path):
    return path.read_text(encoding='utf-8', errors='replace')


main(Path(sys.argv[1]).resolve())
