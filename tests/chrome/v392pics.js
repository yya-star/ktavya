// תמונה מסומנת: סיבוב, היפוך, יישור, סגנון, צבע, גודל ואיפוס – הנתונים, המקום שהתמונה תופסת בעורך ובכל מנועי
// העימוד, ביטול, שמירה ופתיחה, העתקה, וייצוא וייבוא של Word
const { app } = await import('ky/src/ctx.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { runCommand } = await import('ky/src/commands.js')
const { ImageView } = await import('ky/src/editor/imageview.js')
const { cleanPicture, usedLook } = await import('ky/src/editor/picturefx.js')
const { layoutDocument } = await import('ky/src/layout/choose.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const { exportDOCX, exportHTML } = await import('ky/src/io/export.js')
const { readDocx, zipParts } = await import('ky/src/io/docx.js')
const { DOMSerializer, DOMParser: PMParser } = await import('prosemirror-model')
const { NodeSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const c = document.createElement('canvas')
c.width = 600
c.height = 400
const g = c.getContext('2d')
g.fillStyle = '#c33'
g.fillRect(0, 0, 600, 400)
g.fillStyle = '#fff'
g.fillRect(0, 0, 100, 100)
const src = c.toDataURL('image/png')
const text = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים. '
const P = n => S.nodes.paragraph.create({ id: newId() }, S.text(text.repeat(n)))
const picture = (a = {}) => S.nodes.image.create({ id: newId(), src, natW: 600, natH: 400, width: 60, ...a })
await app.file.newDoc('plain')
await w(500)
const v = app.view
const load = (...a) => {
  v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [P(1), ...a.map(picture), P(3), P(3)]))
  pick()
}
const at = () => {
  let pos = null
  v.state.doc.forEach((n, p) => {
    if (pos == null && n.type.name === 'image') pos = p
  })
  return pos
}
const pick = () => v.dispatch(v.state.tr.setSelection(NodeSelection.create(v.state.doc, at())))
const now = () => v.state.doc.nodeAt(at()).attrs
const cmd = async id => {
  runCommand(id)
  await w(60)
}
const look = () => usedLook(now())

// ---- הפקודות ----
load({ cropL: 10 })
await cmd('image_rotate_right')
await cmd('image_flip_h')
o.turned = look()
await cmd('image_rotate_right')
await cmd('image_rotate_left')
o.backAgain = look()
await cmd('image_align_left')
await cmd('image_look_frame')
await cmd('image_tone_gray')
o.dressed = [now().align, look(), now().width, now().cropL]
undo(v.state, v.dispatch)
o.undone = look().tone ?? 'colour'
await cmd('image_reset')
o.reset = [look(), now().width, now().cropL]
await cmd('image_rotate_left')
await cmd('image_reset_size')
o.resetSize = [look(), now().width, now().cropL]
// תמונה עטופה עומדת בצד; יישור למרכז מבטל את העטיפה
await cmd('image_wrap')
o.wrapped = [now().wrap, now().align]
await cmd('image_align_center')
o.centred = [now().wrap, now().align]
// סימון הפקודה הפעילה
const { commands } = await import('ky/src/commands.js')
o.active = ['image_align_center', 'image_align_left', 'image_look_none', 'image_look_thin'].map(id =>
  commands.get(id).active(v.state)
)

// ---- המקום בעמוד: בכל מנוע אותו יחס, והתמונה המסובבת בתוך התיבה שלה ----
const LOOKS = {
  plain: {},
  quarter: { rot: 90 },
  slant: { rot: 30, line: 'solid', lineW: 6, shadow: 'br' },
  tall: { stretch: 1.5, round: 10 },
  wrap: { rot: 90, wrap: 'around', align: 'right', gap: 8, width: 40 }
}
const r1 = n => Math.round(n * 10) / 10
// רוחב התיבה ביחס לרוחב הטקסט, היחס רוחב/גובה, וכמה התמונה (עם הקו) בולטת מהתיבה בפיקסלים
const measure = (fig, full) => {
  const f = fig.getBoundingClientRect(),
    box = fig.querySelector('.imgbox').getBoundingClientRect(),
    pic = (
      fig.querySelector('.imgline') ||
      fig.querySelector('.imgpic') ||
      fig.querySelector('img')
    ).getBoundingClientRect()
  const over = Math.max(f.left - pic.left, pic.right - f.right, f.top - pic.top, pic.bottom - f.bottom)
  return [r1((f.width / full) * 100), r1((box.width / box.height) * 100) / 100, over > 1 ? r1(over) : 0]
}
const host = document.createElement('div')
host.style.cssText = 'position:absolute;left:-30000px;top:0'
const stage = host.cloneNode()
stage.style.left = '0'
stage.style.zIndex = '-5'
document.body.append(host, stage)
const engines = async () => {
  const out = {}
  for (const [name, engine, body] of [
    ['lines', 'lines', {}],
    ['book', 'book', {}],
    ['classic', 'book', { engine: 'classic' }]
  ]) {
    const meta = JSON.parse(JSON.stringify(app.meta))
    if (name !== 'lines') meta.settings.printLayout = false
    Object.assign(meta.layout.body, body)
    const was = userPrefs.prefs.layoutEngine
    userPrefs.prefs.layoutEngine = engine
    try {
      const r = await layoutDocument(v.state.doc, meta, host, stage)
      const fig = stage.querySelector('figure.img')
      const P0 = meta.layout.page
      out[name] = [r.engine || engine, measure(fig, ((P0.w - P0.inner - P0.outer) * 96) / 25.4)]
      if (r.fallback) out[name].push(r.fallback)
    } catch (e) {
      out[name] = String(e.message)
    }
    userPrefs.prefs.layoutEngine = was
  }
  stage.replaceChildren()
  return out
}
o.places = {}
for (const [name, a] of Object.entries(LOOKS)) {
  load(a)
  await w(250)
  const fig = v.dom.querySelector('figure.img'),
    pr = v.dom.querySelector('p'),
    scale = pr.getBoundingClientRect().width
  o.places[name] = { editor: measure(fig, scale), ...(await engines()) }
}
// המרחק מהטקסט בתמונה עטופה (8 מ״מ), בצד שלידו הטקסט
o.gap = r1((parseFloat(getComputedStyle(v.dom.querySelector('figure.img')).marginLeft) * 25.4) / 96)

// ---- הציור עצמו: פיקסל שחור־לבן, בהירות ושקיפות לפי הפילטר ----
const { lumFilter } = await import('ky/src/editor/picturefx.js')
const lum = (b, k, x) => {
  const t = document.createElement('canvas').getContext('2d')
  t.filter = lumFilter(b, k) || 'none'
  t.fillStyle = `rgb(${x},${x},${x})`
  t.fillRect(0, 0, 4, 4)
  return t.getImageData(1, 1, 1, 1).data[0]
}
// הנוסחה של Word: (x−½)·שיפוע + ½ + בהירות/2
o.lum = [
  [20, 0],
  [-20, 0],
  [0, 40],
  [0, -40],
  [30, -50],
  [-40, 30],
  [70, -70]
].map(([b, k]) =>
  [60, 128, 200].every(x => {
    const slope = k > 0 ? 1 / (1 - k / 100) : 1 + k / 100,
      want = Math.max(0, Math.min(1, (x / 255 - 0.5) * slope + 0.5 + b / 200)) * 255
    return Math.abs(lum(b, k, x) - want) <= 3
  })
)

// ---- שמירה, העתקה, Word ----
const FULL = [
  {
    rot: 90,
    flipH: true,
    line: 'double',
    lineW: 4.5,
    lineC: '#1f4e79',
    shadow: 'bl',
    alt: 'ריבוע "אדום"',
    caption: 'כיתוב'
  },
  { rot: 33.5, flipV: true, line: 'dashed', lineW: 2, round: 12, tone: 'gray', bright: 20, contrast: -30 },
  { stretch: 1.4, tone: 'sepia', fade: 40, shadow: 'all', cropL: 10, cropT: 20 },
  {
    tone: 'bw',
    wrap: 'around',
    align: 'left',
    gap: 6,
    alt: 'תיאור',
    caption: 'כיתוב של תמונה עטופה',
    line: 'dotted',
    lineW: 3
  }
]
load(...FULL)
await w(300)
const images = doc => {
  const out = []
  doc.descendants(n => {
    if (n.type.name === 'image') out.push(n.attrs)
  })
  return out
}
const same = list =>
  list.map((a, i) => {
    const want = {
      ...cleanPicture(FULL[i]),
      caption: FULL[i].caption || '',
      wrap: FULL[i].wrap || 'none',
      cropL: FULL[i].cropL || 0
    }
    const bad = Object.keys(want).filter(k =>
      typeof want[k] === 'number' ? Math.abs(want[k] - a[k]) > 0.02 : JSON.stringify(want[k]) !== JSON.stringify(a[k])
    )
    if (Math.abs(a.width - 60) > 0.15) bad.push('width ' + a.width)
    return bad.length ? bad : 'ok'
  })
const saved = parseFile(JSON.stringify(serializeTab(app.tab)))
o.saved = [same(images(saved.doc)), saved.copyOnly, saved.warnings]
// תמונה בלי מראה: הקובץ כמו בגרסאות קודמות
load({})
o.slim = Object.keys(serializeTab(app.tab).doc.content.find(n => n.type === 'image').attrs)
  .sort()
  .join()
load(...FULL)
const holder = document.createElement('div')
holder.append(DOMSerializer.fromSchema(S).serializeFragment(v.state.doc.content))
o.copied = same(images(PMParser.fromSchema(S).parse(holder)))
const html = exportHTML(v.state.doc, app.meta)
o.html = [/rotate\(90deg\)/.test(html), /grayscale\(1\)/.test(html), /alt="ריבוע &quot;אדום&quot;"/.test(html)]
const { blob } = exportDOCX(v.state.doc, app.meta)
const bytes = new Uint8Array(await blob.arrayBuffer())
const xml = new TextDecoder().decode(await zipParts(bytes.buffer.slice(0))('word/document.xml', true))
o.xml = [
  ...xml.matchAll(
    /<a:xfrm[^>]*>|<a:ln [^>]*>|<a:prstDash[^>]*>|<a:outerShdw[^>]*>|<a:lum[^>]*>|<a:grayscl\/>|<a:biLevel[^>]*>|<a:alphaModFix[^>]*>|<wp:docPr[^>]*>|dist[LR]="\d+"|prst="round[^>]*>/g
  )
].map(m => m[0])
o.xmlOk = !new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')
const back = await readDocx(bytes.buffer.slice(0))
o.word = [same(images(back.doc)), back.doc.childCount === v.state.doc.childCount || back.doc.childCount]
return o
