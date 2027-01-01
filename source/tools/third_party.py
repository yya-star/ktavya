"""Write THIRD-PARTY.txt, the license list of the installers, from the full license texts in the source tree.

    python tools/third_party.py [out] [--vendor <folder>]

Stops when a bundled library or font has no license text. windows-wails/build.py runs it on every build,
and compares the licenses of the launcher with the Go modules that are really linked into it.
"""
import argparse
import re
import sys
from pathlib import Path

SOURCE = Path(__file__).resolve().parent.parent
LAUNCHER = SOURCE / 'windows-wails'
OUT = LAUNCHER / 'THIRD-PARTY.txt'
LICENSE = re.compile(r'licen[cs]e|ofl|gpl', re.I)
LINE = '=' * 78
FONT_SOURCE = """The source of the font Taamey Frank CLM (FontForge .sfd files), with its license, is in the repository of the program:
https://github.com/yya-star/ktavya, folder source/vendor/fonts-src/taamey-frank-clm
The fonts of the Culmus project: https://culmus.sourceforge.io/taamim/
"""
# What the Windows launcher is made of, and where each part comes from.
PARTS = {
    'go-LICENSE.txt': 'Go: runtime and standard library (https://go.dev)',
    'golang.org-x-sys-LICENSE.txt': 'golang.org/x/sys (https://golang.org/x/sys)',
    'go-ole-LICENSE.txt': 'github.com/go-ole/go-ole; parts of it are also in the WebView2 bindings of Wails',
    'webview2-loader-LICENSE.txt': 'WebView2 loader, part of Wails (internal/webview2/webviewloader)',
    'file-dialog-LICENSE.txt': 'go-common-file-dialog, part of Wails',
    'ringqueue-LICENSE.txt': 'ringqueue, part of Wails (https://github.com/erikdubbelboer/ringqueue)',
    'nanoid-LICENSE.txt': 'nanoid, part of the script of Wails (https://github.com/ai/nanoid)',
    'is-callable-LICENSE.txt': 'is-callable, part of the script of Wails (https://github.com/inspect-js/is-callable)',
    'htmx-LICENSE.txt': 'Load detection from htmx, part of the script of Wails (https://github.com/bigskysoftware/htmx)',
}
CREDITS = """Copyright notices in the Windows code of Wails (pkg/w32, pkg/application):

Copyright (C) 2010-2012 The W32 Authors. All Rights Reserved.
Copyright (C) 2019 Tad Vizbaras. All Rights Reserved.
Copyright (C) 2019 The Winc Authors. All Rights Reserved.
Based on code originally from https://github.com/atotto/clipboard. Copyright (c) 2013 Ato Araki. All rights reserved.
Heavily inspired by the Chromium project (Copyright 2015 The Chromium Authors)
Chromium License: https://chromium.googlesource.com/chromium/src/+/HEAD/LICENSE

The Microsoft Edge WebView2 Runtime itself is not included. It is a part of Windows, or is installed from Microsoft.
"""


def text(path):
    return path.read_text(encoding='utf-8-sig').strip() + '\n'


def licenses(folder):
    return sorted((p for p in folder.rglob('*') if p.is_file() and LICENSE.search(p.name)), key=lambda p: p.relative_to(folder).as_posix())


def missing(vendor):
    """What is bundled without a notice or without the text of its license."""
    notices, names = text(vendor / 'NOTICES.md'), [p.name.lower() for p in licenses(vendor)]
    for family in sorted(set(re.findall(r'font-family:\s*"([^"]+)"', text(vendor / 'fonts.css')))):
        if family not in notices:
            yield f'NOTICES.md: the font {family}'
    for file in sorted([*vendor.glob('*.js'), *vendor.glob('*.mjs')]):
        library = file.name.split('.')[0].lower()
        if not any(name.startswith(library) for name in names):
            yield f'the license of {file.name}'
    for name in sorted(set(re.findall(r'[\w.-]+\.txt', notices))):
        if name.lower() not in names:
            yield name


def compose(vendor=SOURCE / 'vendor'):
    lost = list(missing(vendor))
    if lost:
        raise ValueError('Missing in vendor: ' + ', '.join(lost))
    parts = [(None, text(vendor / 'NOTICES.md')), ('Source of the font Taamey Frank CLM', FONT_SOURCE)]
    parts += [('vendor/' + p.relative_to(vendor).as_posix(), text(p)) for p in licenses(vendor)]
    parts.append(('Wails v3 (https://github.com/wailsapp/wails)', text(LAUNCHER / 'LICENSE-Wails.txt')))
    folder = LAUNCHER / 'licenses'
    if {p.name for p in folder.iterdir()} != set(PARTS):
        raise ValueError('windows-wails/licenses and the list in third_party.py differ')
    parts += [(title, text(folder / name)) for name, title in PARTS.items()]
    parts.append(('Other notices in Wails', CREDITS))
    parts.append(('The page engine of "עמודי Word" (source/word-pages)', text(SOURCE / 'word-pages' / 'licenses.txt')))
    return '\n'.join(body if title is None else f'{LINE}\n{title}\n{LINE}\n\n{body}' for title, body in parts)


def write(out=OUT, vendor=SOURCE / 'vendor'):
    result = compose(vendor)
    out.write_text(result, encoding='utf-8', newline='\n')
    return result


def unlisted(result, folders, root):
    """License files next to the linked Go packages, or above them up to root, whose text is not in the result."""
    squeeze = lambda s: ' '.join(s.split())
    whole, found = squeeze(result), set()
    for folder in (Path(f).resolve() for f in folders):
        while folder != root and root in folder.parents:
            found.update(p for p in folder.iterdir() if p.is_file() and re.match(r'(licen[cs]e|copying|notice)', p.name, re.I))
            folder = folder.parent
    if not found:
        raise ValueError(f'No license files under {root}')
    return sorted(p.relative_to(root).as_posix() for p in found if squeeze(text(p)) not in whole)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('out', type=Path, nargs='?', default=OUT)
    args.add_argument('--vendor', type=Path, default=SOURCE / 'vendor')
    args = args.parse_args()
    try:
        write(args.out, args.vendor)
    except (OSError, ValueError) as error:
        sys.exit(str(error))
