// עימוד שהופסק באמצע המדידה, ואחריו עימוד עם מה שנשמר: מצליח, וזהה לעימוד נקי – בכל נקודת הפסקה
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
app.prefs.layoutEngine = 'lines'
const at = document.createElement('div'),
  out = document.createElement('div')
at.style.cssText = out.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(at, out)
const look = r =>
  r.pages
    .map(p =>
      [p.textContent, ...[...p.querySelectorAll('.flow-bodybox,.flow-notesbox')].map(x => x.offsetHeight)].join('/')
    )
    .join('|')
const clock = performance.now
const result = {}
for (const name of ['gemara', 'sa', 'mb-right']) {
  const { doc, meta } = example(name)
  const run = (reuse, stale) => layoutDocument(doc, meta, at, out, { reuse, stale, lazy: () => true })
  const clean = look(await run({}, () => false))
  let stops = 0,
    same = 0
  const errors = []
  // השעון קופץ, כדי שכל הפסקה אפשרית תתרחש בלי תלות במהירות המחשב
  let t = 0
  performance.now = () => (t += 1000)
  try {
    for (let k = 1; k < 40; k++) {
      const reuse = {}
      let n = 0
      try {
        await run(reuse, () => ++n === k)
        break
      } catch (e) {
        if (!e.stale) throw e
      }
      stops++
      try {
        if (look(await run(reuse, () => false)) === clean) same++
      } catch (e) {
        errors.push(k + ': ' + e.message)
      }
    }
  } finally {
    performance.now = clock
  }
  result[name] = { stopped: stops > 3, same: same === stops, errors }
}
at.remove()
out.remove()
return result
