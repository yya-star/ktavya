"""מסמכי הבדיקה המשותפים לשלוש התוכנות (tests/shared): מסמכי Word עם הערות מסגנונות שונים, ורשימת התוצאות הצפויות
note-docs.json. הכול ממילים אקראיות. בלי דחיסה, ולכן כל הרצה נותנת אותם בתים.
הרצה: python3 shared-docs.py [תיקייה]  (בלי תיקייה – tests/shared)"""
import json, os, random, sys, zipfile
from xml.sax.saxutils import escape

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'shared')
WORDS = 'אבן בית גשר דלת הדס ורד זית חלון טירה ירח כרמל לילך מגדל נחל סולם עץ פרח צוק קשת רימון שדה תמר ענן מפתח'.split()
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml.'
REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PKG = 'http://schemas.openxmlformats.org/package/2006'
LAYOUT = 'urn:roshem:layout'
MAIN = 'הערות שוליים'

# מפתח ← שם המערכת שמוצג, סגנון פסקת ההערה, סגנון הציון, צבע הציון בסגנון
KINDS = {
    'foreignA': ('הערות אלון', ('NoteAlon', 'הערות אלון'), ('RefAlon', 'ציון אלון'), 'C00000'),
    'foreignB': ('My Notes', ('MyNotes', 'My Notes'), ('RefPlain', 'footnote reference'), None),
    # סגנון זר רק בציון; פסקת ההערה בסגנון הרגיל של Word
    'foreignC': ('ציון ברוש', ('FootText', 'footnote text'), ('RefBrosh', 'ציון ברוש'), '0070C0'),
    'roshem': ('ענפים', ('RoshemA', 'רושם – ענפים'), ('RoshemARef', 'רושם – ענפים – ציון'), '7A1F1F'),
    'ktavya': ('עלים', ('KtavyaNote_s2', 'כתביא – עלים'), ('KtavyaRef_s2', 'כתביא – עלים – ציון'), '1F7A3A'),
    'plain': (MAIN, ('FootText', 'footnote text'), ('RefPlain', 'footnote reference'), None),
}
INNER = {'roshem': ('InnerA', 'רושם בתוך הערה – ענפים'), 'plain': ('InnerMain', 'רושם בתוך הערה – ' + MAIN)}
# תו בתוך ההערה בסגנון של המשתמש, שאינו הערה פנימית
EMPH = ('Emph', 'הדגשה זרה')


def style(kind, sid, name, rest='', attrs=' w:customStyle="1"'):
    return f'<w:style w:type="{kind}"{attrs} w:styleId="{sid}"><w:name w:val="{name}"/>{rest}</w:style>'


def styles():
    out = [
        style('paragraph', 'Normal', 'Normal', '<w:pPr><w:bidi/></w:pPr>', ' w:default="1"'),
        style('paragraph', 'FootText', 'footnote text', '<w:basedOn w:val="Normal"/><w:rPr><w:szCs w:val="20"/></w:rPr>', ''),
        style('character', 'RefPlain', 'footnote reference', '<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>', ''),
        style('paragraph', 'EndText', 'endnote text', '<w:basedOn w:val="Normal"/><w:rPr><w:szCs w:val="20"/></w:rPr>', ''),
        style('character', 'EndRef', 'endnote reference', '<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>', ''),
        style('character', *EMPH, '<w:rPr><w:color w:val="806000"/></w:rPr>'),
    ]
    for _, (pid, pname), (rid, rname), color in KINDS.values():
        if pid != 'FootText':
            out.append(style('paragraph', pid, pname, '<w:basedOn w:val="FootText"/>'))
        if rid != 'RefPlain':
            out.append(style('character', rid, rname, f'<w:basedOn w:val="RefPlain"/><w:rPr><w:color w:val="{color}"/></w:rPr>'))
    out += [style('character', sid, name, '<w:rPr><w:color w:val="9E2A1F"/></w:rPr>') for sid, name in INNER.values()]
    fonts = '<w:rFonts w:ascii="David" w:hAnsi="David" w:cs="David"/><w:sz w:val="24"/><w:szCs w:val="24"/>'
    return f'<w:styles {NS}><w:docDefaults><w:rPrDefault><w:rPr>{fonts}</w:rPr></w:rPrDefault></w:docDefaults>{"".join(out)}</w:styles>'


def run(text, props=''):
    return f'<w:r><w:rPr>{props}<w:rtl/></w:rPr><w:t xml:space="preserve">{escape(text)}</w:t></w:r>'


