"""מסמך Word סינתטי לעימוד של מסמך פתוח: שלושה סגנונות הערה זרים והערות רגילות, הערת סיום, מספור בשתי רמות, טבלה עם הערה,
תמונה בשורה צורה בלי תמונה ותיבת טקסט. הכול ממילים אקראיות. הרצה: python3 make_notes.py  ←  notes4.docx"""
import random, struct, zipfile, zlib
rnd = random.Random(41)
WORDS = 'אבן בית גשר דלת הדס ורד זית חלון טירה ירח כרמל לילך מגדל נחל סולם עץ פרח צוק קשת רימון שדה תמר ענן מפתח'.split()
words = lambda n: ' '.join(rnd.choice(WORDS) for _ in range(n))
NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:v="urn:schemas-microsoft-com:vml"'
H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
# סגנון פסקת ההערה, סגנון הציון
KINDS = {'a': ('NoteA', 'RefA'), 'b': ('NoteB', 'RefPlain'), 'c': ('FootText', 'RefC'), 'plain': ('FootText', 'RefPlain')}
notes, ends = [], []
r = lambda t, pr='': f'<w:r><w:rPr>{pr}<w:rtl/></w:rPr><w:t xml:space="preserve">{t}</w:t></w:r>'
def note(kind):
    style, ref = KINDS[kind]
    i = len(notes) + 1
    notes.append(f'<w:footnote w:id="{i}"><w:p><w:pPr><w:pStyle w:val="{style}"/><w:bidi/></w:pPr><w:r><w:rPr><w:rStyle w:val="{ref}"/></w:rPr><w:footnoteRef/></w:r>{r(f" הערה{i} " + words(6 + i % 9))}</w:p></w:footnote>')
    return f'<w:r><w:rPr><w:rStyle w:val="{ref}"/><w:rtl/></w:rPr><w:footnoteReference w:id="{i}"/></w:r>'
def end():
    i = len(ends) + 1
    ends.append(f'<w:endnote w:id="{i}"><w:p><w:pPr><w:bidi/></w:pPr><w:r><w:endnoteRef/></w:r>{r(f" סיום{i} " + words(5))}</w:p></w:endnote>')
    return f'<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:endnoteReference w:id="{i}"/></w:r>'
p = lambda inner, pr='': f'<w:p><w:pPr>{pr}<w:bidi/></w:pPr>{inner}</w:p>'
num = lambda l: f'<w:numPr><w:ilvl w:val="{l}"/><w:numId w:val="1"/></w:numPr>'
picture = '<w:r><w:drawing><wp:inline><wp:extent cx="720000" cy="360000"/><wp:docPr id="1" name="p"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="p"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdP"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="720000" cy="360000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
shape = '<w:r><w:pict><v:rect id="s1" style="width:40pt;height:20pt"/></w:pict></w:r>'
box = '<w:r><w:pict><v:shape id="s2" style="width:90pt;height:30pt"><v:textbox><w:txbxContent>' + p(r('תיבה1 ' + words(3))) + '</w:txbxContent></v:textbox></v:shape></w:pict></w:r>'
body = [p(r('כותרת ' + words(3)), '<w:pStyle w:val="H1"/>')]
order = ['a', 'b', 'plain', 'c', 'a', 'b', 'a', 'c', 'plain', 'b']
for i in range(20):
    kind = order[i % len(order)]
    body.append(p(r(f'פסקה{i + 1} ' + words(18)) + note(kind) + r(' ' + words(12)) + (end() if i % 7 == 3 else '')))
    if i == 4:
        body += [p(r('פריט ' + words(6)), num(0)), p(r('משנה ' + words(6)) + note('b'), num(1)), p(r('משנה ' + words(6)), num(1)), p(r('פריט ' + words(6)), num(0))]
    if i == 8:
        cell = lambda inner: f'<w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>{inner}</w:tc>'
        body.append('<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid><w:gridCol w:w="4000"/><w:gridCol w:w="4000"/></w:tblGrid><w:tr>' + cell(p(r('תא1 ' + words(3)) + note('a'))) + cell(p(r('תא2 ' + words(3)), num(0))) + '</w:tr></w:tbl>')
    if i == 11:
        body.append(p(r('לפני ') + picture + r(' אחרי ' + words(4))))
    if i == 13:
        body.append(p(r('ליד ') + shape + r(' צורה ' + words(4))))
        body.append(p(r('ליד ') + box + r(' סוף ' + words(4))))
