# מסמך Word קטן עם שינויים במעקב, לבדיקה v430wordtrack: הוספה ומחיקה, הזזה, שדה שנמחק, סוף פסקה שנמחק, הערת שוליים ששינו
# בה, ציון שנוסף ושורת טבלה שנוספה; ולידם פסקה רגילה. usage: python make_track.py
import pathlib, zipfile

NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
TYPES = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
count = 0


def who(author='ראובן'):
    global count
    count += 1
    return f'w:id="{count}" w:author="{author}" w:date="2027-01-01T10:00:00Z"'


def run(t, props='', tag='t'):
    return f'<w:r><w:rPr>{props}<w:lang w:bidi="he-IL"/><w:rtl/></w:rPr><w:{tag} xml:space="preserve">{t}</w:{tag}></w:r>'


def gone(t, props=''):
    return run(t, props, 'delText')


def mark(kind, *runs, author='ראובן'):
    return f'<w:{kind} {who(author)}>' + ''.join(runs) + f'</w:{kind}>'


def para(*runs, end=''):
    props = f'<w:rPr><w:{end} {who()}/></w:rPr>' if end else ''
    return f'<w:p><w:pPr><w:bidi/>{props}</w:pPr>' + ''.join(runs) + '</w:p>'


def field(kind):
    return f'<w:r><w:fldChar w:fldCharType="{kind}"/></w:r>'


def note(n):
    return f'<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="{n}"/></w:r>'


def row(*cells, tc=''):
    props = f'<w:trPr><w:cantSplit/><w:{tc} {who()}/></w:trPr>' if tc else ''
    return '<w:tr>' + props + ''.join(
        f'<w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>{para(run(c))}</w:tc>' for c in cells) + '</w:tr>'


def footnote(n, *content):
    first = '<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteRef/></w:r>' + run(' ')
    return f'<w:footnote w:id="{n}">{para(first, *content)}</w:footnote>'


body = (para(run('פתיחה ועוד '), mark('ins', run('מילה '), run('חדשה ', '<w:b/>')), run('באמצע '),
             mark('del', gone('טקסט ישן '), author='שמעון'), run('וסוף המשפט.'))
        + para(run('הסוף של הפסקה הזאת נמחק'), end='del')
        + para(run('והיא מתחברת לפסקה שאחריה.'))
        + para(run('כאן היה '), mark('moveFrom', gone('משפט שעבר ')), run('ולכאן הגיע '), mark('moveTo', run('משפט שעבר')))
        + para(run('עמוד '), mark('del', field('begin'), run(' PAGE ', tag='delInstrText'), field('separate'), gone('17'),
                                  field('end')), run('של הספר'))
        + para(run('הערה ראשונה'), note(2), run(' ושנייה'), mark('ins', note(3)), run(' בפסקה אחת.'))
        + '<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="8000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="4000"/>'
        '<w:gridCol w:w="4000"/></w:tblGrid>' + row('אחת', 'שתיים') + row('שלוש', 'ארבע', tc='ins') + row('חמש', 'שש')
        + '</w:tbl>'
        + para(run('פסקה רגילה '), run('עם הדגשה', '<w:b/><w:bCs/>'), run(' ובלי שינויים.'))
        + para(run('ופסקה אחרונה.')))
footnotes = ('<w:footnote w:type="separator" w:id="0"><w:p><w:r><w:separator/></w:r></w:p></w:footnote>'
             '<w:footnote w:type="continuationSeparator" w:id="1"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>'
             + footnote(2, run('הערה '), mark('ins', run('שתוקנה ')), mark('del', gone('ישנה ')), run('בסוף.'))
             + footnote(3, run('הערה חדשה.')))
parts = {
    '[Content_Types].xml': f'{HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    f'<Override PartName="/word/document.xml" ContentType="{TYPES}document.main+xml"/>'
    f'<Override PartName="/word/footnotes.xml" ContentType="{TYPES}footnotes+xml"/>'
    f'<Override PartName="/word/settings.xml" ContentType="{TYPES}settings+xml"/></Types>',
    '_rels/.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/footnotes" Target="footnotes.xml"/>'
    f'<Relationship Id="rId2" Type="{REL}/settings" Target="settings.xml"/></Relationships>',
    'word/document.xml': f'{HEAD}<w:document {NS}><w:body>{body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
    '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>'
    '</w:sectPr></w:body></w:document>',
    'word/footnotes.xml': f'{HEAD}<w:footnotes {NS}>{footnotes}</w:footnotes>',
    'word/settings.xml': f'{HEAD}<w:settings {NS}><w:zoom w:percent="100"/><w:trackRevisions/>'
    '<w:defaultTabStop w:val="720"/></w:settings>',
}
with zipfile.ZipFile(pathlib.Path(__file__).with_name('track.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in parts.items():
        z.writestr(zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0)), data)
