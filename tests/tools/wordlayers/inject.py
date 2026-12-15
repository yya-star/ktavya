# כלי הניסוי של שלב 0 בתוכנית docs/WORD-LAYERS-PLAN.md (Word אמיתי; Windows בלבד)
# מכין שני קבצי ניסוי מ־base.docx: סימנייה נסתרת בנקודה בתחילת כל פסקה (point), או סימנייה שעוטפת את כל הפסקה (span),
# ובנוסף חלק נסתר שני customXml/item2.xml עם הרמזים.
import sys, zipfile, re, json, os
here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, 'base.docx')
NS = 'urn:ktavya:hints'

def make(kind, out):
    zin = zipfile.ZipFile(src)
    files = {n: zin.read(n) for n in zin.namelist()}
    d = files['word/document.xml'].decode('utf-8')
    body_start = d.index('<w:body>')
    head, body = d[:body_start], d[body_start:]
    i = 0
    hints = {}

    def para(m):
        nonlocal i
        i += 1
        p = m.group(0)
        name = f'_kt{kind[0]}{i}'
        bid = 100 + i
        hints[name] = {'lastCenter': True, 'indent2': True}
        start = f'<w:bookmarkStart w:id="{bid}" w:name="{name}"/>'
        end = f'<w:bookmarkEnd w:id="{bid}"/>'
        k = p.index('</w:pPr>') + len('</w:pPr>')
        if kind == 'point':
            return p[:k] + start + end + p[k:]
        return p[:k] + start + p[k:-len('</w:p>')] + end + '</w:p>'
    body = re.sub(r'<w:p>.*?</w:p>', para, body, flags=re.S)
    files['word/document.xml'] = (head + body).encode('utf-8')
    data = json.dumps(hints, ensure_ascii=False)
    files['customXml/item2.xml'] = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><hints xmlns="{NS}" version="1">{data}</hints>'.encode('utf-8')
    files['customXml/itemProps2.xml'] = (f'<?xml version="1.0" encoding="UTF-8" standalone="no"?><ds:datastoreItem ds:itemID="{{7C2E3D4B-8F50-4B6C-AD9E-2F3A4B5C6D7E}}" '
                                         f'xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="{NS}"/></ds:schemaRefs></ds:datastoreItem>').encode('utf-8')
    files['customXml/_rels/item2.xml.rels'] = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                                               '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps2.xml"/></Relationships>').encode('utf-8')
    ct = files['[Content_Types].xml'].decode('utf-8')
    ct = ct.replace('</Types>', '<Override PartName="/customXml/itemProps2.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/></Types>')
    files['[Content_Types].xml'] = ct.encode('utf-8')
    rel = files['word/_rels/document.xml.rels'].decode('utf-8')
    rel = rel.replace('</Relationships>', '<Relationship Id="rIdKt2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item2.xml"/></Relationships>')
    files['word/_rels/document.xml.rels'] = rel.encode('utf-8')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, b in files.items():
            z.writestr(n, b)
    print(out, i, 'paragraphs')

make('point', os.path.join(here, 'point.docx'))
make('span', os.path.join(here, 'span.docx'))
