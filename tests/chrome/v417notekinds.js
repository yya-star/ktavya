// סגנונות ההערה של מסמך Word פתוח (word/wordmode/notesystems.js): כל סגנון הוא סוג הערות, גם בשם זר. המספור והעמודים נשארים
// כמו ב־Word, והמרה לחיבור נשארת כמו שהייתה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { docs } = window.NOTEDOCS.expected
const wait = ms => new Promise(r => setTimeout(r, ms))
const { fillScopes } = await import('ky/src/ui/shell/findscope.js')
// הסוגים ברשימת ההיקף של החיפוש
const findKinds = () => {
  const select = document.createElement('select')
  fillScopes(select, 'all')
  return [...select.querySelectorAll('optgroup option')].map(x => x.textContent)
}
const out = {}
const notesOf = doc => {
  const all = []
  doc.descendants(n => (n.type.name === 'note' ? all.push(n) && false : true))
  return all
}
for (const [name, want] of Object.entries(docs)) {
  const bytes = Uint8Array.from(atob(window.NOTEDOCS.files[name]), c => c.charCodeAt(0))
  await F.openFile(new File([bytes], name))
  await wait(700)
  const o = (out[name] = {}),
    notes = notesOf(app.view.state.doc),
    sys = id => app.meta.systems.find(s => s.id === id)
  // כל הערה בסוג שלה, כמו ברשימה הצפויה לשלוש התוכנות
  o.kinds = notes.map(n => [sys(n.attrs.sys)?.name, app.labels.get(n.attrs.id).mark])
  o.same = notes.every((n, i) =>
    want.notes[i].system ? sys(n.attrs.sys).name === want.notes[i].system : n.attrs.sys === 's5'
  )
  o.colors = app.meta.systems.filter(s => s.word).map(s => [s.name, s.color, s.series])
  // אזור אחד של הערות שוליים בעמוד, לפי סדר המספרים
  o.areas = [...document.querySelectorAll('.pw-notes')].map(e =>
    [...e.querySelectorAll('.pw-sys')].map(a => [...a.querySelectorAll('.pw-lab')].map(l => l.textContent).join(' '))
  )
  o.find = findKinds()
  if (name === 'notes-foreign.docx') {
    await F.convertWord()
    await wait(300)
    o.converted = [!app.meta.word, new Set(notesOf(app.view.state.doc).map(n => n.attrs.sys)).size]
    o.convertedSystems = app.meta.systems.map(s => s.id)
  }
  if (name === 'notes-own.docx') {
    // סגנון "רושם – …" נשאר סוג הערות גם אחרי ההמרה, וקיים ברשימת הסוגים של החיבור
    await F.convertWord()
    await wait(300)
    o.converted = notesOf(app.view.state.doc).map(n => app.meta.systems.find(s => s.id === n.attrs.sys)?.name)
    o.left = app.meta.systems.some(s => s.word || s.series)
    o.placed = app.meta.systems.every(s => app.meta.layout.sections.some(x => x.systems.includes(s.id)))
  }
}
return out
