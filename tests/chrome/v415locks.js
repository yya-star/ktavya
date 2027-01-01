// "הגדרות עימוד": שורה שלא פועלת בצורת הדף הנוכחית נעולה, עם הסבר. כל מה שננעל נבדק על עמודים: שינוי הערך לא משנה דבר,
// גם במנוע החדש וגם במנוע הקודם, שחיבור יכול לעבור אליו. הנעילה מתעדכנת עם צורת הדף ועם שיטת העימוד
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { templateLayout } = await import('ky/src/doc/model.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { alignBookPages } = await import('ky/src/ui/pages/bookalign.js')
const { itemLock, itemOff } = await import('ky/src/ui/dialogs/settings/layoutitems.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const P = app.prefs,
  engine = P.layoutEngine

// ---- מה שננעל לא משנה עמוד ----
const CHANGES = {
  mbExpand: { expand: false },
  pairRatio: { pairRatio: 0.35 },
  pairGaps: { pairGap: 9, pairBelow: 8 },
  crownLines: { crownLines: 8 },
  notesPlace: { notesPlace: 'group' },
  columns: { columns: 3 },
  noteGap: { noteGap: 8 },
  mbPrint: { print: true, titleSize: 22, pairLines: 4 },
  alignCols: { alignCols: false },
  sideWidth: { sideWidth: 0.4 },
  openGap: { crownGap: 9, crownAfter: 3 },
  gapUnit: { gapUnit: 'pct' },
  catchBody: { catchword: true },
  chapterStart: { '/chapterStart': { mode: 'page', level: 2 } },
  notesShort: { '/notesShort': 'body' },
  fillPage: { '/fillPage': false }
}
const box = () => {
  const d = document.createElement('div')
  d.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(d)
  return d
}
const measure = box(),
  out = box()
const pagesOf = async (doc, meta) => {
  const r = await layoutDocument(doc, meta, measure, out)
  alignBookPages(out, meta)
  const spots = [...out.querySelectorAll('*')].map(x => {
    const b = x.getBoundingClientRect()
    return [b.left, b.top, b.width, b.height].map(Math.round).join()
  })
  return r.pages.length + '#' + spots.join('|')
}
const moved = new Set(),
  worked = new Set()
let checked = 0
for (const [name, template, method, columns] of [
  ['mb-right', 'regular', 'adaptive', 1],
  ['mb-right', 'mb', 'adaptive', 1],
  ['mb-right', 'mb', 'classic', 1],
  ['mb-right', 'sa', 'adaptive', 1],
  ['mb-right', 'sa', 'classic', 1],
  ['mb-right', 'gemara', 'adaptive', 1],
  ['mb-right', 'parallel', 'adaptive', 1],
  ['mb-right', 'regular', 'classic', 2],
  ['columns', 'regular', 'adaptive', 2],
  ['columns', 'regular', 'classic', 2],
  ['columns', 'mb', 'classic', 2]
]) {
  const { doc, meta } = example(name),
    base = JSON.parse(JSON.stringify(meta))
  base.settings.printLayout = false
  base.layout = { ...base.layout, ...JSON.parse(JSON.stringify(templateLayout(template, base.systems))) }
  Object.assign(base.layout.body, { engine: method, columns, crownGap: 3 })
  /** @type {Record<string, string>} */
  const was = {}
  for (const [id, values] of Object.entries(CHANGES)) {
    const next = JSON.parse(JSON.stringify(base)),
      L = next.layout
    for (const [k, v] of Object.entries(values))
      if (k[0] === '/') L[k.slice(1)] = v
      else L.body[k] = v
    for (const pref of ['lines', 'book']) {
      P.layoutEngine = pref
      const locked = itemLock(id, base.layout)
      // שורה פתוחה נבדקת רק עד שרואים שהיא עושה משהו: כך ידוע שההשוואה רואה שינוי
      if (!locked && worked.has(id)) continue
      for (const e of locked && pref === 'lines' ? ['lines', 'book'] : [pref]) {
        P.layoutEngine = e
        was[e] ||= await pagesOf(doc, base)
        const same = (await pagesOf(doc, next)) === was[e]
        if (locked) checked++
        if (locked && !same) moved.add([name, template, method, columns, id, pref, e].join(' '))
        if (!locked && !same) worked.add(id)
      }
    }
  }
}
P.layoutEngine = engine
o.checked = checked > 100
o.moved = [...moved]
o.silent = Object.keys(CHANGES).filter(id => !worked.has(id))

// ---- בחלון ----
addTab(makeTab(example('mb-right').doc, example('mb-right').meta))
await wait(600)
app.meta.settings.printLayout = false
app.metaChanged()
const body = app.meta.layout.body
body.crownLines = 7
runCommand('layout_settings')
await wait(400)
const top = () => [...document.querySelectorAll('.dlg')].at(-1)
const open = async topic => {
  top()
    .querySelector('[data-topic=' + topic + ']')
    .click()
  await wait(80)
}
const nameOf = l => l.firstChild?.textContent.trim()
/** השורות הנעולות, עם ההסבר שאחריהן */
const locked = () =>
  [...top().querySelectorAll('.set-topic label.l')].flatMap(l => {
    let n = l.closest('.lm-off')
    if (!n) return []
    const { inert } = n
    while (n && !n.classList.contains('lm-why')) n = n.nextElementSibling
    return nameOf(l) + ' | ' + (inert && !n.hidden ? n.textContent : '?')
  })
const field = name => [...top().querySelectorAll('.set-topic label.l')].find(l => nameOf(l) === name).nextElementSibling
await open('shape')
o.mb = locked()
// הערך השמור מוצג ולא משתנה
o.kept = [field('שורות פתיחה בדף גמרא').value, body.crownLines]
top().querySelector('[data-shape=gemara]').click()
await wait(300)
o.gemara = [app.meta.layout.template, locked()]
// שינוי של שורה אחת נועל אחרות מיד
const method = field('שיטת עימוד')
method.value = 'classic'
method.dispatchEvent(new Event('change', { bubbles: true }))
await wait(150)
o.classic = locked()
await open('notes')
o.notes = locked()
await open('page')
o.page = locked()
top().querySelector('.dlg-x').click()
await wait(150)

// מסמך בפריסת הדפסה עומד בדף רגיל, והתבנית ששמורה בו לא קובעת
app.meta.settings.printLayout = true
app.metaChanged()
runCommand('layout_settings')
await wait(400)
await open('shape')
o.print = locked()
await open('text')
o.printText = locked()
top().querySelector('.dlg-x').click()
o.sameReason = itemOff('crownLines', app.meta.layout) === itemLock('crownLines', app.meta.layout)
return o
