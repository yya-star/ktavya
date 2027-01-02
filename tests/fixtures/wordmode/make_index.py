# מסמך Word קטן לבדיקת v446: ערכים מסומנים למפתח (XE) בגוף, בטבלה, בהערה ובטקסט שעובר עמוד, מפתח ישן במקטע של שני טורים כמו
# ש־Word כותב, כיתובים ממוספרים (SEQ) ורשימת איורים ישנה. המילים אקראיות. usage: python make_index.py
import pathlib, zipfile

NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
      ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"')
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
TYPES = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'


def run(t):
    return f'<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">{t}</w:t></w:r>'


def char(kind):
    return f'<w:r><w:fldChar w:fldCharType="{kind}"/></w:r>'


def code(*texts):
    return ''.join(f'<w:r><w:instrText xml:space="preserve">{t}</w:instrText></w:r>' for t in texts)


def para(*runs, props=''):
    return f'<w:p><w:pPr>{props}<w:bidi/></w:pPr>' + ''.join(runs) + '</w:p>'


def section(cols='', kind=''):
    return ('<w:sectPr>' + kind + '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"'
            f' w:header="708" w:footer="708" w:gutter="0"/><w:cols {cols}w:space="720"/></w:sectPr>')


def xe(text, more=''):
    # Word מחלק את הקוד של השדה בין כמה קטעים
    return char('begin') + code(' XE "', text, '"' + more + ' ') + char('end')


def caption(n, text):
    return (f'<w:p><w:pPr><w:pStyle w:val="Caption"/></w:pPr>{run("איור ")}' + char('begin') + code(' SEQ ', 'איור', ' \\* ARABIC ')
            + char('separate') + run(n) + char('end') + run(': ' + text) + '</w:p>')


NEXT = '<w:pageBreakBefore/>'
CONT = '<w:type w:val="continuous"/>'
words = 'ענן גשר חלון סולם נייר כפתור מגדל שעון '
index = (para(run('לפני המפתח'), char('begin'), code(' INDEX \\c "2" \\z "1037" '), char('separate'))
         + f'<w:p><w:pPr>{section()}</w:pPr></w:p>'
         + '<w:p><w:pPr><w:pStyle w:val="Index1"/></w:pPr>' + run('ערך ישן, 9') + '</w:p>'
         + '<w:p><w:pPr><w:pStyle w:val="Index1"/></w:pPr>' + run('ערך נוסף, 12') + '</w:p>'
         + f'<w:p><w:pPr>{section("w:num=" + chr(34) + "2" + chr(34) + " ", CONT)}</w:pPr></w:p>'
         + para(char('end'), run('אחרי המפתח')))
figures = ('<w:p><w:pPr><w:pStyle w:val="TableofFigures"/><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9016"/></w:tabs></w:pPr>'
           + char('begin') + code(' TOC \\h \\z \\c "איור" ') + char('separate') + run('איור ישן') + '</w:p>' + para(char('end'), run('אחרי הרשימה'), xe('ענן:לבן')))
cell = lambda *runs: '<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr>' + para(*runs) + '</w:tc>'
body = (para(run('שם הספר')) + figures
        + para(run('גשר ראשון'), xe('גשר'), run(' ועוד'), xe('ענן:לבן'), xe('חלון', ' \\b'), props=NEXT)
        + caption('1', 'גשר') + para(run(words * 200 + 'סוף הפסקה'), xe('סולם'))
        + para(run('עמוד חדש'), xe('גשר'), xe('שעון', ' \\t "ראה מגדל"'), run(' עם הערה'),
               '<w:r><w:footnoteReference w:id="1"/></w:r>', props=NEXT)
        + '<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="4500"/><w:gridCol w:w="4500"/></w:tblGrid><w:tr>'
        + cell(run('תא')) + cell(run('תא שני'), xe('ענן:כחול')) + '</w:tr></w:tbl>'
        + caption('2', 'מגדל') + index + para(run('סוף'), xe('כת\\&quot;י'), xe('אחר', ' \\f "x"')) + section(kind=CONT))


def style(sid, name, props=''):
    return f'<w:style w:type="paragraph" w:styleId="{sid}"><w:name w:val="{name}"/><w:basedOn w:val="Normal"/><w:pPr>{props}</w:pPr></w:style>'


styles = ('<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/></w:pPr></w:style>'
          + style('Index1', 'index 1', '<w:ind w:left="220" w:hanging="220"/>') + style('Index2', 'index 2', '<w:ind w:left="440" w:hanging="220"/>')
          + style('IndexHeading', 'index heading') + style('Caption', 'caption') + style('TableofFigures', 'table of figures'))
note = '<w:footnote w:id="1">' + para('<w:r><w:footnoteRef/></w:r>', run(' הערה'), xe('מגדל')) + '</w:footnote>'
rel = lambda n, kind: f'<Relationship Id="rId{n}" Type="{REL}/{kind}" Target="{kind}.xml"/>'
parts = {
    '[Content_Types].xml': f'{HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    + ''.join(f'<Override PartName="/word/{x.split(".")[0]}.xml" ContentType="{TYPES}{x}+xml"/>' for x in ('document.main', 'styles', 'footnotes'))
    + '</Types>',
    '_rels/.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + rel(1, 'styles') + rel(2, 'footnotes') + '</Relationships>',
    'word/styles.xml': f'{HEAD}<w:styles {NS}>{styles}</w:styles>',
    'word/footnotes.xml': f'{HEAD}<w:footnotes {NS}>{note}</w:footnotes>',
    'word/document.xml': f'{HEAD}<w:document {NS}><w:body>{body}</w:body></w:document>',
}
with zipfile.ZipFile(pathlib.Path(__file__).with_name('index.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in parts.items():
        z.writestr(zipfile.ZipInfo(name, (2027, 1, 2, 0, 0, 0)), data)
