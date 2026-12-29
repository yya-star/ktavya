// הרבה מסמכים פתוחים: קודם מצטמצם החיפוש, אחר כך הלשוניות, ובסוף חיצים; ציור חוזר לא מזיז את הגלילה
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const F = await import('ky/src/io/fileops.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const q = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const o = {}
Object.assign(app.prefs, {
  familiarUi: true,
  visualOffice: true,
  sideBars: true,
  newDocLayout: 'print',
  docTabs: 'top'
})
app.applyTheme()
app.emit('ribbon')
app.ui.applyLayout()
const strip = q('.doctabs')
const arrows = () => all('.tab-arrow').map(b => (b.hidden ? 'hidden' : b.disabled ? 'end' : 'on'))
const cut = () => all('.doctab .dt-title').filter(t => t.scrollWidth > t.clientWidth).length
const search = () => q('.tb-search').offsetWidth
const open = async name => {
  await app.file.newDoc('plain')
  docState.tab.meta.title = name
  app.emit('tabs')
  await wait(80)
}
const inside = tab => {
  const t = tab.getBoundingClientRect(),
    s = strip.getBoundingClientRect()
  return t.left >= s.left - 1 && t.right <= s.right + 1
}

const wide = search()
await open('חידושים על ברכות')
await open('שיעורי הרב')
o.few = { arrows: arrows(), cut: cut(), search: search() === wide }
for (const n of ['קונטרס הפסח', 'הלכות שבת', 'דרשות לחתונה']) await open(n)
// החיפוש הצטמצם, והשמות עדיין שלמים
o.some = { arrows: arrows(), cut: cut(), shrunk: search() < wide }
for (const n of ['מאמר על התפילה', 'ביאור המשניות', 'סיכום שיעור', 'מכתבים', 'מפתחות', 'הקדמה']) await open(n)
o.many = {
  arrows: arrows(),
  search: search(),
  text: all('.tb-search > :not(.tb-search-ic)').some(x => x.getClientRects().length),
  readable: all('.doctab').every(t => t.offsetWidth >= 116),
  active: inside(q('.doctab.active')),
  row: q('.titlebar').scrollWidth <= q('.titlebar').clientWidth
}

// החץ גולל אל המסמכים הראשונים, ושמירה או שינוי לא מחזירים
const press = async i => {
  for (let k = 0; k < 6 && !all('.tab-arrow')[i].disabled; k++) {
    all('.tab-arrow')[i].click()
    await wait(700)
  }
}
await press(0)
o.first = { arrows: arrows(), shown: inside(q('.doctab')) }
app.emit('tabs')
app.emit('saved')
await wait()
o.stays = inside(q('.doctab')) && !inside(q('.doctab.active'))
F.switchTab(docState.tabs[5])
await wait(400)
o.switched = inside(q('.doctab.active'))
await press(1)
o.last = { arrows: arrows(), shown: inside(all('.doctab').at(-1)) }

// שורה נפרדת מתחת לסרגל
app.prefs.docTabs = 'below'
app.emit('ribbon')
await wait()
o.below = [q('.docbar').contains(strip), all('.docbar .tab-arrow').length, search() === wide]
app.prefs.docTabs = 'top'
app.emit('ribbon')
await wait()

// פחות מסמכים – החיצים נעלמים והחיפוש חוזר
for (const t of [...docState.tabs].slice(2)) {
  t.dirty = false
  await F.closeTab(t)
}
await wait(400)
o.closed = { n: docState.tabs.length, arrows: arrows(), search: search() === wide }
return o
