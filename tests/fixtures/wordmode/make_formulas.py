# מסמך Word קטן לבדיקת v450: נוסחה מכל סוג בתוך שורה, ושתיים בשורה משלהן. python make_formulas.py
import pathlib
import zipfile

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
M = 'http://schemas.openxmlformats.org/officeDocument/2006/math'
P = 'http://schemas.openxmlformats.org/package/2006/'
DOCUMENT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'


def text(s):
    return f'<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">{s}</w:t></w:r>'


def r(s, sty='', nor=False):
    props = ('<m:nor/>' if nor else '') + (f'<m:sty m:val="{sty}"/>' if sty else '')
    font = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>'
    return f'<m:r>{f"<m:rPr>{props}</m:rPr>" if props else ""}{font}<m:t xml:space="preserve">{s}</m:t></m:r>'


def e(name, *inside, **props):
    made = ''.join(f'<m:{k} m:val="{v}"/>' for k, v in props.items())
    return f'<m:{name}>{f"<m:{name}Pr>{made}</m:{name}Pr>" if made else ""}{"".join(inside)}</m:{name}>'


def frac(a, b, **props):
    return e('f', e('num', a), e('den', b), **props)


SUM = e('nary', e('sub', r('i=1')), e('sup', r('n')), e('e', r('i')), chr='∑', limLoc='undOvr')
INTEGRAL = e('nary', e('sub', r('0')), e('sup', r('1')), e('e', r('f(x)dx')))
ROWS = e('eqArr', e('e', r('x&amp;=1')), e('e', r('y&amp;=22')))
IDENTITY = e('m', *[e('mr', e('e', r(a)), e('e', r(b))) for a, b in ('10', '01')])
LINES = [
    ('שבר', frac(r('a+b'), r('2c')) + r('=5')),
    ('לוכסן', frac(r('a'), r('b'), type='lin') + frac(r('n'), r('k'), type='noBar')),
    ('שורש', e('rad', e('deg'), e('e', r('x+1')), degHide='1') + r('+') + e('rad', e('deg', r('3')), e('e', r('y')))),
    ('חזקה', e('sSup', e('e', r('x')), e('sup', r('2'))) + r('+') + e('sSub', e('e', r('a')), e('sub', r('ij')))),
    ('שתיהן', e('sSubSup', e('e', r('b')), e('sub', r('1')), e('sup', r('n'))) + e('sPre', e('sub', r('6')), e('sup', r('14')), e('e', r('C', 'p')))),
    ('סכום', SUM + r('+') + INTEGRAL),
    ('סוגר', e('d', e('e', frac(r('x'), r('y'))), e('e', r('z')), begChr='[', endChr=']', sepChr=';') + e('d', e('e', ROWS), begChr='{', endChr='')),
    ('גבול', e('func', e('fName', r('sin', 'p')), e('e', r('θ'))) + e('func', e('fName', e('limLow', e('e', r('lim', 'p')), e('lim', r('n→∞')))), e('e', r('v', 'b')))),
    ('לוח', e('d', e('e', IDENTITY))),
    ('סימן', e('acc', e('e', r('v')), chr='⃗') + e('bar', e('e', r('AB')), pos='top') + e('groupChr', e('e', r('a+b'))) + e('borderBox', e('e', r('E')))),
    ('מילים', frac(r('חצי ענן'), r('גשם')) + r('if ', nor=True) + r('x')),
    ('ארוכה', r('+'.join('abcdefghijklmnopqrstuvwxyz') + '=' + '+'.join(str(n) for n in range(1, 19)))),
]
body = ''.join(
    f'<w:p><w:pPr><w:bidi/></w:pPr>{text(name + " ")}<m:oMath>{math}</m:oMath>{text(" סוף")}</w:p>' for name, math in LINES
)
body += f'<w:p><w:pPr><w:bidi/></w:pPr><m:oMathPara><m:oMath>{SUM}</m:oMath></m:oMathPara></w:p>'
body += f'<w:p><m:oMathPara><m:oMathParaPr><m:jc m:val="left"/></m:oMathParaPr><m:oMath>{LINES[0][1]}</m:oMath></m:oMathPara></w:p>'
PAGE = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1440" w:bottom="1000" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>'
OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument'
FILES = {
    '[Content_Types].xml': f'<Types xmlns="{P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="{DOCUMENT}"/></Types>',
    '_rels/.rels': f'<Relationships xmlns="{P}relationships"><Relationship Id="rId1" Type="{OFFICE}" Target="word/document.xml"/></Relationships>',
    'word/document.xml': f'<w:document xmlns:w="{W}" xmlns:m="{M}"><w:body>{body}{PAGE}</w:body></w:document>',
}
with zipfile.ZipFile(pathlib.Path(__file__).with_name('formulas.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, content in FILES.items():
        z.writestr(zipfile.ZipInfo(name), content, zipfile.ZIP_DEFLATED)
