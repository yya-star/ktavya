// מפרידים ב־Word: קו הוא גבול של פסקה, עיטור הוא ציור, הכיתוב הוא טקסט, והקובץ חוזר לרושם כמו שהיה – גם אחרי עריכה
const { zipSync, strToU8 } = await import('fflate')
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { DIVIDER_LOOKS } = await import('ky/src/doc/dividers.js')
const { ornamentsOf } = await import('ky/src/shared/ornaments/registry.js')
const { newId } = await import('ky/src/util.js')
const o = {}
const meta = PL.applyNewDocLayout(M.newDocMeta('מפרידים'))
const P = t => S.nodes.paragraph.create({ id: newId() }, S.text(t))
const D = (kind, a = {}) => S.nodes.divider.create({ id: newId(), kind, ...a })
const files = async buffer => {
  const read = zipParts(buffer),
    out = {}
  for (const k of read.names()) out[k] = new TextDecoder().decode(await read(k, true))
  return out
}
const pack = parts => zipSync(Object.fromEntries(Object.entries(parts).map(([k, x]) => [k, strToU8(x)]))).buffer
const parses = x => !new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror')
const out = async doc => files(await exportDOCX(doc, meta).blob.arrayBuffer())
const BODY = 'word/document.xml'
const dividers = doc => doc.children.filter(n => n.type.name === 'divider')
const look = n => JSON.stringify({ ...n.attrs, id: 0 })
/** איך המפריד כתוב: גבול, ציורים בשורה, ציור מאחורי הטקסט, והטקסט */
const written = xml =>
  [
    xml.includes('<w:pBdr>') && 'קו',
    (xml.match(/<wp:inline/g) || []).length + ' ציורים',
    xml.includes('behindDoc="1"') && 'מאחור',
    [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map(m => m[1]).join('|')
  ]
    .filter(Boolean)
    .join(', ')
const paragraphs = xml => (xml.match(/<w:p>.*?<\/w:p>/g) || []).filter(p => p.includes('"_ktdv'))

// ---------- הצורות הוותיקות, ודוגמה מכל סוג חדש ----------
const kinds = [
  ...DIVIDER_LOOKS.map(l => l[0]),
  ...['divider-leaf', 'divider-running-wave', 'tail-spray', 'head-crown', 'medallion-pearls', 'medallion-cartouche']
]
for (const kind of kinds) {
  const doc = S.nodes.doc.create(null, [P('א'), D(kind), D(kind, { caption: 'סוף' })])
  o[kind] = paragraphs((await out(doc))[BODY]).map(written)
}

// ---------- הכול חוזר ----------
const library = ornamentsOf('divider', 'headpiece', 'tailpiece', 'medallion').map(r => r.id)
const all = [
  ...[...DIVIDER_LOOKS.map(l => l[0]), ...library].flatMap(k => [D(k), D(k, { caption: 'הלכות קריאת שמע' })]),
  D('divider-olive', { color: '#1d4e89', width: 90, scale: 1.4 }),
  D('divider-crown', { under: true, caption: 'מתחת <&> "ציטוט"', color: '#8a1c1c' }),
  D('line', { color: '#8a1c1c', width: 80 }),
  D('leaves', { caption: 'כיתוב ארוך מאוד שממלא את כל השורה '.repeat(4).trim() })
]
{
  const doc = S.nodes.doc.create(null, [P('א'), ...all.flatMap(n => [n, P('טקסט')])]),
    parts = await out(doc),
    back = await readDocx(pack(parts)),
    got = dividers(back.doc),
    ids = [...parts[BODY].matchAll(/(?:docPr|cNvPr) id="(\d+)"/g)].map(m => m[1])
  o.valid = Object.values(parts).every(parses)
  o.broken = /NaN|undefined|Infinity/.test(parts[BODY])
  o.sameIds = ids.length - new Set(ids).size
  o.count = got.length === all.length
  o.changed = all.filter((n, i) => !got[i] || look(got[i]) !== look(n)).map(n => n.attrs.kind)
  o.blocks = back.doc.childCount === doc.childCount
  o.again = (await out(back.doc))[BODY].length === parts[BODY].length
}

// ---------- נערך ב־Word ----------
{
  const doc = S.nodes.doc.create(null, [
      P('א'),
      D('divider-leaf', { caption: 'סימן ראשון' }),
      D('leaves', { caption: 'סימן ראשון' }),
      D('medallion-pearls', { caption: 'סימן ראשון' }),
      D('divider-olive'),
      P('סוף')
    ]),
    parts = await out(doc),
    edit = async change => (await readDocx(pack({ ...parts, [BODY]: change(parts[BODY]) }))).doc.children,
    list = nodes =>
      nodes.map(n => [n.type.name, n.attrs.kind, n.attrs.caption ?? n.textContent].filter(Boolean).join(' '))
  o.renamed = list(await edit(x => x.replaceAll('ראשון', 'שני')))
  // הפסקה הועתקה, הציור נמחק, ונוסף טקסט ליד עיטור בלי כיתוב
  const one = paragraphs(parts[BODY])
  o.copied = list(await edit(x => x.replace(one[0], one[0] + one[0].replace(/<w:bookmark[^>]*>/g, ''))))
  o.undrawn = list(await edit(x => x.replace(one[3], one[3].replace(/<w:drawing>.*?<\/w:drawing>/g, ''))))
  o.typed = list(await edit(x => x.replace(one[3], one[3].replace('</w:p>', '<w:r><w:t>נוסף</w:t></w:r></w:p>'))))
  // תוכנה אחרת מחקה את ההגדרות של רושם: הטקסט נשאר
  const bare = Object.fromEntries(Object.entries(parts).filter(([k]) => !k.startsWith('customXml/')))
  const plain = (await readDocx(pack(bare))).doc
  o.foreign = plain.textBetween(0, plain.content.size, ' | ', ' ')
}

// ---------- הגדרות פגומות ----------
{
  const doc = S.nodes.doc.create(null, [P('א'), D('divider-leaf', { caption: 'א' })]),
    parts = await out(doc),
    item = Object.keys(parts).find(k => /customXml\/item\d*\.xml$/.test(k) && parts[k].includes('divider-leaf')),
    read = async change => dividers((await readDocx(pack({ ...parts, [item]: change(parts[item]) }))).doc).map(look)
  o.metaFound = !!item
  o.wrongKind = item && (await read(x => x.replace('divider-leaf', 'laurel')))
}

// ---------- מפריד חדש במסמך Word ----------
{
  const doc = S.nodes.doc.create(null, [P('שלום'), P('סוף')]),
    blob = exportDOCX(doc, meta).blob,
    tab = await F.openWord(new File([blob], 'a.docx')),
    v = app.view
  v.dispatch(
    v.state.tr.insert(v.state.doc.firstChild.nodeSize, [
      D('divider-leaf', { caption: 'סימן ראשון' }),
      D('medallion-pearls'),
      D('line')
    ])
  )
  const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, tab.wordPkg),
    xml = (await files(bytes.slice().buffer))[BODY],
    ids = [...xml.matchAll(/(?:docPr|cNvPr) id="(\d+)"/g)].map(m => m[1])
  o.word = {
    valid: parses(xml),
    inline: (xml.match(/<wp:inline/g) || []).length,
    line: xml.includes('<w:pBdr>'),
    caption: xml.includes('סימן ראשון'),
    twice: ids.length - new Set(ids).size
  }
}
return o
