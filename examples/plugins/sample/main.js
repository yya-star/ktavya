// window.ktavya – הספרייה שכתביא נותנת לכל תוסף. כל קריאה מחזירה Promise.
const $ = id => document.getElementById(id)

async function showSelection(sel) {
  sel ??= await ktavya.doc.selection()
  $('sel').textContent = sel.empty ? '(אין בחירה)' : sel.text
}

async function start() {
  for (const s of await ktavya.doc.systems()) $('system').append(new Option(s.name, s.id))
  await showSelection()
  ktavya.on('selection', showSelection)
  $('insert').onclick = () => ktavya.edit.insertText($('text').value)
  $('note').onclick = () => ktavya.edit.insertNote($('system').value, $('text').value)
}

start().catch(e => (document.body.textContent = 'שגיאה: ' + e.message))

// פקודה (מהרצועה, F2 או הקיצור): סימון כל ה"ה׳" בחיבור; לחיצה על סימון – מעבר אליו
ktavya.on('command', async ({ id }) => {
  if (id !== 'mark-hey') return
  const marks = []
  for (const p of await ktavya.doc.paragraphs())
    for (let i = p.text.indexOf('ה׳'); i >= 0; i = p.text.indexOf('ה׳', i + 2))
      marks.push({
        para: p.key,
        start: i,
        end: i + 2,
        id: p.key + ':' + i,
        style: 'dotted',
        title: 'נמצא בתוסף לדוגמה'
      })
  const n = await ktavya.marks.set(marks)
  ktavya.ui.toast(n ? 'סומנו ' + n : 'לא נמצא')
})
ktavya.on('mark', ({ id }) => {
  const [para, at] = id.split(':')
  ktavya.doc.goto(para, Number(at))
})
