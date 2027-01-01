// קובץ Word ישן (‎.doc): נפתח כעותק בלי קשר לקובץ המקורי, עם העיצוב, ההערות, הרשימה, הטבלה, התמונה והטורים.
// קובץ עם סיסמה, ישן מדי או פגום מקבל הסבר, ושום לשונית לא נפתחת
const { app } = await import('ky/src/ctx.js')
const { openFile } = await import('ky/src/io/fileops/open.js')
const { readContent, kindOf } = await import('ky/src/io/fileops/foreign.js')
const { readDocument } = await import('ky/src/io/fileops/comparesource.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const bytes = Uint8Array.from(atob(window.OLDDOC), c => c.charCodeAt(0))
const fileOf = (data, name = 'ישן.doc') => new File([data], name)
// הקובץ שבמחשב: כל ניסיון לכתוב אליו נרשם
let written = 0
const handle = {
  kind: 'file',
  name: 'ישן.doc',
  getFile: async () => fileOf(bytes),
  createWritable: async () => written++,
  isSameEntry: async () => false
}
await openFile(fileOf(bytes), handle)
await w(1500)
const tab = app.tab,
  { doc } = app.view.state
const count = type => {
  let n = 0
  doc.descendants(x => void (x.type.name === type && n++))
  return n
}
const marked = mark => {
  let out = ''
  doc.descendants(x => void (x.marks.some(m => m.type.name === mark) && (out += x.text || '')))
  return out
}
const types = new Set()
doc.descendants(x => void types.add(x.type.name))
const opened = {
  kind: await kindOf(fileOf(bytes)),
  word: !!tab.meta.word,
  noHandle: !tab.handle,
  name: tab.fileName,
  text: doc.textBetween(0, doc.content.size, '|', ''),
  bold: marked('strong') || marked('bold'),
  notes: count('note'),
  types: [...types].sort().join(' '),
  warnings: tab.meta.word?.warnings
}
// הוספה במקום הסמן והשוואה קוראות אותו דבר
const text = d => d.textBetween(0, d.content.size, '|', '')
const inserted = await readContent(fileOf(bytes)),
  compared = await readDocument(fileOf(bytes))
const same = text(inserted.doc) === text(compared.doc) && text(inserted.doc).includes('מילים מודגשות')
// ראש המסמך שבתוך הקובץ: הסיסמה והגרסה כתובות בו
let fib = 0
while (bytes[fib] !== 0xec || bytes[fib + 1] !== 0xa5) fib += 512
const change = (at, value) => {
  const copy = bytes.slice()
  copy[fib + at] = value
  return copy
}
const tabs = app.tabs.length
const said = async (data, name) => {
  await openFile(fileOf(data, name))
  await w(200)
  const dlg = [...document.querySelectorAll('.dlg')].at(-1),
    title = dlg?.querySelector('h2, .dlg-title, .dlg-head')?.textContent.trim()
  dlg?.querySelector('.dlg-foot button, .pri')?.click()
  await w(200)
  return title
}
const advice = {
  locked: await said(change(11, bytes[fib + 11] | 1)),
  ancient: await said(change(3, 0).map((b, i) => (i === fib + 2 ? 0x65 : b))),
  cut: await said(bytes.slice(0, 900)),
  other: await said(new TextEncoder().encode('לא מסמך'))
}
return { opened, same, advice, noNewTabs: app.tabs.length === tabs, written }
