"""Verify roundtrip.cjs output without using Ktavya's DOCX reader."""
from pathlib import Path
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from docx import Document

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
CAPTION = 'איור 18 & <פרטים>'


def cells(tree):
    result = []
    for cell in tree.iter(W + 'tc'):
        text = ''.join(t.text or '' for t in cell.iter(W + 't'))
        if text:
            props = cell.find(W + 'tcPr')
            result.append((text, ET.tostring(props) if props is not None else None))
    return result


def check(path, original):
    with ZipFile(path) as package:
        assert package.testzip() is None
        for part in package.namelist():
            if part.endswith(('.xml', '.rels')):
                ET.fromstring(package.read(part))
        tree = ET.fromstring(package.read('word/document.xml'))
        media = [n for n in package.namelist() if n.startswith('word/media/') and not n.endswith('/')]
    doc = Document(path)
    key = path.stem
    assert len(doc.sections) == (2 if key.startswith('sections') else 1), key
    if key.startswith(('page_setup','combined')):
        assert (round(doc.sections[0].page_width.mm), round(doc.sections[0].page_height.mm)) == (297, 210)
    assert len(doc.tables) == 1
    assert len(doc.tables[0].rows) == 1 + int(key.startswith('table_row'))
    assert len(doc.tables[0].columns) == 2 + int(key.startswith(('table_col','combined')))
    assert cells(tree) == original, key
    captions = [p.text for p in doc.paragraphs if CAPTION in p.text]
    if key.startswith(('image_', 'combined')):
        assert captions == [CAPTION + (' ב' if key == 'image_bottom-2' else '')]
        assert len(media) == 1
        if key.startswith('combined'):
            crop = tree.find('.//{*}srcRect')
            assert crop.get('l') == '10000' and crop.get('t') == '5000'
        assert len(tree.findall('.//{*}anchor')) == int(not key.startswith('image_para'))
    else:
        assert not captions
    print('PASS', path.name)


def main(folder):
    with ZipFile(Path(__file__).resolve().parents[1] / 'fixtures/wordmode/wordstyles.docx') as package:
        original = cells(ET.fromstring(package.read('word/document.xml')))
    files = sorted(folder.glob('*.docx'))
    assert len(files) == 21
    for path in files:
        check(path, original)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
