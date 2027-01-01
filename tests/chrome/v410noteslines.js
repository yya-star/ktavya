// שולחן ערוך פריעדמאן: מדור הציונים ברצף ובשני טורים, עם מספר שורות אי־זוגי – שינוי ברווחים בין המילים מוסיף או
// מוריד שורה, ושני הטורים נגמרים באותו קו גם כשהמדור קצר (lines/notes.js fillArea)
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js')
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
const id = () => 'g' + ++ids
const make = most =>
  S.nodes.doc.create(
    null,
    Array.from({ length: 10 }, () =>
      S.nodes.paragraph.create({ id: id() }, [
        S.text(words(60) + ' '),
        S.nodes.note.create({ id: id(), sys: 's3' }, S.text(words(3 + ((rnd() * most) | 0))))
      ])
    )
  )
const meta = newDocMeta('בדיקה')
switchTemplate(meta, 'friedman')
Object.assign(meta.settings, { printLayout: false, colsFull: true }) // אחרי לחיצה על "יישור טורים"
const was = { layoutEngine: app.prefs.layoutEngine, linesSides: app.prefs.linesSides }
Object.assign(app.prefs, { layoutEngine: 'lines', linesSides: 'on' })
let areas = 0
const uneven = []
for (let k = 0; k < 24; k++) {
  seed = 7919 * (k + 1)
  const { pages } = await layoutDocument(make([12, 20, 30][k % 3]), meta, measure, out, { reuse: {} })
  for (const page of pages)
    for (const area of page.querySelectorAll('.flow-ncols')) {
      const cols = [...area.children].map(c => [...c.querySelectorAll('.ln')]),
        lines = cols.map(c => c.length)
      // מדור של שורות אחדות: אין בו די רווחים כדי להרוויח או להפסיד שורה
      if (lines.length < 2 || lines[0] + lines[1] < 8) continue
      areas++
      const ends = cols.map(c => c.at(-1).getBoundingClientRect().bottom)
      if (Math.abs(ends[0] - ends[1]) > 1.5) uneven.push(lines.join('|'))
    }
}
Object.assign(app.prefs, was)
measure.remove()
out.remove()
return { areas: areas > 20, uneven }
