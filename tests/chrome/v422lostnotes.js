// טיוטה וחיבור שנשמרו עם הערות מסוג שאינו ברשימת הסוגים: ההערות מודפסות, ושאר ההערות לא משתנות
const { docState } = await import('ky/src/ctx/doc.js')
const { services } = await import('ky/src/ctx/services.js')
const F = await import('ky/src/io/fileops.js')
const { parseFile, serializeTab } = await import('ky/src/io/storage.js')
const { restoreDraftTab } = await import('ky/src/io/fileops/restore.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const until = async test => {
  for (let i = 0; i < 200 && !test(); i++) await w(50)
  return test()
}
let text = ''
window.print = () => {
  text = document.getElementById('print-root').textContent
  window.dispatchEvent(new Event('afterprint'))
}
const notes = doc => {
  const list = []
  doc.descendants(n => void (n.type.name === 'note' && list.push([n.attrs.sys, n.textContent.trim().split(' ')[0]])))
  return list
}
const printed = async () => {
  text = ''
  services.ui.print()
  // במסמך הבדיקה יש ציור שלא מוצג, ועליו נשאלת שאלה
  await until(() => text || document.querySelector('.dlg.small .btn.pri'))
  if (!text) document.querySelector('.dlg.small .btn.pri').click()
  await until(() => text)
  const words = text.match(/(הערה|סיום)\d+/g) || []
  const all = notes(docState.view.state.doc)
  return { notes: all.length, printed: all.filter(([, word]) => words.includes(word)).length }
}
await F.openFile(new File([Uint8Array.from(atob(window.FIXW['notes4.docx']), c => c.charCodeAt(0))], 'notes4.docx'))
await w(1000)
const data = JSON.parse(JSON.stringify(serializeTab(docState.tab, docState.view.state)))
const before = notes(docState.view.state.doc)
let n = 0
// כמו שנשמר קודם: כל הערת שוליים שלישית בסוג שאינו ברשימה
const spoil = node => {
  if (node.type === 'note' && node.attrs.sys !== 's5' && n++ % 3 === 0) node.attrs.sys = 's77'
  ;(node.content || []).forEach(spoil)
}
spoil(data.doc)
const json = JSON.stringify(data),
  spoiled = (json.match(/"s77"/g) || []).length
const fixed = notes(parseFile(json).doc)
const kept = fixed.every(([sys, word], i) => word === before[i][1] && (sys === before[i][0] || sys === 's4'))
F.addTab(restoreDraftTab('lostnotes', { docId: 'lostnotes', title: 'טיוטה', json }))
await w(1000)
const draft = await printed()

// העימוד עצמו לא מדלג על הערה בלי מקום, בכל סוג חיבור ובשני המנועים
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const note = (i, sys) =>
  S.nodes.note.create({ id: 'n' + i, sys }, S.nodes.paragraph.create({ id: 'np' + i }, S.text('הערה' + i + ' ענף')))
const KINDS = ['s1', 's4', 's77', 's2', 's78']
const book = S.nodes.doc.create(
  null,
  Array.from({ length: 10 }, (_, i) =>
    S.nodes.paragraph.create({ id: 'p' + i }, [S.text('נהר שדה הר עץ '), note(i + 1, KINDS[i % 5]), S.text(' אבן.')])
  )
)
const count = async (template, change) => {
  const meta = M.newDocMeta('בדיקה')
  M.switchTemplate(meta, template)
  change?.(meta)
  const measure = document.createElement('div'),
    pages = document.createElement('div')
  document.body.append(measure, pages)
  const asked = JSON.stringify(meta),
    { pages: made } = await layoutDocument(book, meta, measure, pages),
    words = new Set(pages.textContent.match(/הערה\d+/g))
  measure.remove()
  pages.remove()
  return [words.size, made.length > 0, JSON.stringify(meta) === asked]
}
// סוג שברשימה ואינו באף מדור
const homeless = meta => {
  for (const s of meta.layout.sections) s.systems = s.systems.filter(id => id !== 's2')
}
const hidden = meta => {
  meta.layout.sections.find(s => s.systems.includes('s2')).position = 'hidden'
}
const engine = userPrefs.prefs.layoutEngine,
  layouts = {}
for (const e of ['lines', 'book']) {
  userPrefs.prefs.layoutEngine = e
  for (const t of ['regular', 'mb', 'sa', 'parallel']) layouts[e + ' ' + t] = [await count(t), await count(t, homeless)]
  layouts[e + ' hidden'] = await count('mb', hidden)
}
userPrefs.prefs.layoutEngine = engine
return {
  spoiled: spoiled > 5,
  unknown: fixed.filter(([sys]) => sys === 's77').length,
  kept,
  draft,
  notes: before.length,
  layouts
}
