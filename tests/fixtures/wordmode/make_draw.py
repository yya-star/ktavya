# מסמך Word קטן עם ציורים, לבדיקות v432: תיבת טקסט צפה (עם חלופה לתוכנות ישנות), תמונה בתוך שורה, ותמונה צפה בפסקה משלה.
# usage: python make_draw.py
import pathlib, struct, zipfile, zlib

W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'
PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture'
NS = (f'xmlns:w="{W}" xmlns:r="{REL}" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"'
      ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'
      ' xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing"'
      ' xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"'
      ' xmlns:v="urn:schemas-microsoft-com:vml" mc:Ignorable="wp14"')
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
PT = 12700


def run(t):
    return f'<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">{t}</w:t></w:r>'


def para(*runs):
    return '<w:p><w:pPr><w:bidi/></w:pPr>' + ''.join(runs) + '</w:p>'


def png(w, h, rgb):
    row = b'\0' + bytes(rgb) * w
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(row * h)) + chunk(b'IEND', b''))


def picture(w, h):
    return (f'<a:graphic xmlns:a="{A}"><a:graphicData uri="{PIC}"><pic:pic xmlns:pic="{PIC}"><pic:nvPicPr>'
            '<pic:cNvPr id="9" name="p.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/>'
            f'<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{w*PT}" cy="{h*PT}"/>'
            '</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>')


def anchor(n, w, h, x, y, wrap, graphic):
    return (f'<wp:anchor distT="0" distB="0" distL="114300" distR="114300" simplePos="0" relativeHeight="{n}" behindDoc="0"'
            ' locked="0" layoutInCell="1" allowOverlap="1" wp14:anchorId="11AA22BB"><wp:simplePos x="0" y="0"/>'
            f'<wp:positionH relativeFrom="column"><wp:posOffset>{x*PT}</wp:posOffset></wp:positionH>'
            f'<wp:positionV relativeFrom="paragraph"><wp:posOffset>{y*PT}</wp:posOffset></wp:positionV>'
            f'<wp:extent cx="{w*PT}" cy="{h*PT}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>{wrap}'
            f'<wp:docPr id="{n}" name="ציור {n}"/><wp:cNvGraphicFramePr/>{graphic}</wp:anchor>')


box_text = '<w:txbxContent>' + para(run('טקסט בתיבה')) + '</w:txbxContent>'
box = anchor(1, 120, 50, 40, 30, '<wp:wrapSquare wrapText="bothSides"/>',
             f'<a:graphic xmlns:a="{A}"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">'
             '<wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/>'
             f'<a:ext cx="{120*PT}" cy="{50*PT}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
             '<a:solidFill><a:srgbClr val="FFF2CC"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="7F6000"/></a:solidFill></a:ln></wps:spPr>'
             f'<wps:txbx>{box_text}</wps:txbx><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic>')
textbox = ('<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>' + box + '</w:drawing></mc:Choice>'
           '<mc:Fallback><w:pict><v:shape id="s1" style="position:absolute;margin-left:40pt;margin-top:30pt;width:120pt;height:50pt">'
           f'<v:textbox>{box_text}</v:textbox></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r>')
inline = ('<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">'
          f'<wp:extent cx="{40*PT}" cy="{30*PT}"/><wp:docPr id="2" name="ציור 2"/><wp:cNvGraphicFramePr/>{picture(40, 30)}'
          '</wp:inline></w:drawing></w:r>')
floating = '<w:r><w:drawing>' + anchor(3, 80, 60, 200, 10, '<wp:wrapTopAndBottom/>', picture(80, 60)) + '</w:drawing></w:r>'
filler = 'שורה של טקסט לדוגמה, כדי שיהיה מה לגלוש סביב הציור. ' * 6
body = (para(run('פסקה ראשונה. ' + filler), textbox) + para(run('לפני התמונה '), inline, run(' אחרי התמונה'))
        + para(floating) + para(run('פסקה אחרונה. ' + filler))
        + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"'
        ' w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>')
parts = {
    '[Content_Types].xml': f'{HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="png" ContentType="image/png"/><Default Extension="xml" ContentType="application/xml"/>'
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': f'{HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/image" Target="media/p.png"/></Relationships>',
    'word/document.xml': f'{HEAD}<w:document {NS}><w:body>{body}</w:body></w:document>',
    'word/media/p.png': png(8, 6, (70, 120, 180)),
}
with zipfile.ZipFile(pathlib.Path(__file__).with_name('draw.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in parts.items():
        z.writestr(zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0)), data)
