# מסמך Word קטן לבדיקת v452: שתי נוסחאות של מילים בעברית, ונוסחה ארוכה מהשורה. python make_formula_words.py
import pathlib
import zipfile

from make_formulas import FILES, PAGE, LINES, M, W, r, text

LONG = dict(LINES)['ארוכה']
body = ''.join(f'<w:p><m:oMath>{r(s)}</m:oMath></w:p>' for s in ('אאאאל', 'אאאא ל'))
body += f'<w:p><w:pPr><w:bidi/></w:pPr>{text("ארוכה ")}<m:oMath>{LONG}</m:oMath>{text(" סוף")}</w:p>'
FILES['word/document.xml'] = f'<w:document xmlns:w="{W}" xmlns:m="{M}"><w:body>{body}{PAGE}</w:body></w:document>'
with zipfile.ZipFile(pathlib.Path(__file__).with_name('formula-words.docx'), 'w', zipfile.ZIP_DEFLATED) as z:
    for name, content in FILES.items():
        z.writestr(zipfile.ZipInfo(name), content, zipfile.ZIP_DEFLATED)
