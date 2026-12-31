// "מקום ומראה" בתצוגת העימוד של מסמך Word (ui/pages/wordlayoutpanel.js): הבחירה משנה את העמוד, נרשמת בקובץ ונקראת ממנו
// אחרי סגירה ופתיחה; ביטול אחד מחזיר; הטקסט, הסגנונות והצבעים זהים; בלי בחירה הקובץ לא מקבל רשומה; שדה זר ברשומה נשמר
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { events } = await import('ky/src/ctx/events.js')
const { zipSync, strToU8 } = await import('fflate')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { runCommand } = await import('ky/src/commands.js')
const { serializeTab, parseFile } = await import('ky/src/io/storage.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const src = Uint8Array.from(atob(window.FIXW['notes4.docx']), c => c.charCodeAt(0))
const partsOf = async bytes => {
  const read = zipParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
    all = {}
  for (const name of read.names()) all[name] = await read(name, true)
  return all
}
const dec = new TextDecoder()
const saved = async () => (await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg)).bytes
const open = async bytes => {
  await F.openFile(new File([bytes], 'choices.docx'))
  await wait(600)
}
const recordOf = parts => {
  const name = Object.keys(parts).find(
    n => /item\d+\.xml$/.test(n) && dec.decode(parts[n]).includes('urn:roshem:layout')
  )
  return name
    ? new DOMParser().parseFromString(dec.decode(parts[name]), 'application/xml').documentElement.textContent
    : null
}
/** החלקים שהשתנו או נוספו */
const changed = (a, b) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(n => !a[n] || !b[n] || a[n].join() !== b[n].join()).sort()
const ready = async act => {
  const done = events.once('word-layout-ready', 20000)
  await act()
  return !!(await done)
}
const { wordLayoutView } = await import('ky/src/ui/pages/wordlayout.js')
const show = () => ready(() => document.querySelector('.wb-layout').click())
const field = (sys, k) => document.querySelector(`.wl-choices [data-choice="${sys}.${k}"]`)
const pick = (sys, k, v) =>
  ready(() => {
    const f = field(sys, k)
    f.focus()
    if (f.type === 'checkbox') f.checked = v
    else f.value = String(v)
    f.dispatchEvent(new Event('change', { bubbles: true }))
  })
// המזהים של פסקאות ושל אובייקטים אקראיים בכל פתיחה
const bare = json => json.replace(/"(?:id|key)":"[^"]*"/g, '')
const place = () =>
  Object.fromEntries(
    wordLayoutView()
      .shown.meta.layout.sections.filter(s => s.systems.length)
      .map(s => [s.systems[0], [s.position, s.columns, s.fontSize, s.showTitle].join(' ')])
  )
app.prefs.wordLayout = true
await open(src)
events.emit('word-layout')
const out = {},
  before = await partsOf(await saved()),
  text = () => JSON.stringify(app.view.state.doc.toJSON())
await show()
document.querySelector('.wl-choose').click()
out.rows = [...document.querySelectorAll('.wl-choices strong')].map(e => e.textContent)
const start = place(),
  doc = text()
// פתיחת החלון והחלפת תבנית אינן בחירה שנרשמת
await ready(() => {
  const s = document.querySelector('.wl-pane select')
  s.value = 'gemara'
  s.dispatchEvent(new Event('change'))
})
out.noChoice = {
  parts: changed(before, await partsOf(await saved())),
  dirty: app.tab.dirty,
  note: document.querySelector('.wl-note').textContent
}
// בחירה אחת: הפירוש שעמד שם עובר, ושניהם נרשמים
const gemara = place()
await pick('w3', 'place', 'inner')
out.swap = {
  before: gemara,
  after: place(),
  dirty: app.tab.dirty,
  note: document.querySelector('.wl-note').textContent
}
out.focus = document.activeElement.dataset.choice
const parts = await partsOf(await saved())
out.record = JSON.parse(recordOf(parts))
out.parts = changed(before, parts)
out.docSame = text() === doc
// ביטול אחד, וחזרה עליו
await ready(() => runCommand('undo'))
out.undo = {
  same: JSON.stringify(place()) === JSON.stringify(gemara),
  parts: changed(before, await partsOf(await saved()))
}
await ready(() => runCommand('redo'))
out.redo = place().w3
await pick('w1', 'size', 12)
await pick('wf', 'cols', 3)
await pick('w2', 'title', true)
await pick('wf', 'mark', 'alpha')
await pick('w2', 'place', 'hidden')
const chosen = place(),
  marks = () =>
    wordLayoutView()
      .shown.meta.systems.map(s => s.markFmt)
      .join()
out.chosen = [chosen, marks()]
// שמירה, סגירה ופתיחה
const file = await saved(),
  was = marks()
const draft = parseFile(JSON.stringify(serializeTab(app.tab, app.view.state)))
out.draft = draft.meta.word.layoutRecord === app.meta.word.layoutRecord
await F.closeTab(app.tab, { force: true })
await open(file)
await show()
document.querySelector('.wl-choose').getAttribute('aria-pressed') === 'true' ||
  document.querySelector('.wl-choose').click()
out.reopened = {
  template: document.querySelector('.wl-pane select').value,
  same: JSON.stringify(place()) === JSON.stringify(chosen) && marks() === was,
  text: bare(text()) === bare(doc),
  // בלי בחירה חדשה הקובץ נשמר כמו שהוא
  parts: changed(await partsOf(file), await partsOf(await saved()))
}
// בחירה נוספת בקובץ שכבר יש בו רשומה: אותו חלק, בלי חלק נוסף
await pick('w2', 'place', 'bottom')
out.again = changed(await partsOf(file), await partsOf(await saved()))
// רשומה של תוכנה אחרת עם שדות זרים, ורשומה פגומה
const own = async rec => {
  const files = await partsOf(src)
  files['customXml/item7.xml'] = strToU8(`<layout xmlns="urn:roshem:layout">${rec}</layout>`)
  // התצוגה כבר פתוחה, ועוברת למסמך החדש
  await ready(() => open(zipSync(files)))
}
await own('{"v":9,"template":"sa","later":{"a":[1,2]},"systems":{"sa|אחר":{"x":1},"sa|סגנון זר ב":{"zz":5}}}')
await pick('w2', 'cols', 2)
out.foreign = JSON.parse(recordOf(await partsOf(await saved())))
await own('לא JSON')
const f = field('w1', 'cols')
f.value = '3'
f.dispatchEvent(new Event('change', { bubbles: true }))
await wait(200)
out.broken = { kept: recordOf(await partsOf(await saved())), value: field('w1', 'cols').value }
out.start = start
return out
