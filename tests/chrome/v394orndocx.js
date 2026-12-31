// דפי שער ומסגרות מעוטרות ב־Word: מקטע לכל שער, ציור מאחורי הטקסט, המספור נמשך, והקובץ חוזר לרושם כמו שהיה
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { metaFromDocx } = await import('ky/src/io/fileops.js')
const { decorOf, BORDER } = await import('ky/src/doc/pagedecor.js')
const M = await import('ky/src/doc/model.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const o = {}
const P = (t, a = {}) => S.nodes.paragraph.create({ id: newId(), ...a }, t ? S.text(t) : null)
const L = (t, size, a = {}) => P(t, { align: 'center', size, spaceAfter: 12, ...a })
const title = (look, art = null, lines = [L('ספר', 15), L('שם הספר', 38), L('המחבר', 18)]) =>
  S.nodes.title_page.create({ id: newId(), look, art }, lines)
const text = n => P('טקסט הגוף של החיבור. '.repeat(n))
const brk = (a = {}) => S.nodes.section_break.create({ id: newId(), start: 'page', ...a })
const base = PL.applyNewDocLayout(M.newDocMeta('שערים'))
const make = (change = () => {}) => {
  const meta = structuredClone(base)
  change(meta)
  return meta
}
const files = async blob => {
  const read = zipParts(await blob.arrayBuffer()),
    out = {}
  for (const k of read.names()) out[k] = new TextDecoder().decode(await read(k, true))
  return out
}
const pack = parts => zipSync(Object.fromEntries(Object.entries(parts).map(([k, x]) => [k, strToU8(x)]))).buffer
const wellFormed = parts =>
  Object.values(parts).every(x => !new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror'))
// מה שרואים: סוג, צורה, עיטור והטקסט עם הגודל שלו
const sorted = art => art && Object.fromEntries(Object.entries(art).sort())
const shape = doc =>
  doc.children.map(n =>
    n.type.name === 'title_page'
      ? [
          n.attrs.look,
          sorted(n.attrs.art),
          n.children.map(p => [p.textContent, p.attrs.size, p.attrs.spaceAfter, p.attrs.edges, p.attrs.align])
        ]
      : n.type.name === 'section_break'
        ? ['§' + n.attrs.start, n.attrs.pnStart, n.attrs.w, n.attrs.cols || 1]
        : [n.type.name, n.textContent.length]
  )
const sections = xml =>
  (xml.match(/<w:sectPr>.*?<\/w:sectPr>/g) || []).map(s =>
    [
      /w:type w:val="(\w+)/.exec(s)?.[1] || 'page',
      /vAlign w:val="(\w+)/.exec(s)?.[1] || '-',
      /pgNumType[^>]*w:start="(\d+)/.exec(s)?.[1] || '',
      s.includes('titlePg') ? 'first' : ''
    ].join(' ')
  )
const all = ['frame', 'gate', 'full', 'dedication', 'memorial', 'section', 'plain', 'blank']
const cases = {
  looks: [[...all.map(k => title(k)), text(9)]],
  arts: [
    [
      title('frame', { frame: 'laurel', head: 'head-crown', tail: 'tail-spray', color: '#1d4e89' }),
      text(5),
      title('gate', { frame: 'gate-twisted', place: 'top' }),
      title('plain', { frame: 'corner-scroll', place: 'spread', size: 30 }),
      text(5)
    ]
  ],
  // שער בסוף, שער אחרי מעבר מקטע ולפניו, ומספור שמתחיל מחדש בשער
  breaks: [
    [
      text(5),
      brk({ pnStart: 7, w: 297, h: 210 }),
      title('gate'),
      text(5),
      brk({ cols: 2 }),
      text(5),
      title('plain'),
      brk(),
      text(3)
    ]
  ],
  last: [[text(5), title('memorial')]],
  only: [[title('frame')]],
  // ראש שונה לעמוד ראשון, וזוגי ואי־זוגי
  heads: [
    [title('frame'), text(5), title('plain'), text(5)],
    m => Object.assign(m.layout.page, { header: true, hdrFirst: true, hdrDiffOddEven: true, hdrOdd: 'א', hdrEven: 'ב' })
  ]
}
for (const [name, [kids, change]] of Object.entries(cases)) {
  const doc = S.nodes.doc.create(null, kids),
    meta = make(change),
    { blob } = exportDOCX(doc, meta),
    parts = await files(blob),
    xml = parts['word/document.xml'],
    back = await readDocx(await blob.arrayBuffer()),
    again = await files(exportDOCX(back.doc, metaFromDocx('א', back)).blob),
    [was, now] = [doc, back.doc].map(d => JSON.stringify(shape(d)))
  o[name] = {
    ok: wellFormed(parts),
    sections: sections(xml),
    drawings: (xml.match(/<w:drawing>/g) || []).length,
    behind: (xml.match(/behindDoc="1"/g) || []).length,
    same: was === now || [was, now],
    warnings: back.warnings,
    // ייצוא נוסף של מה שנקרא: אותם מקטעים ואותם ציורים
    stable: JSON.stringify(sections(again['word/document.xml'])) === JSON.stringify(sections(xml)),
    page: JSON.stringify(metaFromDocx('א', back).layout.page) === JSON.stringify(meta.layout.page)
  }
}

// ---------- הטקסט נערך ב־Word ----------
{
  const doc = S.nodes.doc.create(null, [title('frame', { frame: 'vine' }), text(3)]),
    parts = await files(exportDOCX(doc, make()).blob),
    x = parts['word/document.xml'],
    extra = '<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr><w:r><w:t>שורה חדשה</w:t></w:r></w:p>'
  const cut = x.indexOf('שם הספר'),
    end = x.indexOf('</w:p>', cut) + 6
  const back = await readDocx(pack({ ...parts, 'word/document.xml': x.slice(0, end) + extra + x.slice(end) }))
  o.edited = [back.doc.childCount, back.doc.firstChild.attrs.art, back.doc.firstChild.children.map(p => p.textContent)]
  // השער נמחק, והמקטע שלו עם העוגן
  const first = x.indexOf('</w:sectPr>'),
    gone = x.slice(0, x.indexOf('<w:body>') + 8) + x.slice(x.indexOf('</w:p>', first) + 6)
  o.deleted = (await readDocx(pack({ ...parts, 'word/document.xml': gone }))).doc.children.map(n => n.type.name)
  // הקובץ עבר דרך תוכנה שמחקה את ההגדרות של רושם: הטקסט נשאר, והציור לא נהפך לטקסט
  const bare = Object.fromEntries(Object.entries(parts).filter(([k]) => !k.startsWith('customXml/')))
  o.foreign = (await readDocx(pack(bare))).doc.textContent.replace(/(טקסט הגוף של החיבור\. )+/, '…')
}

// ---------- מסגרת מעוטרת לעמודים: ציור בכותרות ----------
for (const [name, border, change] of [
  ['all', { style: 'vine', width: 15 }],
  [
    'text',
    { style: 'flowers', width: 12, from: 'text', dist: { t: 4, r: 4, b: 4, l: 4 } },
    m => (m.layout.page.mirror = true)
  ],
  ['notFirst', { style: 'diamonds', width: 10, on: 'notFirst' }],
  ['first', { style: 'meander', width: 10, on: 'first' }]
]) {
  const doc = S.nodes.doc.create(null, [title('plain'), text(90), text(90)]),
    meta = make(change)
  meta.settings.decor = { border: { ...BORDER, ...border } }
  const { blob } = exportDOCX(doc, meta),
    parts = await files(blob),
    rels = parts['word/_rels/document.xml.rels'],
    file = rid => new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"`).exec(rels)?.[1]
  o['border_' + name] = {
    ok: wellFormed(parts),
    lines: /<w:pgBorders/.test(parts['word/document.xml']),
    // לכל מקטע, באיזו כותרת יש ציור
    drawn: (parts['word/document.xml'].match(/<w:sectPr>.*?<\/w:sectPr>/g) || []).map(s =>
      [...s.matchAll(/<w:headerReference w:type="(\w+)" r:id="(\w+)"/g)]
        .map(([, type, rid]) => type + ':' + /behindDoc="1"/.test(parts['word/' + file(rid)] || ''))
        .concat(s.includes('titlePg') ? 'titlePg' : [])
        .join(' ')
    ),
    back:
      JSON.stringify(decorOf(metaFromDocx('א', await readDocx(await blob.arrayBuffer())))) ===
      JSON.stringify(decorOf(meta))
  }
}

// ---------- כל סוגי הציורים בקובץ אחד: לכל ציור ולכל צורה מספר משלהם ----------
{
  const heading = deco => S.nodes.heading.create({ id: newId(), level: 1, deco }, S.text('סימן')),
    rule = kind => S.nodes.divider.create({ id: newId(), kind, caption: 'סוף' }),
    looks = ['crown', 'curls', 'garland'].map(heading),
    rules = ['divider-leaf', 'tail-spray', 'label'].map(rule),
    meta = make()
  meta.settings.decor = { border: { ...BORDER, style: 'vine', width: 15 } }
  const { blob } = exportDOCX(S.nodes.doc.create(null, [title('plain'), ...looks, ...rules, text(90)]), meta),
    parts = await files(blob),
    ids = Object.entries(parts)
      .filter(([name]) => /^word\/\w+\.xml$/.test(name))
      .flatMap(([, xml]) => [...xml.matchAll(/<(?:wp:docPr|wps:cNvPr) id="(\d+)"/g)].map(m => m[1]))
  o.ids = [ids.length > 20, new Set(ids).size === ids.length, wellFormed(parts)]
}
return o
