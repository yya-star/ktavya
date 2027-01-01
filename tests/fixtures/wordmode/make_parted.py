# מסמך Word קטן לבדיקה v427parted: פסקה שיש בה צורה, תמונה צפה וטקסט, פסקה עם מעבר עמוד באמצעה, פסקה רגילה,
# ופסקה שמעבר העמוד שלה עומד באמצע קטע טקסט.
# usage: python make_parted.py
import base64, pathlib, zipfile

W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
NS = (W + ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
      ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'
      ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
      ' xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
      ' xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"')
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')


def anchor(n, y, graphic):
    return (f'<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="{n}" '
            'behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>'
            '<wp:positionH relativeFrom="column"><wp:posOffset>0</wp:posOffset></wp:positionH>'
            f'<wp:positionV relativeFrom="paragraph"><wp:posOffset>{y}</wp:posOffset></wp:positionV>'
            '<wp:extent cx="900000" cy="600000"/><wp:wrapTopAndBottom/>'
            f'<wp:docPr id="{n}" name="ציור {n}"/><wp:cNvGraphicFramePr/>'
            f'<a:graphic>{graphic}</a:graphic></wp:anchor></w:drawing></w:r>')


XFRM = '<a:xfrm><a:off x="0" y="0"/><a:ext cx="900000" cy="600000"/></a:xfrm>'
SHAPE = ('<a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr/>'
         f'<wps:spPr>{XFRM}<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom></wps:spPr><wps:bodyPr/></wps:wsp></a:graphicData>')
PICTURE = ('<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr>'
           '<pic:cNvPr id="0" name="p.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/>'
           '<a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
           f'<pic:spPr>{XFRM}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData>')


def text(t):
    return f'<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">{t}</w:t></w:r>'


def para(*runs):
    return '<w:p><w:pPr><w:bidi/></w:pPr>' + ''.join(runs) + '</w:p>'


body = (para(anchor(1, 0, SHAPE), anchor(2, 900000, PICTURE), text('טקסט שליד הציורים.'))
        + para(text('לפני המעבר'), '<w:r><w:br w:type="page"/></w:r>', text('אחרי המעבר'))
        + para(text('פסקה רגילה.'))
        + para('<w:r><w:rPr><w:b/><w:rtl/></w:rPr><w:t>לפני</w:t><w:br w:type="page"/><w:t>אחרי, באותו קטע</w:t></w:r>'))
document = (f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document {NS}><w:body>{body}'
            '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
            '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>'
            '</w:sectPr></w:body></w:document>')
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
parts = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
    '<Override PartName="/word/document.xml" '
    'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': f'{RELS}<Relationship Id="rId1" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': f'{RELS}<Relationship Id="rId1" Type="{REL}/image" Target="media/p.png"/></Relationships>',
    'word/document.xml': document,
    'word/media/p.png': PNG,
}
with zipfile.ZipFile(pathlib.Path(__file__).with_name('parted.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in parts.items():
        z.writestr(zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0)), data)
