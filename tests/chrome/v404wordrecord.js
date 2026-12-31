// רשומת העימוד שבקובץ Word (word/wordlayout/record.js) מול המפרט tests/shared/roshem-layout.json: כל שדה שיש לו מקבילה משנה את
// העימוד, ערך לא תקין ושדה בלי מקבילה מדווחים, התצוגה נפתחת לפי הרשומה, והרשומה עצמה נשארת בקובץ כמו שהייתה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { events } = await import('ky/src/ctx/events.js')
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { LayoutCopy } = await import('ky/src/word/wordlayout/copy.js')
const spec = window.SHARED['roshem-layout.json']
const wait = ms => new Promise(r => setTimeout(r, ms))
const src = Uint8Array.from(atob(window.FIXW['notes4.docx']), c => c.charCodeAt(0))
const partsOf = async bytes => {
  const read = zipParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
    all = {}
  for (const name of read.names()) all[name] = await read(name, true)
  return all
}
const X = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const withRecord = async rec => {
  const files = await partsOf(src)
  files['customXml/item1.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><${spec.element} xmlns="${spec.namespace}">${X(rec)}</${spec.element}>`
  )
  return zipSync(files)
}
const open = async rec => {
  await F.openFile(new File([await withRecord(typeof rec === 'string' ? rec : JSON.stringify(rec))], 'rec.docx'))
  await wait(500)
  return app.tab
}
await open('{}')
const { doc } = app.view.state,
  { meta, wordPkg } = app.tab,
  bytes = await partsOf(Uint8Array.from(atob(wordPkg.b64), c => c.charCodeAt(0)))
const b64 = u8 => btoa(Array.from(u8, c => String.fromCharCode(c)).join(''))
// אותו מסמך עם רשומה אחרת, בלי לפתוח לשונית
const make = async (rec, template = rec.template || 'regular') => {
  const files = { ...bytes }
  files['customXml/item1.xml'] = strToU8(
    `<${spec.element} xmlns="${spec.namespace}">${X(JSON.stringify({ v: spec.version, ...rec }))}</${spec.element}>`
  )
  const pkg = { ...wordPkg, notes: { ...wordPkg.notes }, b64: b64(zipSync(files)) }
  return new LayoutCopy().make({ doc, meta, wordPkg: pkg, template })
}
const plain = {}
const base = async template => (plain[template] ||= JSON.stringify((await make({}, template)).meta))

