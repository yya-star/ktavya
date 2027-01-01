"""Copy the shared folders of this repository into another program, and check that the copy was not changed.

    python tools/take-shared.py take <commit or tag> [--code <folder>] [--tests <folder>]
    python tools/take-shared.py take <commit or tag> --engine <folder> [--entry <file under source/src> ...]
    python take-shared.py check <folder> [<folder> ...]

take runs inside a clone of this repository. --code receives source/src/shared, --tests receives tests/shared.
Only a commit that is already merged into next is taken, and it is written in LOCK.json next to the files.
--engine receives the layout engine: what the entries import, the page styles, and the packages in source/vendor.
The entries are written in LOCK.json, so the next take needs only the commit.
check needs only the copied folder: the other programs keep a copy of this script and run check on every build.
"""
import argparse
import hashlib
import json
import posixpath
import re
import subprocess
import sys
from pathlib import Path

REPO = 'https://github.com/yya-star/ktavya'
LOCK = 'LOCK.json'
CODE, TESTS = 'source/src/shared', 'tests/shared'
NOTICE = '// © רושם'
SOURCE, STYLES = 'source/src', 'src/styles/'
# What the engine needs besides its code: the packages it imports, and their licences
VENDOR = ('vendor/runtime.js', 'vendor/runtime-LICENSE.txt', 'vendor/NOTICES.md')
IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s*)(['"])([^'"\n]+)\1""", re.M)


def git(clone, *args):
    done = subprocess.run(['git', '-C', str(clone), *args], capture_output=True)
    if done.returncode:
        raise ValueError(f'git {args[0]}: ' + done.stderr.decode('utf-8', 'replace').strip())
    return done.stdout


def digest(data):
    # Git on Windows may check text out with CRLF. That is not a change; a binary file is compared as it is
    return hashlib.sha256(data if b'\0' in data else data.replace(b'\r\n', b'\n')).hexdigest()


def targets_of(name, data):
    """(as written, path) of every import of a file in the same program"""
    for match in IMPORT.finditer(data.decode('utf-8-sig')):
        if match[2].startswith('.'):
            yield match[2], posixpath.normpath(posixpath.join(posixpath.dirname(name), match[2]))


def engine_problems(files):
    """The engine is a part of the program, so its files follow other rules. Only a missing import is a mistake."""
    for name, data in sorted(files.items()):
        if name.endswith(('.js', '.mjs')) and not name.startswith('vendor/'):
            yield from (f'{name}: imports {text}, which does not exist' for text, path in targets_of(name, data) if path not in files)


def code_problems(files):
    """Shared code stands alone: it imports only files of its own folder, and every one of them exists."""
    for name, data in sorted(files.items()):
        if not name.endswith(('.js', '.mjs')):
            continue
        source = data.decode('utf-8-sig')
        if source.split('\n', 1)[0].strip() != NOTICE:
            yield f'{name}: the first line must be "{NOTICE}"'
        for match in IMPORT.finditer(source):
            target = match[2]
            path = posixpath.normpath(posixpath.join(posixpath.dirname(name), target))
            if not target.startswith('.') or path.startswith('..'):
                yield f'{name}: imports {target}, which is outside the shared folder'
            elif path not in files:
                yield f'{name}: imports {target}, which does not exist'


def read(folder):
    return {p.relative_to(folder).as_posix(): p.read_bytes() for p in folder.rglob('*') if p.is_file() and '__pycache__' not in p.parts}


def problems(folder):
    files = read(folder)
    if LOCK not in files:
        return [f'{LOCK} is missing']
    lock = json.loads(files.pop(LOCK))
    locked = lock['files']
    found = [f'{name}: missing' for name in sorted(locked.keys() - files.keys())]
    found += [f'{name}: not in {LOCK}' for name in sorted(files.keys() - locked.keys())]
    found += [f'{name}: changed' for name in sorted(files.keys() & locked.keys()) if digest(files[name]) != locked[name]]
    return found + list((engine_problems if 'entries' in lock else code_problems)(files))


def committed(clone, commit, folder):
    files = {}
    for entry in git(clone, 'ls-tree', '-r', '-z', '--full-tree', commit, folder + '/').decode('utf-8').split('\0')[:-1]:
        (mode, _, blob), path = entry.split('\t')[0].split(), entry.split('\t', 1)[1]
        if not mode.startswith('100'):
            raise ValueError(f'{path}: not a regular file')
        files[path[len(folder) + 1:]] = git(clone, 'cat-file', 'blob', blob)
    if not files:
        raise ValueError(f'{folder} does not exist in {commit}')
    return files


def engine(clone, commit, entries):
    """Only what the entries reach. The program itself is four times as large"""
    source = {'src/' + name: data for name, data in committed(clone, commit, SOURCE).items()}
    files, left = {}, ['src/' + e for e in entries]
    for name in left:
        if name in files:
            continue
        if name not in source:
            raise ValueError(f'{name} does not exist in {commit}')
        files[name] = source[name]
        left += [path for _, path in targets_of(name, source[name])]
    files |= {name: data for name, data in source.items() if name.startswith(STYLES) and name.endswith('.css')}
    return files | {name: git(clone, 'show', f'{commit}:source/{name}') for name in VENDOR}


def take(clone, name, targets, branch, entries=()):
    commit = git(clone, 'rev-parse', '--verify', '--end-of-options', name + '^{commit}').decode().strip()
    merged = subprocess.run(['git', '-C', str(clone), 'merge-base', '--is-ancestor', commit, branch], capture_output=True)
    if merged.returncode:
        raise ValueError(f'{name} is not merged into {branch} (git fetch origin next, and try again)')
    # Everything is checked before the first file is written, so a refusal leaves both copies as they were
    ready = []
    for folder, target in targets:
        old = read(target) if target.is_dir() else {}
        more = {}
        if folder == SOURCE:
            kept = json.loads(old[LOCK]).get('entries', []) if LOCK in old else []
            more = {'version': json.loads(git(clone, 'show', f'{commit}:source/package.json'))['version'], 'entries': sorted({*kept, *entries})}
            if not more['entries']:
                raise ValueError('--entry is required the first time')
        files = engine(clone, commit, more['entries']) if more else committed(clone, commit, folder)
        found = [] if more else list(code_problems(files))
        if found:
            raise ValueError('\n'.join(found))
        if old and LOCK not in old:
            raise ValueError(f'{target} is not empty, and has no {LOCK}')
        # A correction that was made in the copy belongs in the source, and is never overwritten silently
        changed = [x for x in problems(target) if x.endswith((': changed', f': not in {LOCK}'))] if old else []
        if changed:
            raise ValueError(f'{target} was changed by hand:\n' + '\n'.join(changed))
        ready.append((folder, target, files, old, more))
    for folder, target, files, old, more in ready:
        for gone in old.keys() - files.keys() - {LOCK}:
            (target / gone).unlink()
        for path, data in files.items():
            (target / path).parent.mkdir(parents=True, exist_ok=True)
            (target / path).write_bytes(data)
        lock = {'from': REPO, 'folder': folder, 'commit': commit, **more, 'files': {k: digest(v) for k, v in sorted(files.items())}}
        (target / LOCK).write_text(json.dumps(lock, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
        print(f'{target}: {len(files)} files from {commit}')


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='command', required=True)
    one = commands.add_parser('take')
    one.add_argument('commit')
    one.add_argument('--code', type=Path, help=f'where {CODE} goes')
    one.add_argument('--tests', type=Path, help=f'where {TESTS} goes')
    one.add_argument('--engine', type=Path, help='where the layout engine goes')
    one.add_argument('--entry', action='append', default=[], help='a file that the other program imports from the engine')
    one.add_argument('--clone', type=Path, default=Path(__file__).resolve().parent, help='a clone of this repository')
    one.add_argument('--branch', default='origin/next')
    two = commands.add_parser('check')
    two.add_argument('folders', type=Path, nargs='+')
    args = parser.parse_args()
    if args.command == 'take':
        targets = [(f, t) for f, t in ((CODE, args.code), (TESTS, args.tests), (SOURCE, args.engine)) if t]
        if not targets:
            parser.error('--code, --tests or --engine is required')
        try:
            take(args.clone, args.commit, targets, args.branch, args.entry)
        except ValueError as error:
            sys.exit(str(error))
        return
    found = [f'{folder}: {x}' for folder in args.folders for x in problems(folder)]
    if found:
        sys.exit('\n'.join(found))


if __name__ == '__main__':
    main()