class Doc:
    """מסמך אחד: הגוף, ההערות, ומה שצריך לצאת מהן"""

    def __init__(self, seed, about):
        self.rnd = random.Random(seed)
        self.about, self.body, self.foot, self.end, self.paras, self.notes = about, [], [], [], [], []
        self.record = None

    def words(self, n):
        return ' '.join(self.rnd.choice(WORDS) for _ in range(n))

    def note(self, kind, inner=None, emph=False, color=None, more=False):
        """color – צבע ישיר על הציון, מעל הסגנון; more – פסקה שנייה בהערה"""
        system, (pid, pname), (rid, rname), own = KINDS[kind]
        nid = len(self.foot) + 1
        pieces = [(self.words(5), '')]
        if emph:
            pieces += [(' ' + self.words(1), f'<w:rStyle w:val="{EMPH[0]}"/>')]
        if inner:
            pieces += [(' ', ''), (self.words(3), f'<w:rStyle w:val="{INNER[inner][0]}"/>'), (' ' + self.words(2), '')]
        inside = [{'system': KINDS[inner][0], 'style': INNER[inner][1], 'text': pieces[-2][0]}] if inner else []
        direct = f'<w:color w:val="{color}"/>' if color else ''
        ref = lambda tag: f'<w:r><w:rPr><w:rStyle w:val="{rid}"/>{direct}<w:rtl/></w:rPr><w:{tag}/></w:r>'
        para = lambda inner: f'<w:p><w:pPr><w:pStyle w:val="{pid}"/><w:bidi/></w:pPr>{inner}</w:p>'
        xml = para(ref('footnoteRef') + run(' ') + ''.join(run(*p) for p in pieces))
        texts = [''.join(t for t, _ in pieces)]
        if more:
            texts.append(self.words(4))
            xml += para(run(texts[1]))
        self.foot.append(f'<w:footnote w:id="{nid}">{xml}</w:footnote>')
        self.notes.append({
            'kind': 'footnote', 'id': nid, 'system': system, 'style': pname, 'refStyle': rname,
            'refColor': color or own, 'paragraphs': texts, 'inner': inside,
        })
        return ref(f'footnoteReference w:id="{nid}"')

    def endnote(self):
        nid, text = len(self.end) + 1, self.words(5)
        ref = lambda tag: f'<w:r><w:rPr><w:rStyle w:val="EndRef"/><w:rtl/></w:rPr><w:{tag}/></w:r>'
        self.end.append(f'<w:endnote w:id="{nid}"><w:p><w:pPr><w:pStyle w:val="EndText"/><w:bidi/></w:pPr>{ref("endnoteRef")}{run(" ")}{run(text)}</w:p></w:endnote>')
        self.notes.append({
            'kind': 'endnote', 'id': nid, 'system': None, 'style': 'endnote text', 'refStyle': 'endnote reference',
            'refColor': None, 'paragraphs': [text], 'inner': [],
        })
        return ref(f'endnoteReference w:id="{nid}"')

    def para(self, *refs):
        """פסקה: מילים, ואחרי כל קטע הערה"""
        parts, plain = [], []
        for ref in [*refs, None]:
            text = (' ' if plain else '') + self.words(6)
            plain.append(text)
            parts.append(run(text) + (ref or ''))
        self.body.append(f'<w:p><w:pPr><w:bidi/></w:pPr>{"".join(parts)}</w:p>')
        self.paras.append(''.join(plain))

    def files(self):
        kinds = ['styles', 'footnotes', 'endnotes']
        rels = ''.join(f'<Relationship Id="rId{i}" Type="{REL}/{k}" Target="{k}.xml"/>' for i, k in enumerate(kinds, 1))
        types = ''.join(f'<Override PartName="/word/{k}.xml" ContentType="{WML}{k}+xml"/>' for k in kinds)
        custom = {}
        if self.record is not None:
            rels += f'<Relationship Id="rId4" Type="{REL}/customXml" Target="../customXml/item1.xml"/>'
            types += '<Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/>'
            custom = {
                'customXml/item1.xml': f'<layout xmlns="{LAYOUT}">{escape(self.record)}</layout>',
                'customXml/itemProps1.xml': f'<ds:datastoreItem ds:itemID="{{5A0C1D2E-3F40-4152-8364-758697A8B9CA}}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="{LAYOUT}"/></ds:schemaRefs></ds:datastoreItem>',
                'customXml/_rels/item1.xml.rels': f'<Relationships xmlns="{PKG}/relationships"><Relationship Id="rId1" Type="{REL}/customXmlProps" Target="itemProps1.xml"/></Relationships>',
            }
        sep = lambda t: ''.join(f'<w:{t} w:type="{k}" w:id="{i}"><w:p><w:r><w:{k}/></w:r></w:p></w:{t}>' for i, k in ((-1, 'separator'), (0, 'continuationSeparator')))
        page = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/><w:bidi/></w:sectPr>'
        return {
            '[Content_Types].xml': f'<Types xmlns="{PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="{WML}document.main+xml"/>{types}</Types>',
            '_rels/.rels': f'<Relationships xmlns="{PKG}/relationships"><Relationship Id="rId1" Type="{REL}/officeDocument" Target="word/document.xml"/></Relationships>',
            'word/_rels/document.xml.rels': f'<Relationships xmlns="{PKG}/relationships">{rels}</Relationships>',
            'word/document.xml': f'<w:document {NS}><w:body>{"".join(self.body)}{page}</w:body></w:document>',
            'word/styles.xml': styles(),
            'word/footnotes.xml': f'<w:footnotes {NS}>{sep("footnote")}{"".join(self.foot)}</w:footnotes>',
            'word/endnotes.xml': f'<w:endnotes {NS}>{sep("endnote")}{"".join(self.end)}</w:endnotes>',
            **custom,
        }

    def expected(self):
        systems = list(dict.fromkeys(n['system'] for n in self.notes if n['system']))
        return {'about': self.about, 'body': self.paras, 'systems': systems, 'notes': self.notes, 'layoutRecord': self.record}


