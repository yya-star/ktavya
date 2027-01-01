// יוצר התבניות: שינוי של "כותרות הצד" מסיר באותה פעולה את העיצוב הנפרד לעמודים זוגיים ואי־זוגיים, שאין לו פקד ביוצר.
// ביטול אחד מחזיר הכול, שינוי של הגדרה אחרת לא נוגע בו, וסגירה בלי שמירה לא משנה את החיבור
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { myLayouts } = await import('ky/src/io/layoutstore.js')
const wait = (ms = 150) => new Promise(r => setTimeout(r, ms))
const dlg = () => document.querySelector('.maker-dlg')
const press = (root, text) => [...root.querySelectorAll('button')].find(b => b.textContent.includes(text)).click()
const field = name =>
  [...dlg().querySelectorAll('.set-content select, .set-content input')].find(
    x => (x.getAttribute('aria-label') || x.closest('label')?.textContent || '').trim() === name
  )
const set = (x, value) => {
  if (x.type === 'checkbox') x.checked = value
  else x.value = value
  for (const t of ['input', 'change']) x.dispatchEvent(new Event(t, { bubbles: true }))
}
const option = value => [...dlg().querySelectorAll('.set-content option')].find(x => x.value === value).parentElement
const start = async () => {
  const { doc, meta } = example('mb-right')
  meta.layout.marks = {
    toraniRule: 'dots',
    sideHead: {
      side: 'left',
      look: 'plain',
      align: '',
      color: '',
      bold: false,
      mirror: false,
      font: '',
      size: 0,
      at: 'line'
    },
    sideHeadOdd: { look: 'box' },
    sideHeadEven: { side: 'right' }
  }
  addTab(makeTab(doc, meta))
  await wait()
  runCommand('layout_maker')
  await wait()
  press(dlg(), 'כל ההגדרות')
  dlg().querySelector('[data-topic=gaps]').click()
  await wait(50)
}
let n = 0
// מה נשמר בתבנית אחרי השינוי
const saved = async act => {
  await start()
  act()
  const name = 'תבנית ' + ++n
  press(dlg(), 'שמירת התבנית')
  await wait(50)
  set(dlg().querySelector('.lm-topic input[type=text]'), name)
  press(dlg(), 'שמירת התבנית')
  for (let i = 0; i < 40 && dlg(); i++) await wait(50)
  const M = myLayouts().find(r => r.name === name)?.layout.marks
  return M && { keys: Object.keys(M).sort().join(' '), side: M.sideHead?.side, bold: M.sideHead?.bold }
}
const o = {}
o.untouched = await saved(() => {})
o.place = await saved(() => set(field('צד'), 'right'))
o.twice = await saved(() => {
  set(field('צד'), 'right')
  set(field('מודגש'), true)
})
o.undone = await saved(() => {
  set(field('צד'), 'right')
  press(dlg(), 'ביטול שינוי')
})
o.byDoc = await saved(() => set(option('own'), 'doc'))
o.byDocUndone = await saved(() => {
  set(option('own'), 'doc')
  press(dlg(), 'ביטול שינוי')
})
o.otherMark = await saved(() => set(option('thickthin'), 'full'))

await start()
const before = JSON.stringify(app.meta)
set(field('צד'), 'right')
dlg().querySelector('.dlg-x').click()
await wait()
press(document.querySelector('.dlg.small'), 'סגירה בלי שמירה')
await wait()
o.closed = [!dlg(), JSON.stringify(app.meta) === before, Object.keys(app.meta.layout.marks).length]
return o
