// כותרות מעוטרות ואותיות פתיחה במסגרת ב־Word: הפסקה נשארת Heading עם הטקסט שלה בלבד, העיטור גבול, הצללה או ציור מאחורי
// הטקסט, והקובץ חוזר לרושם כמו שהיה. מה ששונה ב־Word גובר
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { metaFromDocx } = await import('ky/src/io/fileops.js')
const { CAP_LOOKS } = await import('ky/src/shared/ornaments/data/caps.js')
const M = await import('ky/src/doc/model.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const o = {}
const H = (deco, t = 'סימן א', a = {}) =>
  S.nodes.heading.create({ id: newId(), level: 2, deco, numbered: false, ...a }, S.text(t))
const P = (a = {}, t = 'שמע טקסט הגוף של החיבור. '.repeat(9)) =>
  S.nodes.paragraph.create({ id: newId(), ...a }, S.text(t))
const base = PL.applyNewDocLayout(M.newDocMeta('כותרות'))
const files = async blob => {
  const read = zipParts(await blob.arrayBuffer()),
    out = {}
  for (const k of read.names()) out[k] = new TextDecoder().decode(await read(k, true))
  return out
}
const pack = parts => zipSync(Object.fromEntries(Object.entries(parts).map(([k, x]) => [k, strToU8(x)]))).buffer
const KEYS = [
  'deco',
  'indent',
  'indentEnd',
  'lineExact',
  'lineHeight',
  'edges',
  'border',
  'shade',
  'capLook',
  'dropcap'
]
const look = d =>
  d.children.map(n => [
    n.type.name,
    n.textContent,
    ...KEYS.map(k => n.attrs[k] ?? null),
    n.children.map(c => c.marks.map(m => m.type.name).join())
  ])
const paras = xml => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  o.ok = (o.ok ?? true) && !doc.querySelector('parsererror')
  return [...doc.getElementsByTagName('w:p')]
}

// ---------- כל הצורות ----------
const decos = Object.keys(M.HEADING_DECOS).filter(d => d !== 'plain'),
  doc = S.nodes.doc.create(null, [
    ...decos.flatMap(d => [H(d), P()]),
    H('cartouche', 'כותרת ארוכה מאוד '.repeat(8).trim())
  ]),
  parts = await files(exportDOCX(doc, base).blob),
  xml = parts['word/document.xml'],
  heads = paras(xml).filter(p => p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') === 'Heading2')
o.kinds = Object.fromEntries(
  decos.map((d, i) => {
    const p = heads[i],
      own = [...p.getElementsByTagName('w:t')].map(t => t.textContent).join('')
    return [
      d,
      [
        own === 'סימן א' || own,
        p.getElementsByTagName('w:drawing').length,
        [...(p.getElementsByTagName('w:pBdr')[0]?.children || [])].map(b => b.localName).join('+'),
        p.getElementsByTagName('w:shd').length
      ].join()
    ]
  })
)
const back = await readDocx(pack(parts))
o.same =
  JSON.stringify(look(doc)) === JSON.stringify(look(back.doc)) || [look(doc), look(back.doc)].map(l => l.slice(0, 3))
o.warnings = back.warnings
const again = await files(exportDOCX(back.doc, metaFromDocx('א', back)).blob)
o.stable = again['word/document.xml'].match(/<w:drawing>/g).length === xml.match(/<w:drawing>/g).length
// מספרי הציורים לא חוזרים
const ids = [...xml.matchAll(/<(?:wp:docPr|wps:cNvPr) id="(\d+)"/g)].map(m => m[1])
o.ids = new Set(ids).size === ids.length

// ---------- עיטור של הסגנון, וכותרת פשוטה בתוכו ----------
{
  const meta = structuredClone(base)
  meta.styles.heading[2].deco = 'crown'
  const d = S.nodes.doc.create(null, [H(null), H('plain'), H('frame', 'סימן ב', { spaceBefore: 9, indent: 2 })]),
    b = await readDocx(await exportDOCX(d, meta).blob.arrayBuffer())
  o.style = [
    b.doc.children.map(n => [n.attrs.deco, n.attrs.spaceBefore, n.attrs.indent]),
    metaFromDocx('א', b).styles.heading[2].deco
  ]
}

// ---------- אותיות פתיחה ----------
{
  const d = S.nodes.doc.create(null, [
      ...CAP_LOOKS.map((l, i) => P({ dropcap: [true, 2, 4][i % 3], capLook: l.id })),
      P({ dropcap: 2 })
    ]),
    x = await files(exportDOCX(d, base).blob),
    list = paras(x['word/document.xml']).filter(p => p.getElementsByTagName('w:framePr').length),
    b = await readDocx(pack(x))
  o.caps = list.map(p =>
    [p.textContent, p.getElementsByTagName('w:pBdr').length, p.getElementsByTagName('w:shd').length].join()
  )
  o.capsSame = JSON.stringify(look(d)) === JSON.stringify(look(b.doc)) || look(b.doc).slice(0, 2)
}

// ---------- הקובץ נערך ב־Word ----------
{
  const d = S.nodes.doc.create(null, [H('cartouche'), H('underline')]),
    x = await files(exportDOCX(d, base).blob),
    changed = x['word/document.xml']
      .replace('סימן א', 'סימן שהשתנה')
      .replace(/w:start="\d+" w:end="\d+"/, 'w:start="2000" w:end="2000"')
      .replace(/<w:bottom w:val="double"/, '<w:bottom w:val="dotted"'),
    b = await readDocx(pack({ ...x, 'word/document.xml': changed })),
    [first, second] = b.doc.children
  o.edited = [
    first.textContent,
    first.attrs.deco,
    first.attrs.indent > 3,
    first.attrs.lineExact,
    second.attrs.deco,
    /dotted/.test(second.attrs.edges)
  ]
  const bare = Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith('customXml/')))
  o.foreign = (await readDocx(pack(bare))).doc.children.map(n => n.type.name + ' ' + n.textContent)
}
return o
