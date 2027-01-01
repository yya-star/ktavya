# מסמך Word קטן עם תוכן עניינים ישן, לבדיקות v433: שני מקטעים (עמודים באותיות, ואחריהם במספרים מ־1), כותרות ממוספרות, ופסקה
# ריקה בסגנון כותרת שכל תפקידה סוף המקטע. usage: python make_toc.py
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


size = '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>'


def code(text):
    return f'<w:r><w:instrText xml:space="preserve">{text}</w:instrText></w:r>'


def row(level, mark, text, page, before=''):
    look = '<w:rStyle w:val="Hyperlink"/><w:noProof/>'
    return (f'<w:p><w:pPr><w:pStyle w:val="TOC{level}"/><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9016"/></w:tabs><w:bidi/></w:pPr>'
            + before + f'<w:hyperlink w:anchor="{mark}" w:history="1">' + run(text, look) + '<w:r><w:rPr><w:noProof/></w:rPr><w:tab/></w:r>'
                + char('begin') + code(f' PAGEREF {mark} \\h ') + char('separate') + run(page, '<w:noProof/>') + char('end') + '</w:hyperlink></w:p>')


def head(level, text, mark='', props=''):
    inside = run(text) if text else ''
    if mark:
        inside = f'<w:bookmarkStart w:id="{mark[-1]}" w:name="{mark}"/>{inside}<w:bookmarkEnd w:id="{mark[-1]}"/>'
    return f'<w:p><w:pPr><w:pStyle w:val="Heading{level}"/>{props}</w:pPr>{inside}</w:p>'


NEW_PAGE = '<w:pageBreakBefore/>'
NONE = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="0"/></w:numPr>'
toc = (row(1, '_Toc1', 'שם ישן', '9', char('begin') + code(' TOC \\o "1-2" \\h \\z \\u ') + char('separate'))
       + row(1, '_Toc2', 'פרק שנמחק', '12') + para(char('end')))
body = (para(run('שם הספר')) + '@TOC@'
        + head(1, 'הקדמה', '_Toc1', NEW_PAGE + NONE) + para(run('דברי הקדמה.'))
        + head(1, '', props='<w:sectPr>' + size + '<w:pgNumType w:fmt="hebrew1"/></w:sectPr>')
        + head(1, 'פרק ראשון', '_Toc3') + para(run('תוכן הפרק.'))
        + head(2, 'סימן ראשון', props=NEW_PAGE) + para(run('תוכן הסימן.')) + head(3, 'סעיף קטן')
        + head(1, 'פרק שני', props=NEW_PAGE) + para(run('סוף.'))
        + '<w:sectPr>' + size + '<w:pgNumType w:start="1"/></w:sectPr>')


def style(sid, name, props='', runs='', based='Normal'):
    return (f'<w:style w:type="paragraph" w:styleId="{sid}"><w:name w:val="{name}"/><w:basedOn w:val="{based}"/>'
            f'<w:pPr>{props}</w:pPr><w:rPr>{runs}</w:rPr></w:style>')


styles = ('<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/></w:pPr></w:style>'
          + ''.join(style(f'Heading{n}', f'heading {n}', f'<w:numPr><w:ilvl w:val="{n - 1}"/><w:numId w:val="1"/></w:numPr><w:outlineLvl w:val="{n - 1}"/>',
                          '<w:b/><w:bCs/>') for n in (1, 2, 3))
          + style('TOC1', 'toc 1') + style('TOC2', 'toc 2', '<w:ind w:left="220"/>')
          + '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:u w:val="single"/></w:rPr></w:style>')
levels = ''.join(f'<w:lvl w:ilvl="{n}"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:pStyle w:val="Heading{n + 1}"/>'
                 f'<w:lvlText w:val="{".".join(f"%{k + 1}" for k in range(n + 1))}"/><w:lvlJc w:val="left"/></w:lvl>' for n in range(3))
numbering = f'<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="multilevel"/>{levels}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>'


parts = {
    '[Content_Types].xml': f'{HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    f'<Override PartName="/word/document.xml" ContentType="{TYPES}document.main+xml"/>'
    f'<Override PartName="/word/numbering.xml" ContentType="{TYPES}numbering+xml"/>'
    f'<Override PartName="/word/styles.xml" ContentType="{TYPES}styles+xml"/></Types>',
    '_rels/.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/styles" Target="styles.xml"/>'
    f'<Relationship Id="rId2" Type="{REL}/numbering" Target="numbering.xml"/></Relationships>',
    'word/styles.xml': f'{HEAD}<w:styles {NS}>{styles}</w:styles>',
    'word/numbering.xml': f'{HEAD}<w:numbering {NS}>{numbering}</w:numbering>',
    'word/document.xml': f'{HEAD}<w:document {NS}><w:body>{body.replace("@TOC@", toc)}</w:body></w:document>',
}
with zipfile.ZipFile(pathlib.Path(__file__).with_name('toc.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in parts.items():
        z.writestr(zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0)), data)
