// גשר ל־Word – כל מערכת בסגנון משלה, ייבוא חזרה לפי הסגנון, הגדרות כתביא נשמרות בקובץ
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { zipSync, strToU8 } = window.KYDependencies
const strFromU8 = u => new TextDecoder().decode(u)
async function unzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
  let e = u8.length - 22
  while (dv.getUint32(e, true) !== 0x06054b50) e--
  let o = dv.getUint32(e + 16, true)
  const n = dv.getUint16(e + 10, true),
    out = {}
  for (let i = 0; i < n; i++) {
    const m = dv.getUint16(o + 10, true),
      ps = dv.getUint32(o + 20, true),
      nl = dv.getUint16(o + 28, true),
      loc = dv.getUint32(o + 42, true),
      name = strFromU8(u8.subarray(o + 46, o + 46 + nl))
    o += 46 + nl + dv.getUint16(o + 30, true) + dv.getUint16(o + 32, true)
    const st = loc + 30 + dv.getUint16(loc + 26, true) + dv.getUint16(loc + 28, true),
      raw = u8.slice(st, st + ps)
    out[name] =
      m === 0
        ? raw
        : new Uint8Array(
            await new Response(
              new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
            ).arrayBuffer()
          )
  }
  return out
}
const e = example('writing'),
  N = schema.nodes,
  meta = JSON.parse(JSON.stringify(e.meta))
meta.systems.push({ ...meta.systems[0], id: 's7', name: 'רש״י', key: '', color: '#224488' })
meta.layout.page.top = 31
const note = (sys, txt) => N.note.create({ id: newId('n'), sys }, schema.text(txt))
const doc = N.doc.create(null, [
  N.paragraph.create({ id: newId() }, [
    schema.text('א '),
    note('s1', 'ביאור'),
    schema.text(' ב '),
    note('s2', 'הרחבה'),
    schema.text(' ג '),
    note('s3', 'מקור'),
    note('s4', 'שוליים'),
    note('s5', 'סוף'),
    note('s7', 'פירוש רש״י')
  ])
])
const sysOf = d => {
  const a = []
  d.descendants(n => {
    if (n.type.name === 'note') a.push(n.attrs.sys + ':' + n.textContent)
    return true
  })
  return a
}
const modes = Object.fromEntries(meta.systems.map(s => [s.id, 'footnote']))
const { blob } = exportDOCX(doc, meta, { modes, mapFonts: true })
const buf = await blob.arrayBuffer()
const r = await readDocx(buf)
const res = {
  orig: sysOf(doc),
  back: sysOf(r.doc),
  systems: r.systems.map(s => s.id + ':' + s.name),
  metaTop: r.ktMeta?.layout?.page?.top,
  counts: r.counts,
  bySys: r.bySys,
  warnings: r.warnings
}
// כמו קובץ ש־Word שמר מחדש: בלי חלק ההגדרות, מזהי סגנונות אחרים (השמות נשארים), ומערכת חדשה "תוספות" שנוצרה ב־Word
const z = await unzip(new Uint8Array(buf))
delete z['customXml/item1.xml']
delete z['customXml/itemProps1.xml']
delete z['customXml/_rels/item1.xml.rels']
let st = strFromU8(z['word/styles.xml']),
  fn = strFromU8(z['word/footnotes.xml']),
  dx = strFromU8(z['word/document.xml'])
let i = 0
for (const m of [...st.matchAll(/w:styleId="(Ktavya\w+)"/g)]) {
  const nid = 'a' + ++i
  st = st.split('"' + m[1] + '"').join('"' + nid + '"')
  fn = fn.split('"' + m[1] + '"').join('"' + nid + '"')
  dx = dx.split('"' + m[1] + '"').join('"' + nid + '"')
}
st = st.replace(
  '</w:styles>',
  '<w:style w:type="paragraph" w:styleId="a99"><w:name w:val="כתביא – תוספות"/><w:basedOn w:val="FootnoteText"/></w:style></w:styles>'
)
fn = fn.replace(/(<w:footnote w:id="6"><w:p><w:pPr><w:pStyle w:val=")[^"]+/, '$1a99')
z['word/styles.xml'] = strToU8(st)
z['word/footnotes.xml'] = strToU8(fn)
z['word/document.xml'] = strToU8(dx)
const r2 = await readDocx(zipSync(z).buffer)
res.wordSaved = {
  back: sysOf(r2.doc),
  systems: r2.systems.map(s => s.id + ':' + s.name),
  meta: !!r2.ktMeta,
  warnings: r2.warnings
}
// קובץ Word רגיל בלי סגנונות כתביא – כמו קודם (s4/s5)
const plain = exportDOCX(doc, { ...meta, systems: meta.systems }, { modes: { s1: 'footnote', s5: 'endnote' } })
const pz = await unzip(new Uint8Array(await plain.blob.arrayBuffer()))
pz['word/footnotes.xml'] = strToU8(strFromU8(pz['word/footnotes.xml']).replace(/KtavyaNote_\w+/g, 'FootnoteText'))
pz['word/endnotes.xml'] = strToU8(strFromU8(pz['word/endnotes.xml']).replace(/KtavyaNote_\w+/g, 'EndnoteText'))
pz['word/document.xml'] = strToU8(strFromU8(pz['word/document.xml']).replace(/KtavyaRef_\w+/g, 'FootnoteReference'))
delete pz['customXml/item1.xml']
const r3 = await readDocx(zipSync(pz).buffer)
res.plain = sysOf(r3.doc)
window.__wb = btoa(Array.from(new Uint8Array(buf), c => String.fromCharCode(c)).join(''))

return res
