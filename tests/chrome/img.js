// תמונות בעמודים – עטיפה, ראש ותחתית עמוד, חיתוך, כיתוב, דף שער, כותרת רצה
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const e = example('writing'),
  N = schema.nodes
const tpl = window.TPL || 'regular'
if (tpl !== 'regular') {
  const { segmentMeta } = await import('ky/src/layout/layout.js')
  Object.assign(e, { meta: segmentMeta(e.meta, tpl) })
}
const c = document.createElement('canvas')
c.width = 400
c.height = 300
const g = c.getContext('2d')
g.fillStyle = '#4a6'
g.fillRect(0, 0, 400, 300)
g.fillStyle = '#a33'
g.fillRect(0, 0, 200, 150)
const png = c.toDataURL('image/png')
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const w = n => Array.from({ length: n }, (_, i) => voc[i % voc.length]).join(' ')
const note = (sys, txt) => N.note.create({ id: newId('n'), sys }, schema.text(txt))
const P = (n = 80, a = {}) =>
  N.paragraph.create({ id: newId(), ...a }, [schema.text(w(n)), note('s1', w(30)), schema.text(' סוף.')])
const I = a => N.image.create({ id: newId(), src: png, natW: 400, natH: 300, ...a })
const H = t => N.heading.create({ id: newId(), level: 1 }, schema.text(t))
const TP = N.title_page.create({ id: newId() }, [
  N.paragraph.create({ id: newId(), align: 'center', size: 30 }, schema.text('שם הספר')),
  N.paragraph.create({ id: newId(), align: 'center' }, schema.text('המחבר'))
])
const doc = N.doc.create(null, [
  TP,
  H('פרק ראשון'),
  P(),
  I({ width: 35, wrap: 'around', align: 'right', caption: 'כיתוב לתמונה' }),
  P(120),
  P(),
  I({ width: 50, anchor: 'top' }),
  P(),
  P(),
  I({ width: 40, anchor: 'bottom', cropL: 25, cropT: 10 }),
  P(),
  H('פרק שני'),
  P(),
  P(),
  I({ width: 80, anchor: 'top' }),
  I({ width: 80, anchor: 'top' }),
  P(),
  P(),
  P()
])
e.meta.layout.page.header = true
e.meta.layout.page.headerText = window.HEAD || 'auto'
let m = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(m)
let o = document.getElementById('T-out')
if (!o) {
  o = document.createElement('div')
  o.id = 'T-out'
  o.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
  document.body.append(o)
}
try {
  const r = await layoutDocument(doc, e.meta, m, o)
  const pages = r.pages.map(p => {
    const figs = [...p.querySelectorAll('figure.img')].map(f => {
      const b = f.getBoundingClientRect()
      return [
        f.closest('.flow-floats')?.className.replace('flow-floats ', '') ||
          (f.classList.contains('wrap') ? 'wrap' : 'flow'),
        Math.round(b.width),
        Math.round(b.height),
        f.querySelector('figcaption')?.textContent || '',
        f.querySelector('.crop') ? 'crop' : ''
      ]
    })
    // עטיפה: יש שורת טקסט שמתחילה לצד התמונה
    let beside = 0
    for (const f of p.querySelectorAll('figure.wrap')) {
      const fb = f.getBoundingClientRect(),
        pp = f.closest('p'),
        rg = document.createRange()
      const tw = document.createTreeWalker(pp, NodeFilter.SHOW_TEXT)
      let n
      while ((n = tw.nextNode())) {
        if (n.parentElement.closest('figure')) continue
        rg.selectNodeContents(n)
        for (const q of rg.getClientRects()) if (q.top < fb.bottom - 2 && q.right <= fb.left + 1) beside++
      }
    }
    const fr = p.querySelector('.flow-frame').getBoundingClientRect()
    const over = [...p.querySelectorAll('.flow-piece')].some(x => x.getBoundingClientRect().bottom > fr.bottom + 1)
    return {
      pg: p.dataset.page,
      head: p.querySelector('.phead')?.textContent ?? '-',
      num: p.querySelector('.pnum')?.textContent ?? '-',
      title: !!p.querySelector('section.titlepage'),
      figs,
      beside,
      over
    }
  })
  return { n: r.pages.length, issues: r.issues.map(i => i.msg), pages }
} catch (err) {
  return 'ERR ' + err.message + err.stack
}
