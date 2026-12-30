// תכונות משלבים שונים שנפגשות בעמודים ובהדפסה: טאבים בתאי טבלה, תמונה עטופה ברשימת האיורים, כותרת תחתונה בשלושה
// אזורים, מחיקות שלא מוצגות עם מספרי שורות, ומקטע לרוחב עם רקע – גם בחוברת, בכמה עמודים על דף ובנייר אחר
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const M = await import('ky/src/doc/model.js')
const D = await import('ky/src/doc/pagedecor.js')
const F = await import('ky/src/io/fileops.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const C = await import('ky/src/layout/choose.js')
const TC = await import('ky/src/editor/track/display.js')
const { setZones } = await import('ky/src/doc/headers.js')
const { standardPrint } = await import('ky/src/ui/pages/standardprint.js')
const { arrangePrint } = await import('ky/src/ui/pages/printarrange.js')
const { imposeBooklet } = await import('ky/src/ui/pages/booklet.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const N = S.nodes
const o = {}
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const para = (kids, a = {}) => N.paragraph.create({ id: newId(), ...a }, kids)
const P = n => para(S.text(T.repeat(n)))
const H = t => N.heading.create({ id: newId(), level: 1 }, S.text(t))
const table = rows =>
  N.table.create(
    { id: newId() },
    rows.map(row =>
      N.table_row.create(
        null,
        row.map(p => N.table_cell.create(null, p))
      )
    )
  )
const open = async (kids, change = () => {}) => {
  userPrefs.prefs.layoutEngine = 'lines'
  const meta = PL.applyNewDocLayout(M.newDocMeta('עמודים'))
  change(meta)
  F.addTab(F.makeTab(N.doc.create(null, kids), meta))
  app.ui.setView('write')
  await w(1500)
}
const host = document.createElement('div'),
  measure = document.createElement('div')
host.style.cssText = 'position:absolute;left:0;top:0;width:1200px;z-index:99999;background:#888'
measure.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(host, measure)
/** העמודים של דפי הכתיבה (writing) או של אחד ממנועי הספר, מוצגים על המסך */
const pagesOf = async engine => {
  host.replaceChildren()
  if (engine === 'writing') {
    await standardPrint({ into: host })
    return [...host.querySelectorAll('.standard-sheet')]
  }
  userPrefs.prefs.layoutEngine = engine
  const r = await C.layoutDocument(docState.view.state.doc, docState.meta, measure, host, {})
  userPrefs.prefs.layoutEngine = 'lines'
  r.els.forEach((_, i) => r.draw?.(i))
  if (r.engine) host.replaceChildren(r.style.cloneNode(true), ...r.els)
  return r.els
}
const VIEWS = ['writing', 'lines', 'book']
/** המקום של הטקסט, מהקצה הימני של העמוד */
const placeOf = (page, text) => placeIn(page, page, text)
const placeIn = (part, page, text) => {
  const walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT),
    range = document.createRange()
  while (walk.nextNode()) {
    const at = walk.currentNode.data.indexOf(text)
    if (at < 0) continue
    range.setStart(walk.currentNode, at)
    range.setEnd(walk.currentNode, at + text.length)
    return page.getBoundingClientRect().right - range.getBoundingClientRect().right
  }
  return null
}
const near = (list, by = 4) => Math.max(...list) - Math.min(...list) < by

// ---------- טאבים בתאי טבלה ----------
await open([
  P(1),
  table([
    [para(S.text('שם\tאלף\tבית')), para(S.text('מחיר\t12.50'), { tabs: '40:decimal:dot' })],
    [P(1), P(1)]
  ])
])
const tabs = { אלף: [], בית: [], 12.5: [] }
for (const v of VIEWS) {
  const [page] = await pagesOf(v)
  for (const word in tabs) tabs[word].push(placeOf(page, word))
}
o.tabsInCells = Object.fromEntries(Object.entries(tabs).map(([word, list]) => [word, near(list)]))
o.tabStep = Math.round((tabs.בית[1] - tabs.אלף[1]) / (96 / 25.4)) + ' מ״מ'

// ---------- רשימת איורים, תמונה עטופה וכותרת תחתונה בשלושה אזורים ----------
const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 30 })
canvas.getContext('2d').fillRect(0, 0, 60, 30)
const picture = (n, a) =>
  N.image.create({
    ...{ id: newId(), src: canvas.toDataURL(), natW: 60, natH: 30, width: 40 },
    ...{ cap: { label: 'איור', fmt: 'num', chap: false, n: String(n) }, caption: `איור ${n}: תמונה`, ...a }
  })
