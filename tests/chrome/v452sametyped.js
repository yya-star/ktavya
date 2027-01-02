// פריסת ההדפסה, טקסט בטור אחד והערות בטורים: אחרי כל הקלדה העמודים נגמרים באותם מקומות כמו בעימוד מחדש של כל החיבור,
// ואף עמוד לא יוצא גבוה מהדף (capCut – תיקון של עמוד שגלש)
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { addTab, makeTab } = await import('ky/src/io/fileops.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const VOC = 'ענן גשם שלג קשת נחל עמק הר שביל אבן חול גלים רוח שמש ירח כוכב'.split(' ')
const pw = app.pageWrite
let seed = 9,
  n = 0
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  words = count =>
    Array.from({ length: Math.max(1, Math.round(count)) }, () => VOC[Math.floor(rnd() * VOC.length)]).join(' ')
const kinds = [
  ['s1', 0.5, 45],
  ['s2', 0.45, 40],
  ['s3', 0.25, 14],
  ['s4', 0.2, 12]
]
const paragraph = (_, i) => {
  const kids = []
  for (let j = 0; j < 4; j++)
    for (const [sys, chance, long] of kinds) {
      kids.push(S.text(words(3 + rnd() * 9) + ' '))
      if (rnd() < chance)
        kids.push(S.nodes.note.create({ id: 'n' + ++n, sys }, S.text(words(2 + rnd() ** 2 * long * 2))), S.text(' '))
    }
  return S.nodes.paragraph.create({ id: 'p' + i }, kids)
}
const doc = S.nodes.doc.create(null, Array.from({ length: 90 }, paragraph))
addTab(makeTab(doc, applyNewDocLayout(M.newDocMeta('בדיקה'))))
userPrefs.prefs.writeLayout = 'pages'
userPrefs.prefs.view = 'write'
pw.sync()

const ends = () => pw.pages.map(p => p.brk?.pos).join()
// תיקון של עמוד שגלש רץ אחרי הציור, ולכן מחכים עד שהגבולות לא משתנים
const calm = async () => {
  for (let t = 0, was = ''; t < 40; t++) {
    await settle(300)
    const now = ends()
    if (pw.pages.length > 9 && now === was) return now
    was = now
  }
  return 'לא נרגע'
}
const again = async () => {
  pw.paginate(true)
  return calm()
}
await calm()
await again()
const long = pw.pages.length > 25
let same = 0,
  partial = 0,
  cuts = 0
for (let k = 0; k < 8; k++) {
  const { view } = app,
    $at = view.state.doc.resolve(Math.floor(rnd() * view.state.doc.content.size))
  view.dispatch(view.state.tr.insertText(words(12) + ' ', k % 2 && $at.depth ? $at.before(1) + 1 : 1))
  const typed = await calm()
  if (!pw.lastInfo.full) partial++
  cuts += pw.capCut.size
  if (typed === (await again())) same++
  cuts += pw.capCut.size
}
for (const tab of app.tabs) tab.dirty = false
return { long, same, partial, cuts }
