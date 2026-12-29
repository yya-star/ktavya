// מנוע השורות: טורי הביאורים שנגמרים באותו עמוד נגמרים באותו קו – גם כשחסר לזה פחות מפיקסל בעמוד, וגם בביאור אחד
// בשני טורים עם מספר שורות אי־זוגי
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#888')
let seed = 5
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים (73) וכן'.split(' ')
const words = n => Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' ')
const note = (sys, n) => S.nodes.note.create({ id: newId('n'), sys }, S.text(words(n)))
const text = (n, systems) =>
  S.nodes.doc.create(
    null,
    Array.from({ length: n }, () =>
      S.nodes.paragraph.create({ id: newId() }, [
        S.text(words(20)),
        ...systems.flatMap(s => [note(s, 60 + ((rnd() * 500) | 0)), S.text(' ' + words(12))])
      ])
    )
  )
const baseline = line => {
  const mark = document.createElement('span')
  mark.style.cssText = 'display:inline-block;width:0;height:0'
  ;(line.classList.contains('run') ? line.lastElementChild : line).append(mark)
  const y = mark.getBoundingClientRect().bottom
  mark.remove()
  return y
}
const plain = pages => pages.map(p => p.querySelector('.flow-frame').textContent.replace(/\s/g, '')).join('')
app.prefs.layoutEngine = 'lines'
const o = {}
for (const [name, systems, sel] of [
  ['pair', ['s1', 's2'], '.flow-pair'],
  ['one', ['s1'], '.flow-ncols']
]) {
  let bands = 0,
    worst = 0,
    inside = true,
    texts = true
  for (let i = 0; i < 6; i++) {
    const doc = text(24, systems),
      off = newDocMeta('בדיקה'),
      on = newDocMeta('בדיקה')
    off.layout.body.alignCols = false
    const loose = plain((await layoutDocument(doc, off, measure, out, {})).pages)
    const { pages } = await layoutDocument(doc, on, measure, out, {})
    texts &&= loose.length === plain(pages).length
    for (const page of pages) {
      const frame = page.querySelector('.flow-frame').getBoundingClientRect()
      for (const band of page.querySelectorAll(sel)) {
        // כשהביאור הארוך נמשך לרוחב העמוד, הוא יורד מתחת לקצר בכוונה
        if (band.nextElementSibling?.classList.contains('flow-wide')) continue
        const cols = [...band.children].map(c => [...c.querySelectorAll('.ln')])
        // טור של שורות מעטות לא נמתח
        if (cols.length < 2 || cols.some(c => c.length < 20)) continue
        const ends = cols.map(c => baseline(c.at(-1)))
        bands++
        worst = Math.max(worst, Math.max(...ends) - Math.min(...ends))
        inside &&= band.getBoundingClientRect().bottom <= frame.bottom + 1
      }
    }
  }
  o[name] = { enough: bands > 15, even: worst <= 2 || Math.round(worst), inside, texts }
}
return o