await open(
  [
    N.toc.create({ id: newId(), of: 'איור', title: 'איורים' }),
    picture(1, { rot: 90 }),
    ...Array.from({ length: 9 }, () => P(5)),
    picture(2, { wrap: 'around', align: 'left', rot: 30 }),
    P(8),
    N.section_break.create({ id: newId(), start: 'page', pnFmt: 'num', pnStart: 7 }),
    picture(3, { wrap: 'around', align: 'right' }),
    P(8)
  ],
  meta => setZones(meta.layout.page, { top: { odd: ['', '', ''] }, bottom: { odd: ['ימין', '{עמוד}', 'סוף'] } })
)
o.figures = {}
const feet = []
for (const v of VIEWS) {
  const pages = await pagesOf(v)
  o.figures[v] = [...pages[0].querySelectorAll('.tocp')].map(e => e.textContent).join(' ')
  // ימין, אמצע ושמאל של שורת הכותרת התחתונה
  const foot = pages[0].querySelector('.pnum, .pw-num')
  feet.push(['ימין', 'סוף'].map(text => pages[0].offsetWidth - placeIn(foot, pages[0], text)))
}
o.footZones = [0, 1].map(i => near(feet.map(f => f[i])))
o.footWide = feet[0][0] - feet[0][1] > 500
const breaks = (await pagesOf('writing')).flatMap(p => [...p.querySelectorAll('.sectbreak')])
o.sectionLine = breaks.map(e => getComputedStyle(e).borderTopColor)

// ---------- מחיקות שלא מוצגות: אין להן שורה, ולכן גם לא מספר ----------
const by = { author: 'א', date: '2026-01-01T00:00:00Z' },
  del = S.marks.del.create(by)
await open(
  [
    P(2),
    para(S.text(T.repeat(3), [del]), { tc: { del: by } }),
    para([S.text(T), S.text(T.repeat(2), [del]), S.text(T)]),
    N.ordered_list.create({ id: newId() }, [
      N.list_item.create(null, P(1)),
      N.list_item.create(null, para(S.text(T, [del]), { tc: { del: by } })),
      N.list_item.create(null, P(1))
    ]),
    para(S.text(T.repeat(4)), { dropcap: 3 }) // שורה ליד האות הפותחת היא שורה לכל דבר
  ],
  meta => (meta.settings.decor = { lines: { ...D.LINES } })
)
o.lineNumbers = {}
for (const now of ['all', 'final', 'original', 'all']) {
  TC.setDisplay(now)
  await w(500)
  const counts = []
  for (const v of VIEWS) counts.push((await pagesOf(v))[0].querySelectorAll('.pgd-lines > i').length)
  o.lineNumbers[now] = counts.join(' ')
}

// ---------- מקטע לרוחב עם רקע, וסידורי ההדפסה ----------
await open(
  [H('לאורך'), P(3), N.section_break.create({ id: newId(), start: 'page', w: 297, h: 210 }), H('לרוחב'), P(3)],
  meta =>
    (meta.settings.decor = {
      ...{ mark: D.TEXT_MARK, border: D.BORDER, color: { c: '#e4f2d2', print: true }, lines: D.LINES }
    })
)
o.decor = {}
for (const v of ['lines', 'book'])
  o.decor[v] = (await pagesOf(v)).map(page => {
    const box = page.getBoundingClientRect(),
      layer = page.querySelector('.pgdecor').getBoundingClientRect(),
      svg = page.querySelector('.pgd-border svg').getBoundingClientRect(),
      mark = page.querySelector('.pgd-text').getBoundingClientRect()
    return {
      whole: Math.abs(layer.width - box.width) < 2 && Math.abs(svg.height - box.height) < 2,
      centered: Math.abs((mark.left + mark.right) / 2 - (box.left + box.right) / 2) < box.width * 0.06
    }
  })
/** כל עמוד שלם בתוך הדף שלו; ומידות הדפים לפי הדפדפן */
const arranged = async change => {
  host.replaceChildren()
  const made = await app.pv.print({ into: host })
  host.prepend(Object.assign(document.createElement('style'), { textContent: '@page{size:210mm 297mm;margin:0}' }))
  change(host, made)
  await w(100)
  const pages = [...host.querySelectorAll('.page')]
  return {
    whole: pages.every(page => {
      const p = page.getBoundingClientRect()
      for (let e = page.parentElement; e !== host; e = e.parentElement) {
        const r = e.getBoundingClientRect()
        const cut = p.left < r.left - 2 || p.right > r.right + 2 || p.top < r.top - 2 || p.bottom > r.bottom + 2
        if (getComputedStyle(e).overflow === 'hidden' && cut) return false
      }
      return true
    }),
    wide: pages.map(p => +(p.getBoundingClientRect().width > p.getBoundingClientRect().height)).join(''),
    named: pages.filter(p => p.style.getPropertyValue('page')).length,
    sheets: [...host.children]
      .filter(e => e.tagName !== 'STYLE')
      .map(e => [e.offsetWidth, e.offsetHeight].map(v => Math.round((v / 96) * 25.4)).join('×')),
    rules: host.querySelector('style').textContent.split('\n').length
  }
}
o.arranged = {
  two: await arranged((root, size) => arrangePrint(root, { which: 'all', per: 2 }, size)),
  a5: await arranged((root, size) => arrangePrint(root, { which: 'all', per: 1, paper: 'a5' }, size)),
  booklet: await arranged(root => imposeBooklet(root, { paper: 'a4', creep: 1 })),
  copies: await arranged((root, size) => arrangePrint(root, { which: 'all', per: 1, paper: 'a5', copies: 2 }, size))
}
host.remove()
measure.remove()
return o
