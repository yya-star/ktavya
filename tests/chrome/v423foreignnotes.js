// מסמך Word שהופך לחיבור, ובו שלושה סגנונות הערה זרים (tests/shared/notes-foreign.docx): לפני ההמרה בוחרים מה יהיה כל סגנון
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const file = name => new File([Uint8Array.from(atob(window.NOTEDOCS.files[name]), c => c.charCodeAt(0))], name)
const open = async name => {
  await F.openFile(file(name))
  await wait(700)
}
const notes = () => {
  const all = []
  app.view.state.doc.descendants(n => (n.type.name === 'note' ? all.push(n) && false : true))
  return all.map(n => [
    app.meta.systems.find(s => s.id === n.attrs.sys)?.name,
    app.labels.get(n.attrs.id)?.mark,
    n.textContent.replace(/\s+/g, ' ').trim()
  ])
}
const text = () => app.view.state.doc.textBetween(0, app.view.state.doc.content.size, '\n', '')
const rows = host =>
  [...host.querySelectorAll('.foreign-notes .br-row')].map(r => [
    r.querySelector('.l').textContent,
    r.querySelector('select').value,
    [...r.querySelectorAll('option')].map(o => o.textContent)
  ])
const box = () => [...document.querySelectorAll('.dlg-back')].at(-1)
const button = (host, label) => [...host.querySelectorAll('button')].find(b => b.textContent === label)
const placed = () => app.meta.systems.every(s => app.meta.layout.sections.some(x => x.systems.includes(s.id)))
const out = {}

// ביטול: המסמך נשאר מסמך Word
await open('notes-foreign.docx')
const before = [notes().map(n => n[2]), text()]
app.file.convertWord()
await wait(200)
out.rows = rows(box())
button(box(), 'ביטול').click()
await wait(300)
out.cancelled = !!app.meta.word

// בחירה לכל סגנון: שניים חדשים ואחד בתוך הערות השוליים
app.file.convertWord()
await wait(200)
const pick = [...box().querySelectorAll('.foreign-notes select')]
pick[1].value = 'הערות שוליים'
button(box(), 'המרה').click()
await wait(600)
out.word = !!app.meta.word
out.notes = notes().map(n => n.slice(0, 2))
out.sameText = JSON.stringify([notes().map(n => n[2]), text()]) === JSON.stringify(before)
out.made = app.meta.systems.filter(s => s.nameSet).map(s => [s.name, s.color, s.role])
out.placed = placed()

// בלי סגנון זר אין שאלה
await open('notes-own.docx')
app.file.convertWord()
await wait(600)
out.own = [!app.meta.word, document.querySelectorAll('.foreign-notes').length, notes().map(n => n[0])]

// כשהקובץ הופך לחיבור כבר בפתיחה, הבחירה היא בחלון ההמרה
const was = userPrefs.prefs.docxOpen
userPrefs.prefs.docxOpen = 'convert'
await open('notes-layout.docx')
userPrefs.prefs.docxOpen = was
const pane = document.querySelector('dialog.docx-preview')
out.preview = rows(pane)
button(pane, 'המרה לעותק רושם').click()
await wait(600)
out.previewNotes = notes().map(n => n.slice(0, 2))
out.previewPlaced = placed()
return out
