# מסמך Word קטן עם הערות, לבדיקה v429wordcomments: שיחה (הערה ותשובה) עם מזהי פסקה, והערה בלי מזהה כמו בקובץ ישן, על טקסט
# שנמשך לפסקה הבאה. usage: python make_comments.py
import pathlib, zipfile

NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
      ' xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"'
      ' xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"')
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
TYPES = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'


def run(t, props=''):
    return f'<w:r><w:rPr>{props}<w:rtl/></w:rPr><w:t xml:space="preserve">{t}</w:t></w:r>'


def para(*runs):
    return '<w:p><w:pPr><w:bidi/></w:pPr>' + ''.join(runs) + '</w:p>'


def start(n):
    return f'<w:commentRangeStart w:id="{n}"/>'


def end(n):
    return (f'<w:commentRangeEnd w:id="{n}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr>'
            f'<w:commentReference w:id="{n}"/></w:r>')


def comment(n, author, text, key=''):
    key = f' w14:paraId="{key}"' if key else ''
    return (f'<w:comment w:id="{n}" w:author="{author}" w:date="2027-01-01T10:00:00Z" w:initials="א">'
            f'<w:p{key}><w:r><w:annotationRef/></w:r>{run(text)}</w:p></w:comment>')


body = (para(run('פתיחה של '), start(4), start(5), run('משפט ראשון', '<w:b/>'), end(4), end(5), run(' והמשך שלו.'))
        + para(run('פסקה שנייה בלי הערות, ובה מילים רבות.'))
        + para(run('כאן מתחילה '), start(7), run('הערה ארוכה'))
        + para(run('שנגמרת כאן'), end(7), run(' ועוד טקסט.')))
parts = {
    '[Content_Types].xml': f'{HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    f'<Override PartName="/word/document.xml" ContentType="{TYPES}document.main+xml"/>'
    f'<Override PartName="/word/comments.xml" ContentType="{TYPES}comments+xml"/>'
    f'<Override PartName="/word/commentsExtended.xml" ContentType="{TYPES}commentsExtended+xml"/></Types>',
    '_rels/.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/comments" Target="comments.xml"/>'
    '<Relationship Id="rId2" Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended"'
    ' Target="commentsExtended.xml"/></Relationships>',
    'word/document.xml': f'{HEAD}<w:document {NS}><w:body>{body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
    '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>'
    '</w:sectPr></w:body></w:document>',
    'word/comments.xml': f'{HEAD}<w:comments {NS}>' + comment(4, 'ראובן', 'לבדוק את המקור', '11111111')
    + comment(5, 'שמעון', 'נבדק', '22222222') + comment(7, 'לוי', 'הערה מקובץ ישן') + '</w:comments>',
    'word/commentsExtended.xml': f'{HEAD}<w15:commentsEx {NS}><w15:commentEx w15:paraId="11111111" w15:done="0"/>'
    '<w15:commentEx w15:paraId="22222222" w15:paraIdParent="11111111" w15:done="0"/></w15:commentsEx>',
}
with zipfile.ZipFile(pathlib.Path(__file__).with_name('comments.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in parts.items():
        z.writestr(zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0)), data)