sect = '<w:sectPr><w:pgSz w:w="9638" w:h="13606"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="850" w:header="567" w:footer="567" w:gutter="0"/><w:bidi/></w:sectPr>'
style = lambda kind, sid, name, rest='', d='': f'<w:style w:type="{kind}"{d} w:styleId="{sid}"><w:name w:val="{name}"/>{rest}</w:style>'
styles = f'<w:styles {NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="David Libre" w:hAnsi="David Libre" w:cs="David Libre"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>' + ''.join([
    style('paragraph', 'Normal', 'Normal', '<w:pPr><w:bidi/><w:jc w:val="both"/></w:pPr>', ' w:default="1"'),
    style('paragraph', 'H1', 'heading 1', '<w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:bCs/><w:szCs w:val="32"/></w:rPr>'),
    style('paragraph', 'FootText', 'footnote text', '<w:basedOn w:val="Normal"/><w:rPr><w:szCs w:val="20"/></w:rPr>'),
    style('character', 'RefPlain', 'footnote reference', '<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>'),
    style('paragraph', 'NoteA', 'רושם – ענף', '<w:basedOn w:val="FootText"/>', ' w:customStyle="1"'),
    style('character', 'RefA', 'רושם – ענף – ציון', '<w:rPr><w:color w:val="7A1F1F"/></w:rPr>', ' w:customStyle="1"'),
    style('paragraph', 'NoteB', 'סגנון זר ב', '<w:basedOn w:val="FootText"/>', ' w:customStyle="1"'),
    style('character', 'RefC', 'ציון זר ג', '<w:rPr><w:color w:val="1F1F7A"/></w:rPr>', ' w:customStyle="1"'),
]) + '</w:styles>'
lvl = lambda i, fmt, text, left: f'<w:lvl w:ilvl="{i}"><w:start w:val="1"/><w:numFmt w:val="{fmt}"/><w:lvlText w:val="{text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="{left}" w:hanging="360"/></w:pPr></w:lvl>'
numbering = f'<w:numbering {NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="multilevel"/>{lvl(0, "hebrew1", "%1.", 720)}{lvl(1, "decimal", "%1.%2)", 1440)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>'
sep = lambda t: ''.join(f'<w:{t} w:type="{k}" w:id="{i}"><w:p><w:r><w:{k}/></w:r></w:p></w:{t}>' for i, k in ((-1, 'separator'), (0, 'continuationSeparator')))
def png(w, h):
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 0, 0, 0, 0)) + chunk(b'IDAT', zlib.compress((b'\0' + b'\x99' * w) * h, 9)) + chunk(b'IEND', b'')
WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
parts = ['document.main', 'styles', 'numbering', 'footnotes', 'endnotes']
files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' + ''.join(f'<Override PartName="/word/{x.split(".")[0]}.xml" ContentType="{WML}{x}+xml"/>' for x in parts) + '</Types>',
    '_rels/.rels': f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(f'<Relationship Id="rId{i}" Type="{REL}{x}" Target="{x}.xml"/>' for i, x in enumerate(parts[1:], 1)) + f'<Relationship Id="rIdP" Type="{REL}image" Target="media/image1.png"/></Relationships>',
    'word/document.xml': f'<w:document {NS}><w:body>{"".join(body)}{sect}</w:body></w:document>',
    'word/styles.xml': styles, 'word/numbering.xml': numbering,
    'word/footnotes.xml': f'<w:footnotes {NS}>{sep("footnote")}{"".join(notes)}</w:footnotes>',
    'word/endnotes.xml': f'<w:endnotes {NS}>{sep("endnote")}{"".join(ends)}</w:endnotes>',
}
with zipfile.ZipFile('notes4.docx', 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in [*((k, (H + v).encode()) for k, v in files.items()), ('word/media/image1.png', png(40, 20))]:
        info = zipfile.ZipInfo(name, (2026, 12, 31, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, data)
