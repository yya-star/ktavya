# מסמך Word קטן עם כותרות, לבדיקה v431wordheads: שני מקטעים, כותרת עליונה לכל אחד, שדה של מספר עמוד ומאפיין שרושם לא מציג,
# וכותרת תחתונה אחת. usage: python make_heads.py
import pathlib, zipfile

NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
      ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"')
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
TYPES = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'


def run(t, props=''):
    return f'<w:r><w:rPr>{props}<w:lang w:bidi="he-IL"/><w:rtl/></w:rPr><w:t xml:space="preserve">{t}</w:t></w:r>'


def para(*runs, props=''):
    return f'<w:p><w:pPr><w:bidi/>{props}</w:pPr>' + ''.join(runs) + '</w:p>'


def char(kind):
    return f'<w:r><w:fldChar w:fldCharType="{kind}"/></w:r>'


page = (char('begin') + '<w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>' + char('separate')
        + run('12') + char('end'))
size = ('<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"'
        ' w:header="708" w:footer="708" w:gutter="0"/>')


def sect(*refs):
    return '<w:sectPr>' + ''.join(
        f'<w:{part}Reference w:type="default" r:id="{rid}"/>' for part, rid in refs) + size + '<w:docGrid w:linePitch="360"/></w:sectPr>'


body = (para(run('תחילת הספר.')) + '@TABLE@'
        + '<w:p><w:pPr><w:bidi/>' + sect(('header', 'rId1'), ('footer', 'rId3')) + '</w:pPr></w:p>'
        + para(run('המקטע השני.')) + sect(('header', 'rId2')))
# שורה עם מאפייני טבלה משלה, וכותרת (סגנון) בתוך תא
table = ('<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="5000"/></w:tblGrid>'
         '<w:tr><w:tblPrEx><w:tblCellMar><w:top w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPrEx><w:trPr><w:cantSplit/></w:trPr>'
         '<w:tc><w:tcPr><w:tcW w:w="5000" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:pStyle w:val="Heading1"/><w:ind w:left="0"/>'
         '<w:rPr><w:b/></w:rPr></w:pPr><w:r><w:rPr><w:i w:val="0"/></w:rPr><w:t>Title</w:t></w:r></w:p></w:tc></w:tr></w:tbl>')
styles = ('<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
          '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>'
          '<w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:i/></w:rPr></w:style>')
parts = {
    '[Content_Types].xml': f'{HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    f'<Override PartName="/word/document.xml" ContentType="{TYPES}document.main+xml"/>'
    f'<Override PartName="/word/header1.xml" ContentType="{TYPES}header+xml"/>'
    f'<Override PartName="/word/header2.xml" ContentType="{TYPES}header+xml"/>'
    f'<Override PartName="/word/footer1.xml" ContentType="{TYPES}footer+xml"/>'
    f'<Override PartName="/word/styles.xml" ContentType="{TYPES}styles+xml"/></Types>',
    'word/styles.xml': f'{HEAD}<w:styles {NS}>{styles}</w:styles>',
    '_rels/.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/header" Target="header1.xml"/>'
    f'<Relationship Id="rId2" Type="{REL}/header" Target="header2.xml"/>'
    f'<Relationship Id="rId3" Type="{REL}/footer" Target="footer1.xml"/>'
    f'<Relationship Id="rId4" Type="{REL}/styles" Target="styles.xml"/></Relationships>',
    'word/document.xml': f'{HEAD}<w:document {NS}><w:body>{body.replace("@TABLE@", table)}</w:body></w:document>',
    'word/header1.xml': f'{HEAD}<w:hdr {NS}>' + para(run('ספר הדוגמה', '<w:b/><w:bCs/>'), '<w:r><w:tab/></w:r>', run('עמוד '), page)
    + para(run('שורה שנייה')) + '</w:hdr>',
    'word/header2.xml': f'{HEAD}<w:hdr {NS}>' + para(run('חלק שני')) + '</w:hdr>',
    'word/footer1.xml': f'{HEAD}<w:ftr {NS}><w:sdt><w:sdtPr><w:id w:val="7"/><w:docPartObj><w:docPartGallery w:val="Page Numbers (Bottom of Page)"/>'
    '<w:docPartUnique/></w:docPartObj></w:sdtPr><w:sdtContent>' + para(page, props='<w:jc w:val="center"/>')
    + '</w:sdtContent></w:sdt>' + para() + '</w:ftr>',
}
with zipfile.ZipFile(pathlib.Path(__file__).with_name('heads.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in parts.items():
        z.writestr(zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0)), data)
