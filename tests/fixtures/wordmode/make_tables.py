# מסמך Word קטן לבדיקה v431wordtables ולבדיקה v432wordlooks: טבלה עם תאים ממוזגים לרוחב, לגובה ולשניהם, עם רקע, גבול ותא המשך מעוצב; טבלה רגילה
# באחוזים, עם סגנון של הקובץ; טבלה שאחד מתאי ההמשך שלה אינו ריק; וטבלה שאחת משורותיה מתחילה בהיסט. usage: python make_tables.py
import pathlib, zipfile

NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
TYPES = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
LINES = '<w:tblBorders>' + ''.join(
    f'<w:{side} w:val="single" w:sz="4" w:space="0" w:color="auto"/>'
    for side in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV')) + '</w:tblBorders>'


def para(t=''):
    text = f'<w:r><w:rPr><w:rtl/></w:rPr><w:t>{t}</w:t></w:r>' if t else ''
    return f'<w:p><w:pPr><w:bidi/></w:pPr>{text}</w:p>'


def cell(t, width, props='', kind='dxa'):
    return f'<w:tc><w:tcPr><w:tcW w:w="{width}" w:type="{kind}"/>{props}</w:tcPr>{para(t)}</w:tc>'


def table(width, grid, *rows):
    return ('<w:tbl><w:tblPr><w:bidiVisual/>' + f'<w:tblW {width}/>' + LINES + '<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'
            + ''.join(f'<w:gridCol w:w="{w}"/>' for w in grid) + '</w:tblGrid>'
            + ''.join('<w:tr>' + ''.join(row) + '</w:tr>' for row in rows) + '</w:tbl>')


START, NEXT = '<w:vMerge w:val="restart"/>', '<w:vMerge/>'
fill = lambda color: f'<w:shd w:val="clear" w:color="auto" w:fill="{color}"/>'
wide = lambda n: f'<w:gridSpan w:val="{n}"/>'

merged = table(
    'w:w="7500" w:type="dxa"', (1500, 3000, 1200, 1800),
    (cell('כותרת רחבה', 4500, wide(2) + fill('FFE0A0')), cell('ג', 1200), cell('ד', 1800)),
    (cell('גבוה', 1500, START + fill('D0E8FF') + '<w:vAlign w:val="center"/>'), cell('ב2', 3000), cell('ריבוע', 3000, wide(2) + START)),
    (cell('', 1500, NEXT + fill('D0E8FF')), cell('ב3', 3000, '<w:noWrap/>'), cell('', 3000, wide(2) + NEXT)),
    (cell('', 1500, NEXT + fill('D0E8FF')), cell('ב4', 3000), cell('ג4', 1200), cell('ד4', 1800)))
plain = table('w:w="5000" w:type="pct"', (3000, 3000, 3000),
              *([cell(f'{a}{n}', 1667, kind='pct') for a in 'חטי'] for n in (1, 2, 3))).replace(
                  '<w:tblPr>', '<w:tblPr><w:tblStyle w:val="Fancy"/>').replace(
                  '</w:tblPr>', '<w:tblLook w:val="04A0"/></w:tblPr>').replace(
                  # רוחב העמודות לפני שינוי במעקב: רשת בתוך הרשת
                  '</w:tblGrid>', '<w:tblGridChange w:id="0"><w:tblGrid>' + '<w:gridCol w:w="2000"/>' * 2
                  + '</w:tblGrid></w:tblGridChange></w:tblGrid>')
styles = (f'{HEAD}<w:styles {NS}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
          '<w:style w:type="table" w:customStyle="1" w:styleId="Fancy"><w:name w:val="Fancy"/>'
          f'<w:tblStylePr w:type="firstRow"><w:tcPr>{fill("C00000")}</w:tcPr></w:tblStylePr></w:style></w:styles>')
odd = table('w:w="6000" w:type="dxa"', (3000, 3000), (cell('למעלה', 3000, START), cell('לידו', 3000)),
            (cell('תוכן נסתר', 3000, NEXT), cell('מתחת', 3000)))
# שורה שמתחילה בהיסט: הטבלה כולה נשמרת כאובייקטים, שורה לכל אובייקט
shifted = table('w:w="6000" w:type="dxa"', (3000, 3000),
                (cell('שורה א', 3000), cell('ליד א', 3000)), (cell('שורה ב', 3000),),
                (cell('שורה ג', 3000), cell('ליד ג', 3000)))
shifted = shifted.replace('<w:tr><w:tc>', '<w:tr><w:trPr><w:gridBefore w:val="1"/></w:trPr><w:tc>').replace(
    '<w:tr><w:trPr><w:gridBefore w:val="1"/></w:trPr>', '<w:tr>', 1)
at = shifted.rindex('<w:trPr><w:gridBefore w:val="1"/></w:trPr>')
shifted = shifted[:at] + shifted[at:].replace('<w:trPr><w:gridBefore w:val="1"/></w:trPr>', '', 1)
body = para('לפני הטבלה') + merged + para('בין הטבלאות') + plain + para('עוד אחת') + odd + para('מורכבת') + shifted + para('סוף')
parts = {
    '[Content_Types].xml': f'{HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    f'<Override PartName="/word/document.xml" ContentType="{TYPES}document.main+xml"/>'
    f'<Override PartName="/word/styles.xml" ContentType="{TYPES}styles+xml"/></Types>',
    '_rels/.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
    'Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels':
    f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" '
    'Target="styles.xml"/></Relationships>',
    'word/styles.xml': styles,
    'word/document.xml': f'{HEAD}<w:document {NS}><w:body>{body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
    '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>'
    '</w:sectPr></w:body></w:document>',
}
with zipfile.ZipFile(pathlib.Path(__file__).with_name('tables.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in parts.items():
        z.writestr(zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0)), data)