// לכל שדה שיש לו מקבילה: ערך לדוגמה, ומה שצריך להשתנות איתו
const SAMPLE = {
  template: ['sa'],
  print: [true, { template: 'mb' }],
  paper: ['A5'],
  w: [150, { paper: 'own', h: 220 }],
  h: [220, { paper: 'own', w: 150 }],
  margin: [17],
  top: [11, { margin: 17 }],
  bottom: [12, { margin: 17 }],
  inner: [13, { margin: 17 }],
  outer: [14, { margin: 17 }],
  mirror: [true, { margin: 17 }], // במסמך הבדיקה אין שוליים מראה
  header: ['title'],
  pageNum: ['top-outer'],
  pageNumFmt: ['num'],
  firstDaf: [5, { pageNumFmt: 'daf' }],
  cols: [2],
  colRule: [true],
  headIn: [true],
  alignCols: [false],
  paraNum: ['heb-dot'],
  font: ['David Libre X'],
  size: [15],
  lh: [1.7],
  gap: [9],
  lastCenter: [true],
  noteLh: [1.6],
  rule: ['full'],
  deco: ['frame'],
  heads: [{ 1: { size: 30 } }],
  side: [{ side: 'left' }],
  roles: [{ ext0: { size: 7 } }],
  pages: [{ regular: { order: ['ext0', 'main0'], pairs: [['main0', 'ext0']], sides: {} } }],
  extra: [{ base: 'regular', page: { headerGap: 9 }, body: {}, top: { widows: 3 }, sections: {} }],
  systems: [{ 'regular|סגנון זר ב': { place: 'end' } }]
}
const SYSTEM = {
  mark: ['num'],
  label: ['alpha'],
  reset: ['h1'],
  place: ['margin'],
  show: [false],
  cols: [2],
  runIn: [true],
  font: ['Mekorot'],
  size: [8],
  title: [true],
  ink: [true],
  lead: ['until'],
  rule: ['dots']
}
const out = { noSample: [], unchanged: [], wrongReport: [], badNotReported: [], missingNotReported: [] }
// גם הרשומה שמשווים אליה כוללת את השדות הנלווים
for (const [k, f] of Object.entries(spec.fields)) {
  if (!f.roshem) continue
  if (!SAMPLE[k]) {
    if (k !== 'v') out.noSample.push(k)
    continue
  }
  const [value, more = {}] = SAMPLE[k],
    template = more.template || 'regular',
    was = await make(more, template),
    now = await make({ ...more, [k]: value }, k === 'template' ? value : template)
  if (JSON.stringify(was.meta) === JSON.stringify(now.meta)) out.unchanged.push(k)
  if (now.left.length) out.wrongReport.push([k, now.left])
  const bad = f.type === 'object' ? null : { odd: 1 }
  if (bad && !['template', 'print', 'w', 'h', 'top', 'bottom', 'inner', 'outer', 'mirror'].includes(k)) {
    const { left } = await make({ ...more, [k]: bad }, template)
    if (!left.includes(k)) out.badNotReported.push(k)
  }
}
for (const [k] of Object.entries(spec.system)) {
  const [value] = SYSTEM[k] || []
  if (value === undefined) {
    out.noSample.push('system.' + k)
    continue
  }
  const now = await make({ systems: { 'regular|רושם – ענף': { [k]: value } } })
  if (JSON.stringify(now.meta) === (await base('regular'))) out.unchanged.push('system.' + k)
  if (now.left.length) out.wrongReport.push(['system.' + k, now.left])
  const { left } = await make({ systems: { 'regular|רושם – ענף': { [k]: { odd: 1 } } } })
  if (left.join() !== 'ענף: ' + k) out.badNotReported.push('system.' + k)
}
// שדות בלי מקבילה: ערך רגיל לא מדווח, וערך אחר מדווח
const quiet = ['v', 'docHeads', 'ready', 'before', 'engine']
const usual = Object.fromEntries(Object.entries(spec.fields).map(([k, f]) => [k, f.default]))
out.usual = (await make(usual)).left
for (const [k, f] of Object.entries(spec.fields)) {
  if (f.roshem || quiet.includes(k)) continue
  const other = f.type === 'boolean' ? !f.default : f.type === 'number' ? f.default + 1 : 'x'
  if ((await make({ [k]: other })).left.length !== 1) out.missingNotReported.push(k)
}
out.unknown = (await make({ fromTomorrow: 3 })).left
// רשומה ישנה: ערך ברירת המחדל של אז אינו בחירה
const old = await make({
  v: undefined,
  paper: 'A4',
  margin: 20,
  header: 'auto',
  pageNumFmt: 'heb',
  cols: 1,
  alignCols: false
})
out.old = [old.meta.layout.page.w === meta.layout.page.w, old.meta.layout.page.top === meta.layout.page.top, old.left]
// הסדר והזוג
const pair = await make({ pages: SAMPLE.pages[0] })
out.pair = [
  pair.meta.layout.sections.filter(s => s.systems.length).map(s => s.systems[0]),
  pair.meta.layout.groups.pairs.map(p => p.map(id => pair.meta.layout.sections.find(s => s.id === id).systems[0]))
]
// קובץ ממקור זר: ערך שאינו מהסוג של השדה, טקסט שאינו שם או מספר פשוט, ושוליים שלא משאירים מקום לטקסט – לא מוחלים
const odd = await make({
  extra: {
    base: 'regular',
    page: { hfFont: 'x;} * {background:url(//example.invalid)', headerGap: 'גדול', w: 5 },
    body: { columns: 'שלוש', colGap: 6 },
    top: { sections: 'x', page: 1, notesGap: 4 },
    sections: { main0: { systems: 'x', font: 'a"b', lh: 1.5 } }
  }
})
out.odd = {
  safe: !JSON.stringify(odd.meta).includes('invalid'),
  page: [odd.meta.layout.page.w === meta.layout.page.w, typeof odd.meta.layout.page.headerGap],
  body: [odd.meta.layout.body.columns, odd.meta.layout.body.colGap],
  top: [Array.isArray(odd.meta.layout.sections), typeof odd.meta.layout.page, odd.meta.layout.notesGap],
  section: odd.meta.layout.sections.filter(s => s.systems.includes?.('w1')).map(s => [s.font, s.lh]),
  left: odd.left
}
const wide = await make({ margin: 95 })
out.wide = [wide.meta.layout.page.inner === meta.layout.page.inner, wide.left]
// רשומה פגומה או זרה לא מפילה דבר
out.broken = []
for (const text of [
  'לא JSON',
  '[]',
  'null',
  '{"heads":7,"systems":[1],"pages":{"regular":3},"extra":{"base":"regular","sections":9}}'
])
  out.broken.push((await make({}, 'regular')) && (await open(text)) && true)

// בתוכנה: התצוגה נפתחת לפי הרשומה, והרשומה נשמרת בקובץ
app.prefs.wordLayout = true
const mine = {
  v: 4,
  template: 'gemara',
  size: 15,
  fromTomorrow: { a: [1] },
  toc: 'none',
  systems: { 'gemara|סגנון זר ב': { cols: 3 } }
}
await open(mine)
events.emit('word-layout')
const done = events.once('word-layout-ready', 20000)
document.querySelector('.wb-layout').click()
await done
const { wordLayoutView } = await import('ky/src/ui/pages/wordlayout.js')
out.view = { template: document.querySelector('.wl-pane select').value, lacks: wordLayoutView().lacks.slice(-2) }
app.view.dispatch(app.view.state.tr.insertText('ועוד ', 1))
const saved = await partsOf((await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes)
const kept = new DOMParser().parseFromString(new TextDecoder().decode(saved['customXml/item1.xml']), 'application/xml')
out.kept = kept.documentElement.textContent === JSON.stringify(mine)
return out