foreign = Doc(701, 'שלושה סגנונות הערה זרים והערה רגילה: צבע ציון בסגנון, צבע ישיר על הציון, סגנון תו בתוך הערה, והערה של שתי פסקאות')
foreign.para(foreign.note('foreignA'), foreign.note('foreignB', emph=True))
foreign.para(foreign.note('foreignC'), foreign.note('plain'))
foreign.para(foreign.note('foreignA', more=True), foreign.note('foreignB', color='00B050'))
foreign.para()

ours = Doc(702, 'הסגנונות "רושם – …" ו"כתביא – …", הערות רגילות והערת סיום')
ours.para(ours.note('roshem'), ours.note('ktavya'))
ours.para(ours.note('plain'), ours.endnote())
ours.para(ours.note('ktavya', more=True), ours.note('roshem'))

inner = Doc(703, 'הערה פנימית: קטע בתוך הערה, בסגנון התו "רושם בתוך הערה – <מערכת>"')
inner.para(inner.note('roshem', inner='plain'), inner.note('plain', inner='roshem'))
inner.para(inner.note('foreignA', inner='roshem'), inner.note('roshem'))

layout = Doc(704, 'רשומת עימוד עם שדות מוכרים, שדה לא מוכר (future) וערך שאינו במפרט (deco), לצד סגנון זר, "רושם – …" ו"כתביא – …"')
layout.para(layout.note('roshem'), layout.note('foreignA'), layout.note('ktavya'))
layout.para(layout.note('plain'), layout.note('foreignA'))
layout.record = json.dumps(
    {'v': 4, 'template': 'regular', 'margin': 18, 'cols': 1, 'deco': 'לא מוכר', 'systems': {'regular|הערות אלון': {'place': 'end'}},
     'future': {'a': [1, 2], 'b': 'ענן & "קשת" <נחל>'}},
    ensure_ascii=False, separators=(',', ':'))

DOCS = {'notes-foreign.docx': foreign, 'notes-own.docx': ours, 'notes-inner.docx': inner, 'notes-layout.docx': layout}
os.makedirs(OUT, exist_ok=True)
for name, doc in DOCS.items():
    with zipfile.ZipFile(os.path.join(OUT, name), 'w', zipfile.ZIP_STORED) as z:
        for part, xml in doc.files().items():
            info = zipfile.ZipInfo(part, (2027, 1, 1, 0, 0, 0))
            info.create_system = 0  # אותם בתים בכל מערכת הפעלה
            z.writestr(info, (HEAD + xml).encode())
RULES = [
    'body – הטקסט של כל פסקה בגוף, בלי ההערות. paragraphs – הטקסט של כל פסקה בהערה, בלי הציון והרווח שאחריו.',
    'system – המערכת של ההערה: סגנון פסקת ההערה, ואם הוא הרגיל של Word – סגנון הציון; "רושם – " ו"כתביא – " יורדים מהשם. null – הערת סיום.',
    'systems – המערכות לפי סדר ההופעה בטקסט.',
    'inner – קטע בתוך ההערה שסגנון התו שלו הוא "רושם בתוך הערה – <מערכת>". הטקסט שלו נכלל גם ב־paragraphs.',
    'refColor – הצבע של הציון, מהסגנון או ישירות; null – בלי צבע.',
    'פתיחה ושמירה בלי עריכה, וגם עריכה במקום אחר במסמך, משאירות את style, refStyle, refColor, inner ו־layoutRecord כמו שהם.',
    'layoutRecord – הטקסט המדויק של הרשומה urn:roshem:layout; null – אין רשומה, ואסור שתיווצר בלי בחירה של המשתמש.',
]
with open(os.path.join(OUT, 'note-docs.json'), 'w', encoding='utf-8', newline='\n') as f:
    json.dump({'about': 'התוצאות הצפויות של מסמכי הבדיקה, לשלוש התוכנות. נוצר ב־tests/tools/shared-docs.py', 'rules': RULES, 'docs': {n: d.expected() for n, d in DOCS.items()}}, f, ensure_ascii=False, indent=1)
    f.write('\n')
