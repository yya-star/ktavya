const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { adaptiveLayout } = await import('ky/src/layout/adaptive.js')
const { Style } = await import('ky/src/layout/lines/widths.js')
const measure = document.createElement('div'),
  out = document.createElement('div')
document.body.append(measure, out)
const defaults = app.prefs.layoutEngine === 'lines'
const e = example('gemara')
const run = async () => {
  const result = await layoutDocument(e.doc, e.meta, measure, out)
  if (result.fallback) throw Error(result.fallback)
  return JSON.stringify(
    result.pages.map(p => [p.textContent, [...p.querySelectorAll('[data-id]')].map(n => n.dataset.id)])
  )
}
const stable = []
for (const font of [e.meta.styles.para.body.font, 'Arial', 'Times New Roman']) {
  e.meta.styles.para.body.font = font
  Style.reset()
  const a = await run()
  const b = await run()
  Style.reset()
  stable.push(a === b && b === (await run()) && a.length > 100)
}
const mb = example('mb-right')
const metrics = {}
const result = await adaptiveLayout(mb.doc, mb.meta, measure, out, { metrics })
const measured = result.pages.length > 0 && metrics.cuts > 0 && Object.values(metrics.lanes).some(x => x.count > 0)
const first = out.firstChild
let stopped = false
try {
  await adaptiveLayout(mb.doc, mb.meta, measure, out, { stale: () => true })
} catch (err) {
  stopped = err.stale && first === out.firstChild
}
measure.remove()
out.remove()
return { defaults, stable, measured, stopped }
