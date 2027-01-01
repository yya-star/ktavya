// ייצוא ל־Word בלי לבחור דבר: כל סוגי ההערות שבעמוד הם הערות שוליים ומה שבסוף החיבור הערות סיום, לכל סוג סגנון "רושם – …"
// וציון בצבע שלו. הגופן והגודל בסגנון ולא בטקסט, והקובץ חוזר לרושם עם אותם סוגים.
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { setPlace } = await import('ky/src/doc/notenumbers.js')
const o = {}
const meta = newDocMeta('הערות')
Object.assign(meta.styles.para.note, { font: 'David Libre', size: 9 })
const kinds = meta.systems.map(s => s.id)
const note = (sys, n, marks) =>
  S.nodes.note.create({ sys, id: 'n' + sys + n }, [S.text('ביאור '), S.text('מודגש', marks), S.text(' ' + sys)])
const para = n =>
  S.nodes.paragraph.create(
    null,
    kinds.flatMap(sys => [S.text('מילה ' + n + ' '), note(sys, n, [S.marks.bold.create()])])
  )
const doc = S.nodes.doc.create(null, [para(1), para(2)])
const count = (d, out = {}) => {
  d.descendants(n => void (n.type.name === 'note' && (out[n.attrs.sys] = (out[n.attrs.sys] || 0) + 1)))
  return JSON.stringify(out)
}
const look = async meta => {
  const { blob } = exportDOCX(doc, meta),
    bytes = new Uint8Array(await blob.arrayBuffer()),
    read = zipParts(bytes.slice().buffer),
    part = name => texts[name],
    texts = {},
    kindsIn = xml => [...xml.matchAll(/<w:pStyle w:val="KtavyaNote_(\w+)"\/>/g)].map(m => m[1]).join(),
    back = await readDocx(bytes.slice().buffer)
  for (const name of ['styles', 'footnotes', 'endnotes', 'document'])
    texts[name] = new TextDecoder().decode(await read(`word/${name}.xml`, true))
  return {
    styles: part('styles'),
    notes: part('footnotes'),
    body: part('document'),
    foot: kindsIn(part('footnotes')),
    end: kindsIn(part('endnotes')),
    back
  }
}
const plain = await look(meta)
o.foot = plain.foot
o.end = plain.end
o.nothingInBrackets = !plain.body.includes('ביאור')
// הסגנונות: שם, גופן, גודל וצבע הציון
const styles = new DOMParser().parseFromString(plain.styles, 'application/xml'),
  W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  val = (el, tag, at = 'val') => el?.getElementsByTagNameNS(W, tag)[0]?.getAttributeNS(W, at) || '',
  style = id => [...styles.getElementsByTagNameNS(W, 'style')].find(s => s.getAttributeNS(W, 'styleId') === id)
o.styles = meta.systems.map(s => {
  const text = style('KtavyaNote_' + s.id),
    mark = style('KtavyaRef_' + s.id)
  return (
    val(text, 'name') === 'רושם – ' + s.name &&
    val(mark, 'name') === 'רושם – ' + s.name + ' – ציון' &&
    val(mark, 'color').toLowerCase() === s.color.slice(1) &&
    [val(text, 'rFonts', 'cs'), val(text, 'szCs')].join()
  )
})
o.textUnformatted = !/<w:rFonts|<w:sz/.test(plain.notes)
o.boldKept = plain.notes.includes('<w:b/>')
// הלוך וחזור
o.back = count(plain.back.doc) === count(doc)
o.sameDoc = plain.back.doc.firstChild.textContent === doc.firstChild.textContent
// סוג שהועבר לסוף החיבור
setPlace(
  meta,
  meta.systems.find(s => s.id === 's2'),
  'end'
)
const moved = await look(meta)
o.movedFoot = moved.foot
o.movedEnd = moved.end
o.movedBack = count(moved.back.doc) === count(doc)
return o
