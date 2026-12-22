// ייבוא Word: הזחות מקובץ שיצא מגרסה קודמת (em = 12 נקודות) נשארות כמו שהיו, בלי גודל גופן קבוע לפסקה;
// בייצוא החדש (indentUnit=size) ההזחה חוזרת בדיוק; הצללה לבנה (רקע הדף) לא נקראת כהצללה, וצבע אחר כן.
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx.js')
const N = schema.nodes
const P = (t, a = {}) => N.paragraph.create({ id: newId(), ...a }, schema.text(t))
const doc = N.doc.create(null, [
  P('הזחה', { indent: 2 }),
  P('הזחה מהסוף', { indentEnd: 1.5 }),
  P('לבן', { shade: '#ffffff' }),
  P('צבע', { shade: '#ffeecc' })
])
const meta = example('writing').meta
const bytes = new Uint8Array(await exportDOCX(doc, meta, {}).blob.arrayBuffer())
const dump = async b => {
  const r = await readDocx(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
  const out = []
  r.doc.forEach(n => out.push([n.attrs.indent, n.attrs.indentEnd, n.attrs.size ?? null, n.attrs.shade ?? null]))
  return out
}
const o = {}
o.current = await dump(bytes)
// קובץ כמו שגרסה קודמת כתבה: בלי הסימון, וההזחה לפי 12 נקודות
const read = zipParts(bytes.buffer)
const text = async name => new TextDecoder().decode(await read(name, true))
const files = {}
for (const name of read.names()) files[name] = await read(name, true)
const size = meta.styles.para[meta.settings.defaultStyle]?.size || 12
const twips = Math.round(2 * size * 20)
const item = await text('customXml/item1.xml')
o.markerWritten = /indentUnit/.test(item)
files['customXml/item1.xml'] = strToU8(
  item.replace(/&quot;indentUnit&quot;:&quot;size&quot;,|"indentUnit":"size",/, '')
)
files['word/document.xml'] = strToU8((await text('word/document.xml')).replace(`w:start="${twips}"`, 'w:start="480"'))
o.old = await dump(zipSync(files))
o.ok =
  o.markerWritten &&
  o.current[0][0] === 2 &&
  o.current[1][1] === 1.5 &&
  o.old[0][0] === 2 &&
  o.current.every(r => r[2] === null) &&
  o.old.every(r => r[2] === null) &&
  o.current[2][3] === null &&
  o.current[3][3] === '#ffeecc'
return o
