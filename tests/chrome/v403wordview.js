// תצוגת עימוד של מסמך Word פתוח (ui/pages/wordlayout.js): בלי ההעדפה אין כפתור; עם ההעדפה – העמודים ליד העורך, מתעדכנים אחרי
// כתיבה, לחיצה בעמוד מביאה את הסמן למקום המקביל בפסקה ובהערה, מה שלא מוצג במלואו נאמר, ושמירה אחרי פתיחה וסגירה נותנת אותם בתים
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { events } = await import('ky/src/ctx/events.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const open = async name => {
  await F.openFile(new File([b64(window.FIXW[name])], name))
  await wait(900)
}
await open('notes4.docx')
// התוכן של כל חלק בקובץ, לפי הסדר. הקובץ עצמו כולל גם את שעת השמירה
const { zipParts } = await import('ky/src/io/docx/parts.js')
const bytes = async () => {
  const { bytes } = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg),
    read = zipParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
    all = []
  for (const name of read.names()) all.push(name, [...(await read(name, true))].join())
  return all.join('|')
}
const button = () => document.querySelector('.word-bar .wb-layout'),
  pane = () => document.querySelector('.wl-pane'),
  text = () => [...document.querySelectorAll('.wl-pane .page')].map(p => p.textContent).join(' ')
const ready = async act => {
  const done = events.once('word-layout-ready', 20000)
  act()
  return !!(await done)
}
const out = { off: { button: !!button(), pane: !!pane() } }
const before = await bytes(),
  dirty = app.tab.dirty
app.prefs.wordLayout = true
events.emit('word-layout')
out.on = { button: !!button(), pane: !!pane() }
out.opened = await ready(() => button().click())
const view = await import('ky/src/ui/pages/wordlayout.js')
const draw = () => view.wordLayoutView().result.pages.forEach((_, i) => view.wordLayoutView().result.draw?.(i))
draw()
out.view = {
  note: pane().querySelector('.wl-note').textContent,
  template: pane().querySelector('select').value,
  pages: document.querySelectorAll('.wl-pane .page').length > 1,
  pressed: button().getAttribute('aria-pressed'),
  beside: pane().offsetWidth > 200 && document.querySelector('.editor-pane').offsetWidth > 200,
  fits: pane().scrollWidth <= pane().clientWidth + 1
}
pane().querySelector('.wl-gaps').click()
await wait(100)
out.gaps = [...document.querySelectorAll('.menu button, .menu [role=menuitem]')].map(b => b.textContent.trim())
document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
document.querySelectorAll('.menu').forEach(m => m.remove())

// לחיצה על תחילת מילה בעמוד
const clickOn = async word => {
  const walk = document.createTreeWalker(pane().querySelector('.pages-wrap'), NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const i = n.textContent.indexOf(word)
    if (i < 0 || n.parentElement.closest('.phead,.rhead,.fhead,.shead')) continue
    n.parentElement.scrollIntoView({ block: 'center' })
    await wait(80)
    const r = document.createRange()
    r.setStart(n, i)
    r.setEnd(n, i + 1)
    const box = r.getBoundingClientRect()
    // כתב מימין לשמאל: תחילת האות בצד ימין שלה
    n.parentElement.dispatchEvent(
      new MouseEvent('click', { bubbles: true, clientX: box.right - 1, clientY: (box.top + box.bottom) / 2 })
    )
    await wait(250)
    const inner = docState.activeInner?.innerView,
      { $from } = (inner || app.view).state.selection
    return {
      note: !!inner,
      after: $from.parent.textBetween($from.parentOffset, $from.parent.content.size, '', '~').slice(0, 9)
    }
  }
  return null
}
const words = () => app.view.state.doc.textBetween(0, app.view.state.doc.content.size, ' ')
// מילה באמצע פסקה, אחרי ציון של הערה; בפסקה ממוספרת; אחרי תמונה; אחרי תיבת טקסט; בתא; ובהערה
out.clicks = {
  body: await clickOn('פסקה10'),
  numbered: await clickOn('משנה'),
  picture: await clickOn('אחרי'),
  box: await clickOn('סוף'),
  cell: await clickOn('תא2'),
  note: await clickOn('הערה12'),
  end: await clickOn('סיום2')
}
const { closeNote } = await import('ky/src/editor/notes.js')
if (docState.activeInner) closeNote(docState.activeInner)
out.same = { bytes: (await bytes()) === before, dirty: app.tab.dirty === dirty }
// כתיבה בעורך
out.typed = await ready(() => app.view.dispatch(app.view.state.tr.insertText('מילהחדשה ', 1)))
draw()
out.typedShown = text().includes('מילהחדשה')
// תבנית אחרת
const select = pane().querySelector('select')
out.templates = {}
for (const t of ['regular', 'gemara', 'parallel']) {
  const ok = await ready(() => {
    select.value = t
    select.dispatchEvent(new Event('change'))
  })
  draw()
  const lost = [...words().matchAll(/(?:פסקה|תא)\d+/g)].map(m => m[0]).filter(w => !text().includes(w))
  for (let i = 1; i <= 22; i++) if (!text().includes('הערה' + i)) lost.push('הערה' + i)
  out.templates[t] = { ok, lost }
}
// סגירה ופתיחה בלי שינוי, ואז שמירה
const again = await bytes()
button().click()
await wait(200)
out.closed = {
  pane: !!pane(),
  measure: !!document.querySelector('.wl-measure'),
  pressed: button().getAttribute('aria-pressed')
}
await ready(() => button().click())
button().click()
out.saveAfter = (await bytes()) === again
// כיבוי המתג סוגר, ולשונית של חיבור רגיל סוגרת
await ready(() => button().click())
await F.newDoc()
await wait(400)
out.otherTab = !!pane()
F.switchTab(app.tabs.find(t => t.meta.word))
await wait(300)
await ready(() => button().click())
app.prefs.wordLayout = false
events.emit('word-layout')
out.offAgain = { button: !!button(), pane: !!pane() }
return out
