// קובץ Word דו־שכבתי: עיצוב פסקה בלי מקבילה ב־Word נשמר כרמז (סימנייה נסתרת + חלק נסתר) וחוזר בקריאה.
// עריכה כמו ב־Word: פסקה שנמחקה לא מעבירה את הרמז שלה לשכנה; הזחה שהשתנתה ב־Word גוברת; מילה שנוספה לא מאבדת את הרמז
const { schema: S } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { newId } = await import('ky/src/util.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { zipParts } = await import('ky/src/io/docx.js')
const { zipSync, strToU8 } = await import('fflate')
const { docxRoundTrip } = await import('ky/src/io/export/roundtrip.js')
const { docxRisks } = await import('ky/src/io/export/docxwarn.js')
const meta = newDocMeta('ניסוי')
const P = (attrs, text) => S.nodes.paragraph.create({ id: newId(), ...attrs }, [S.text(text)])
const doc = S.nodes.doc.create(null, [
  P({ indent2: true, lastCenter: true }, 'ראשונה עם הזחת שורה שנייה ושורה אחרונה במרכז'),
  P({ ending: 'goblet' }, 'שנייה בצורת כוס'),
  P({}, 'שלישית רגילה'),
  P({ lastCenter: true }, 'רביעית שתימחק'),
  P({ indent2: true }, 'חמישית שההזחה שלה תשתנה'),
  P({ indent2: true }, 'שישית שרק ההזחה מההתחלה שלה תשתנה')
])
const look = n => ({
  i2: n.attrs.indent2,
  lc: n.attrs.lastCenter,
  end: n.attrs.ending,
  fi: n.attrs.firstIndent,
  ind: n.attrs.indent
})
const o = {}
const { blob } = exportDOCX(doc, meta, {})
const bytes = new Uint8Array(await blob.arrayBuffer())
const read = zipParts(bytes.buffer)
const files = {}
for (const name of read.names()) if (!name.endsWith('/')) files[name] = await read(name, true)
const xml = new TextDecoder().decode(files['word/document.xml'])
o.marks = (xml.match(/w:name="_kth\d+"/g) || []).length
o.hangInWord = /<w:ind w:start="(\d+)" w:hanging="\1"\/>/.test(xml)
o.part = Object.keys(files).includes('customXml/item2.xml')
const back = (await readDocx(bytes.buffer)).doc
o.back = []
back.forEach(n => o.back.push(look(n)))
o.roundTrip = (await docxRoundTrip(doc, meta, {})).ok
o.notice = docxRisks(doc, meta, {}).some(t => t.includes('בקירוב'))
// עריכה כמו ב־Word
let ed = xml.replace(/<w:p>(?:(?!<w:p>).)*?רביעית(?:(?!<w:p>).)*?<\/w:p>/s, '')
ed = ed.replace(/(<w:p>(?:(?!<w:p>).)*?w:hanging=")(\d+)("(?:(?!<w:p>).)*?חמישית)/s, (m, a, v, b) => a + (+v + 300) + b)
ed = ed.replace(
  /(<w:p>(?:(?!<w:p>).)*?<w:ind w:start=")(\d+)("(?:(?!<w:p>).)*?שישית)/s,
  (m, a, v, b) => a + (+v + 480) + b
)
ed = ed.replace('ראשונה', 'ראשונה ממש')
files['word/document.xml'] = strToU8(ed)
const edited = (await readDocx(zipSync(files).buffer)).doc
o.edited = []
edited.forEach(n => o.edited.push({ word: n.textContent.split(' ')[0], ...look(n) }))
return o
