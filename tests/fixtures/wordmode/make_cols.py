# מסמך Word לבדיקת טורים (v414wordcols): פתיחה בטור אחד, שני טורים שנמשכים לעמוד נוסף ונגמרים במעבר מקטע רציף (Word מאזן),
# פסקה בטור אחד, שני טורים עד מעבר מקטע לעמוד חדש, ושני טורים עם מעבר טור עד סוף המסמך (Word לא מאזן). מילים אקראיות.
# columns-notes.docx: מקטעים והערות באורך אקראי – הערה ארוכה מטור, מקטעים רצופים בעמוד אחד ומקטע בעמוד אי־זוגי.
# tall-notes.docx, tall-notes-wide.docx: כמה הערות ארוכות באותה שורה, בטור של הציון או לרוחב העמוד.
# usage: python make_cols.py  (כותב את הקבצים לידו)
import os, random, zipfile
rnd = random.Random(411)
LET = 'אבגדהוזחטיכלמנסעפצקרשת'
words = lambda n: ' '.join(''.join(rnd.choice(LET) for _ in range(rnd.randint(2, 6))) for _ in range(n))
NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
notes, body = [], []
r = lambda t: f'<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">{t}</w:t></w:r>'
p = lambda inner, ppr='': f'<w:p><w:pPr>{ppr}</w:pPr>{inner}</w:p>'
def note(n):
    i = len(notes) + 1
    notes.append(f'<w:footnote w:id="{i}"><w:p><w:pPr><w:pStyle w:val="FootText"/></w:pPr><w:r><w:rPr><w:rStyle w:val="Ref"/></w:rPr><w:footnoteRef/></w:r>{r(" " + words(n))}</w:p></w:footnote>')
    return f'<w:r><w:rPr><w:rStyle w:val="Ref"/></w:rPr><w:footnoteReference w:id="{i}"/></w:r>'
def sect(cols, kind, more=''):
    return (f'<w:sectPr><w:type w:val="{kind}"/><w:pgSz w:w="9638" w:h="13606"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>'
            f'<w:cols w:num="{cols}" w:space="454"/>{more}<w:bidi/></w:sectPr>')
def paras(tag, count, size, every=0):
    for i in range(count):
        body.append(p(r(f'{tag}{i + 1} ' + words(size // 2)) + (note(9) if every and i % every == 1 else '') + r(' ' + words(size - size // 2))))
end = lambda text, cols, kind: body.append(p(r(text), sect(cols, kind)))
style = lambda kind, sid, name, rest='', d='': f'<w:style w:type="{kind}"{d} w:styleId="{sid}"><w:name w:val="{name}"/>{rest}</w:style>'
styles = f'<w:styles {NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="David Libre" w:hAnsi="David Libre" w:cs="David Libre"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>' + ''.join([
    style('paragraph', 'Normal', 'Normal', '<w:pPr><w:bidi/><w:jc w:val="both"/></w:pPr>', ' w:default="1"'),
    style('paragraph', 'FootText', 'footnote text', '<w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>'),
    style('character', 'Ref', 'footnote reference', '<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>'),
]) + '</w:styles>'
sep = ''.join(f'<w:footnote w:type="{k}" w:id="{i}"><w:p><w:r><w:{k}/></w:r></w:p></w:footnote>' for i, k in ((-1, 'separator'), (0, 'continuationSeparator')))
WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
def write(name, cols, last, more=''):
    files = {
        '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + ''.join(f'<Override PartName="/word/{x.split(".")[0]}.xml" ContentType="{WML}{x}+xml"/>' for x in ('document.main', 'styles', 'footnotes')) + '</Types>',
        '_rels/.rels': f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}officeDocument" Target="word/document.xml"/></Relationships>',
        'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(f'<Relationship Id="rId{i}" Type="{REL}{x}" Target="{x}.xml"/>' for i, x in enumerate(('styles', 'footnotes'), 1)) + '</Relationships>',
        'word/document.xml': f'<w:document {NS}><w:body>{"".join(body)}{sect(cols, last, more)}</w:body></w:document>',
        'word/styles.xml': styles,
        'word/footnotes.xml': f'<w:footnotes {NS}>{sep}{"".join(notes)}</w:footnotes>',
    }
    with zipfile.ZipFile(os.path.join(os.path.dirname(os.path.abspath(__file__)), name), 'w', zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            info = zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, (H + data).encode())

body.append(p(r('פתיחה ' + words(30))))
end('סוףפתיחה ' + words(4), 1, 'nextPage')
paras('ראשון', 11, 46, 3)
end('סוףראשון ' + words(8), 2, 'continuous')
end('ביניים ' + words(30), 1, 'continuous')
paras('שני', 3, 40)
end('סוףשני ' + words(8), 2, 'continuous')
paras('שלישי', 2, 30, 2)
body.append(p('<w:r><w:br w:type="column"/></w:r>' + r('אחרימעבר ' + words(20))))
paras('רביעי', 1, 30, 0)
write('columns.docx', 2, 'nextPage')

notes.clear()
body.clear()
rnd.seed(35)
kinds = ['continuous', 'continuous', 'nextPage', 'continuous', 'oddPage', 'continuous']
for s, kind in enumerate(kinds):
    for i in range(rnd.randint(2, 6)):
        refs = ''.join(note(rnd.choice([4, 10, 40, 90])) + r(' ' + words(rnd.randint(8, 20))) for _ in range(rnd.choice([0, 1, 2])))
        body.append(p(r(f'פסקה{s + 1}.{i + 1} ' + words(rnd.choice([3, 15, 40, 90]))) + refs))
    if s < len(kinds) - 1:
        end(f'סוף{s + 1} ' + words(5), 1 if s == 3 else 3, kind)
write('columns-notes.docx', 3, kinds[-1])

for name, wide in (('tall-notes.docx', ''), ('tall-notes-wide.docx', '<w15:footnoteColumns xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" w:val="1"/>')):
    notes.clear()
    body.clear()
    rnd.seed(16)
    for i, sizes in enumerate([[], [330, 260, 12], [], [8], [420, 420], [20], [], [200, 200, 200, 6], [5], []]):
        refs = ''.join(r(' ' + words(1)) + note(n) for n in sizes)
        body.append(p(r(f'פסקה{i + 1} ' + words(12)) + refs + r(' ' + words(60))))
    write(name, 2, 'nextPage', wide)
