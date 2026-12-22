const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example, catalog } = await import('ky/src/doc/examples.js')
let m = document.getElementById('T-m')
if (!m) {
  m = document.createElement('div')
  m.id = 'T-m'
  m.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(m)
}
let o = document.getElementById('T-out')
if (!o) {
  o = document.createElement('div')
  o.id = 'T-out'
  o.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
  document.body.append(o)
}
const res = []
for (const [k] of catalog) {
  const e = example(k)
  const t0 = performance.now()
  try {
    const r = await layoutDocument(e.doc, e.meta, m, o)
    let bad = 0
    r.pages.forEach(pg => {
      const bb = [...pg.querySelectorAll('.flow-bodybox .flow-piece')].map(x => x.getBoundingClientRect().bottom)
      const nn = [...pg.querySelectorAll('.flow-notesbox .flow-piece')].map(x => x.getBoundingClientRect().top)
      if (bb.length && nn.length && Math.max(...bb) > Math.min(...nn) + 0.5) bad++
    })
    res.push([
      k,
      r.pages.length,
      Math.round(performance.now() - t0) + 'ms',
      'bad=' + bad,
      r.issues.length ? r.issues.map(i => i.msg).join('|') : ''
    ])
  } catch (err) {
    res.push([k, 'ERR', String(err.message || err)])
  }
}
if (window.KEEP) {
  const e = example(window.KEEP)
  await layoutDocument(e.doc, e.meta, m, o)
}
return res
