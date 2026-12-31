"""Independent checks of the synthetic files produced by the Vision controls tests."""
import json
from pathlib import Path
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from docx import Document

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'


def validate(file):
    with ZipFile(file) as z:
        assert z.testzip() is None
        for part in z.namelist():
            if part.endswith(('.xml', '.rels')):
                ET.fromstring(z.read(part))
        document = ET.fromstring(z.read('word/document.xml'))
        numbered = list(document.iter(W + 'numPr'))
        if numbered:
            definitions = ET.fromstring(z.read('word/numbering.xml'))
            abstract = {n.get(W + 'abstractNumId') for n in definitions.findall(W + 'abstractNum')}
            instances = {n.get(W + 'numId'): n.find(W + 'abstractNumId').get(W + 'val')
                         for n in definitions.findall(W + 'num')}
            for n in numbered:
                ref = n.find(W + 'numId')
                if ref is not None and ref.get(W + 'val') != '0':
                    assert instances[ref.get(W + 'val')] in abstract
    doc = Document(file)
    if file.parent.name == 'paragraph':
        assert [p.text for p in doc.paragraphs] == ['פתיחה בעברית', 'המשך הפסקה', 'ללא שינוי']
        for p in doc.paragraphs[:2]:
            assert p.paragraph_format.space_before.pt == (0 if file.stem in ('edited', 'reopened') else 4)
            assert p.paragraph_format.space_after.pt == 8
    if file.name == 'grid.docx':
        table = doc.tables[0]
        assert len(table.columns) == 4 and len(table.rows) == 2
        assert table.rows[0]._tr.find(W + 'trPr/' + W + 'tblHeader') is not None
    if file.parent.name == 'preserve':
        for key in ['bookmarkStart', 'fldSimple', 'footnoteReference']:
            assert list(document.iter(W + key))
    print('PASS', file.parent.name, file.name, len(doc.paragraphs), 'paragraphs', len(doc.tables), 'tables')


def main(folder):
    for key, expected in [('paragraph', 6), ('table', 4), ('preserve', 2)]:
        files = sorted((folder / key).glob('*.docx'))
        assert len(files) == expected, (key, files)
        for file in files:
            validate(file)
    for file in sorted((folder / 'paragraph').glob('*.ktav')):
        sample = json.loads(file.read_text(encoding='utf-8'))
        assert sample['format'] == 'ktav-yad' and sample['doc']['type'] == 'doc'
        print('PASS JSON', file.name)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
