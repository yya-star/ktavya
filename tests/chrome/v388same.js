// גמרא ושולחן ערוך במנוע השורות: גיבוב של כל השורות והמקום שלהן, בתבניות הקיימות בלי שום הגדרה נוספת.
// הבדיקות exh ו־exhg מכסות את המנוע הקודם. אם הערכים כאן השתנו – העימוד של חיבורים קיימים השתנה
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { example } = await import('ky/src/doc/examples.js')
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#888')
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
await new Promise(r => setTimeout(r, 300))
const { prefs } = app,
  was = { ...prefs }
let seed = 23,
  ids = 0
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים (73) בְּרֵאשִׁ֖ית Word 12-34'.split(
  ' '
)
const words = n => Array.from({ length: Math.ceil(n) }, () => voc[(rnd() * voc.length) | 0]).join(' ')
const note = (sys, n) => S.nodes.note.create({ id: 'n' + ++ids, sys }, S.text(words(n)))
const make = (n, long, only = ['s1', 's2', 's3', 's4', 's6']) => {
  const parts = []
  for (let i = 0; i < n; i++) {
    if (i % 8 === 0) parts.push(S.nodes.heading.create({ id: 'h' + ++ids, level: 2 }, S.text('פרק ' + (i + 1))))
    const c = []
    for (let k = 0; k < 1 + (i % 4); k++) {
      c.push(S.text(words(6 + rnd() * 40) + ' '))
      const add = (sys, p, size) => rnd() < p && only.includes(sys) && c.push(note(sys, size))
      add('s1', 0.75, 6 + rnd() * rnd() * long)
      add('s2', 0.6, 5 + rnd() * rnd() * long)
      add('s3', 0.3, 3 + rnd() * 16)
      add('s4', 0.2, 3 + rnd() * 9)
      add('s6', 0.2, 2)
      c.push(S.text(' ' + words(4) + ' '))
    }
    parts.push(S.nodes.paragraph.create({ id: 'p' + ++ids, dropcap: i % 6 === 2 ? 2 : null }, c))
  }
  return S.nodes.doc.create(null, parts)
}
const hash = r => {
  let h = 0
  const s = r.pages
    .map(p => {
      const at = p.getBoundingClientRect()
      return [...p.querySelectorAll('.ln, .flow-side, .flow-side-title, .flow-titles, .pnum, .phead, .margin-group')]
        .map(x => {
          const b = x.getBoundingClientRect()
          return [b.top - at.top, b.left - at.left, b.width, b.height].map(Math.round) + x.textContent
        })
        .join('|')
    })
    .join('#')
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return [r.engine || 'book', r.pages.length, h]
}
const o = {}
try {
  Object.assign(prefs, { layoutEngine: 'lines', linesSides: 'on', bookFill: 'on', noteGaps: 'on', bookSides: 'on' })
  const docs = {
    short: make(24, 90),
    long: make(14, 600),
    first: make(16, 120, ['s1', 's3']),
    second: make(16, 120, ['s2', 's6'])
  }
  for (const tpl of ['gemara', 'sa', 'mb'])
    for (const [name, doc] of Object.entries(docs)) {
      const meta = newDocMeta('בדיקה')
      meta.layout = templateLayout(tpl, meta.systems)
      // יישור תחתית הטורים משנה מעט את המרווחים (v391b); בלעדיו – בדיוק כמו קודם
      if (tpl !== 'mb') meta.layout.body.alignCols = false
      o[tpl + '-' + name] = hash(await layoutDocument(doc, meta, measure, out, {}))
    }
  for (const k of ['gemara', 'sa']) {
    const e = example(k)
    e.meta.layout.body.alignCols = false
    o['example-' + k] = hash(await layoutDocument(e.doc, e.meta, measure, out, {}))
  }
} finally {
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
  measure.remove()
  out.remove()
}
return o
