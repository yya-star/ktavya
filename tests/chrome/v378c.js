// גימור הטורים (colFinish): השורה האחרונה בכל הטורים באותו קו בסיס, עם פחות ריווח אותיות, ובלי להאריך את העמוד
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { alignBookPages } = await import('ky/src/ui/pages/bookalign.js')
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0')
let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים בשעת העריכה'.split(' ')
const text = n => S.text(Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' '))
const doc = S.nodes.doc.create(
  null,
  Array.from({ length: 60 }, (_, i) => S.nodes.paragraph.create({ id: 'c' + i }, text(20 + ((rnd() * 90) | 0))))
)
const meta = newDocMeta('ב')
switchTemplate(meta, 'regular')
meta.layout.body.columns = 2
meta.layout.body.alignCols = true
// ההפרש בין תחתית הטקסט של שני הטורים (אותו גופן בכל החיבור)
const uneven = flow => {
  const box = flow.getBoundingClientRect(),
    ends = [0, 0],
    walk = document.createTreeWalker(flow, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const r = document.createRange()
    r.selectNodeContents(walk.currentNode)
    for (const x of r.getClientRects()) {
      const k = (x.left + x.right) / 2 > (box.left + box.right) / 2 ? 0 : 1
      if (x.width > 2) ends[k] = Math.max(ends[k], x.bottom)
    }
  }
  return Math.min(...ends) ? Math.abs(ends[0] - ends[1]) : 0
}
const run = async mode => {
  app.prefs.colFinish = mode
  out.replaceChildren()
  const { pages } = await layoutDocument(doc, meta, measure, out)
  const flows = [...out.querySelectorAll('.flow-run.flow-cols, .flow-bodybox.flow-cols')],
    was = flows.map(f => f.getBoundingClientRect().height)
  alignBookPages(out, meta)
  return {
    pages: pages.length,
    uneven: flows.map(uneven).filter(d => d > 1).length,
    tracked: [...out.querySelectorAll('p')].filter(p => parseFloat(p.style.letterSpacing)).length,
    longer: flows.filter((f, i) => f.getBoundingClientRect().height > was[i] + 2.5).length,
    flows: flows.length
  }
}
const off = await run('off'),
  on = await run('on')
delete app.prefs.colFinish
measure.remove()
out.remove()
return {
  samePages: on.pages === off.pages,
  before: off.uneven > 3,
  after: on.uneven <= off.uneven / 3,
  lessTracking: on.tracked <= off.tracked,
  longer: on.longer
}
