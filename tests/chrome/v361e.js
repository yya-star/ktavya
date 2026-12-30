// יציאה עם כמה מסמכים שלא נשמרו: תיבה לכל מסמך, ונשמרים רק המסומנים (השאר נשארים טיוטה)
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const mk = (title, text) => {
  const t = F.makeTab(
    schema.nodes.doc.create(null, [schema.nodes.paragraph.create({ id: 'p' + title }, schema.text(text))]),
    newDocMeta(title)
  )
  F.addTab(t)
  return t
}
const a = mk('ראשון', 'טקסט א'),
  b = mk('שני', 'טקסט ב')
for (const t of [a, b]) {
  F.switchTab(t)
  await w(100)
  app.view.dispatch(app.view.state.tr.insertText(' שינוי', 2))
  await w(50)
}
// קובץ מדומה: השמירה קוראת אותו חזרה לאימות, ולכן getFile מחזיר את מה שנכתב
const written = []
window.showSaveFilePicker = async o => {
  let text = ''
  return {
    name: o?.suggestedName || 'x.ktav',
    getFile: async () => new File([text], o?.suggestedName || 'x.ktav'),
    createWritable: async () => ({
      write: async d => {
        text = typeof d === 'string' ? d : await new Response(d).text()
        written.push(text)
      },
      close: async () => {}
    })
  }
}
let closed = false
window.close = () => (closed = true)
const dlg = () => [...document.querySelectorAll('.dlg')].pop()
const pr = F.exitApp()
await w(300)
const boxes = [...dlg().querySelectorAll('.exit-list input[type=checkbox]')]
const labels = [...dlg().querySelectorAll('.exit-list label')].map(l => l.textContent.split(' – ')[0].trim())
const r = {
  ours: labels.filter(l => l === 'ראשון' || l === 'שני'),
  allChecked: boxes.every(x => x.checked),
  buttons: [...dlg().querySelectorAll('.dlg-foot .btn')].map(x => x.textContent)
}
// משאירים מסומן רק את "ראשון"
boxes.forEach((x, i) => {
  if (labels[i] !== 'ראשון') {
    x.checked = false
    x.dispatchEvent(new Event('change'))
  }
})
;[...dlg().querySelectorAll('.dlg-foot .btn')].find(x => x.textContent === 'שמירת המסומנים ויציאה').click()
r.result = await Promise.race([pr, w(5000).then(() => 'pending')])
r.closed = closed
r.savedFirst = written.some(s => s.includes('קסט א'))
r.savedSecond = written.some(s => s.includes('קסט ב'))
r.dirty = { first: a.dirty, second: b.dirty }
return r
