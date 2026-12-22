// ליטוש עמוד בעימוד – עמוד חדש, נעילה, לא לפצל, העברת שורות, צמצום; ומילוי עמוד
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const N = schema.nodes
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const w = n => Array.from({ length: n }, (_, i) => voc[i % voc.length]).join(' ')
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
const ids = [...Array(12)].map(() => newId())
const build = attrs =>
  N.doc.create(
    null,
    ids.map((id, i) =>
      N.paragraph.create({ id, ...(attrs[i] || {}) }, schema.text('פסקה ' + (i + 1) + ' ' + w(70 + i * 13)))
    )
  )
const run = async attrs => {
  const e = example('writing')
  const r = await layoutDocument(build(attrs), e.meta, m, o)
  return r.pages.map(p =>
    [...p.querySelectorAll('.flow-bodybox .flow-piece')]
      .map(x => {
        const i = ids.indexOf(x.dataset.flowId) + 1
        return (
          i +
          (x.dataset.from !== '0' ? 'b' : '') +
          (+x.dataset.to < +[...x.parentNode.children].length * 0 + 1e9 &&
          x.dataset.to !== String(build({}).child(i - 1).content.size)
            ? 's'
            : '')
        )
      })
      .join(',')
  )
}
const out = {}
out.plain = await run({})
out.break5 = await run({ 4: { breakBefore: 'page' } })
out.lock7 = await run({ 6: { breakBefore: 'lock' } })
// הפסקה שמתפצלת בסוף העמוד הראשון
const split = out.plain
  .join(',')
  .split(',')
  .find(x => x.endsWith('s'))
const si = parseInt(split) - 1
out.splitPara = si + 1
out.keepSplit = await run({ [si]: { keepTogether: true } })
out.nudge2 = await run({ [si]: { nudge: 2 } })
out.track = await run(Object.fromEntries([...Array(9).keys()].map(i => [i, { track: -15 }])))
return out
