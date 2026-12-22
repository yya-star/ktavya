// חיבורים אקראיים עם תמונות (עטיפה, ראש/תחתית עמוד), ליטוש ודף שער – בכל התבניות; בודק שאין שגיאת עימוד וכיסוי מלא
const { layoutDocument, segmentMeta } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const N = schema.nodes
const c = document.createElement('canvas')
c.width = 300
c.height = 200
c.getContext('2d').fillRect(0, 0, 150, 100)
const src = c.toDataURL()
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
let seed = +(window.SEED || 7)
const rnd = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}
const w = n => Array.from({ length: n }, (_, i) => voc[(i + Math.floor(rnd() * 5)) % voc.length]).join(' ')
const note = (sys, n) => N.note.create({ id: newId('n'), sys }, schema.text(w(n)))
let m = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(m)
const out = [],
  T = +(window.NPARA || 12)
for (let k = 0; k < T; k++) {
  const parts = []
  if (rnd() < 0.3)
    parts.push(
      N.title_page.create({ id: newId() }, [
        N.paragraph.create({ id: newId(), align: 'center', size: 28 }, schema.text('שער'))
      ])
    )
  const n = 8 + Math.floor(rnd() * 14)
  for (let i = 0; i < n; i++) {
    const r = rnd()
    if (r < 0.12) parts.push(N.heading.create({ id: newId(), level: 1 }, schema.text('פרק ' + i)))
    else if (r < 0.32) {
      const a = rnd()
      parts.push(
        N.image.create({
          id: newId(),
          src,
          natW: 300,
          natH: 200,
          width: 20 + Math.floor(rnd() * 80),
          wrap: a < 0.4 ? 'around' : 'none',
          anchor: a > 0.75 ? 'top' : a > 0.6 ? 'bottom' : 'para',
          align: rnd() < 0.5 ? 'right' : 'left',
          caption: rnd() < 0.4 ? 'כיתוב' : '',
          cropL: rnd() < 0.3 ? 20 : 0
        })
      )
    } else {
      const a = {}
      const q = rnd()
      if (q < 0.06) a.breakBefore = 'page'
      else if (q < 0.12) a.keepTogether = true
      else if (q < 0.18) a.nudge = 1 + Math.floor(rnd() * 3)
      else if (q < 0.22) a.track = -9
      const kids = [schema.text(w(20 + Math.floor(rnd() * 90)))]
      if (rnd() < 0.6) kids.push(note('s1', 10 + Math.floor(rnd() * 120)), schema.text(' ' + w(10)))
      if (rnd() < 0.4) kids.push(note('s2', 10 + Math.floor(rnd() * 60)), schema.text(' סוף.'))
      parts.push(N.paragraph.create({ id: newId(), ...a }, kids))
    }
  }
  const doc = N.doc.create(null, parts)
  for (const tpl of ['regular', 'mb', 'gemara', 'sa', 'parallel']) {
    const e = example('writing')
    const meta = tpl === 'regular' ? e.meta : segmentMeta(e.meta, tpl)
    if (rnd() < 0.3) meta.layout.fillPage = false
    try {
      const r = await layoutDocument(doc, meta, m, document.createElement('div'))
      out.push(tpl + ':' + r.pages.length)
    } catch (err) {
      out.push(tpl + ':ERR ' + err.message + ' ' + JSON.stringify(err.detail || ''))
    }
  }
}
return { errors: out.filter(x => x.includes('ERR')), n: out.length }
