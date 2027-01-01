// עימוד בסיסי בשני טורים: בשורה הבאה של הגוף שני ציונים, ולביאור השני אין מקום – השורה נחתכת לפני הציון שלו,
// ולא נשאר רווח ריק של כמה שורות מעל הביאורים (lines/partline.js)
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0')
let seed = 1,
  ids = 0
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים וכן'.split(' ')
const words = n => Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' ')
const id = () => 'b' + ++ids
const note = () => S.nodes.note.create({ id: id(), sys: 's4' }, S.text(words(20 + ((rnd() * 70) | 0))))
const make = () =>
  S.nodes.doc.create(
    null,
    Array.from({ length: 12 }, () =>
      S.nodes.paragraph.create(
        { id: id() },
        // שני ציונים סמוכים, ואחריהם טקסט בלי ציונים
        [0, 1, 2].flatMap(() => [S.text(words(25) + ' '), note(), S.text(' ' + words(2) + ' '), note(), S.text(' ')])
      )
    )
  )
const meta = applyNewDocLayout(newDocMeta('בדיקה'))
Object.assign(meta.settings, { printLayout: true, plPaginate: 'basic' })
meta.layout.body.columns = 2
const was = { layoutEngine: app.prefs.layoutEngine, bookFill: app.prefs.bookFill }
Object.assign(app.prefs, { layoutEngine: 'lines', bookFill: 'on' })
const bottom = (root, side) => {
  const edges = [...root.querySelectorAll('.ln')].map(l => l.getBoundingClientRect())
  return side === 'top' ? Math.min(...edges.map(r => r.top)) : Math.max(...edges.map(r => r.bottom))
}
let pages = 0
const gaps = [],
  ends = []
for (let k = 0; k < 8; k++) {
  seed = 7919 * (k + 1)
  const r = await layoutDocument(make(), meta, measure, out, { reuse: {} })
  for (const page of r.pages.slice(0, -1)) {
    const body = page.querySelector('.flow-bodybox'),
      notes = page.querySelector('.flow-notesbox')
    if (!body?.querySelector('.ln') || !notes?.querySelector('.ln')) continue
    pages++
    const line = body.querySelector('.ln').getBoundingClientRect().height,
      gap = (notes.getBoundingClientRect().top - bottom(body)) / line
    // עד שתי שורות ריקות, ועוד המרווח הקבוע שמעל הביאורים: כחצי שורה
    if (gap > 2.5) gaps.push(+gap.toFixed(1))
    // פסקה שממשיכה בעמוד הבא: השורה האחרונה שלה בעמוד מלאה
    const last = [...body.querySelectorAll('.ln')].at(-1)
    const own = e => e?.closest('[data-flow-id]')?.dataset.flowId,
      next = r.pages[r.pages.indexOf(page) + 1].querySelector('.flow-bodybox .ln')
    if (!own(last)) throw Error('אין מזהה פסקה')
    if (own(next) !== own(last) || getComputedStyle(last).textAlignLast === 'justify') continue
    const range = document.createRange()
    range.selectNodeContents(last)
    ends.push(+(range.getBoundingClientRect().width / last.getBoundingClientRect().width).toFixed(2))
  }
}
Object.assign(app.prefs, was)
measure.remove()
out.remove()
// בטור צר שיש בו מעט שורות של הפסקה אין מאין למלא שורה שכמעט כולה ריקה
return { pages: pages > 20, gaps, short: ends.filter(x => x < 0.7).length <= 2 }
