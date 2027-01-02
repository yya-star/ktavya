// רווח ריק מעל ההערות בפריסת ההדפסה (טקסט בטור אחד, הערות בשניים): כמעט אין עמוד שחסרות בו יותר משתי שורות, אף עמוד לא
// גולש, ופסקה שביקשו בה למנוע שורה בודדת לא משאירה שורה כזו
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { addTab, makeTab } = await import('ky/src/io/fileops.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const VOC = 'ענן גשם שלג קשת נחל עמק הר שביל אבן חול גלים רוח שמש ירח כוכב'.split(' ')
const pw = app.pageWrite

async function measure(widow) {
  let seed = 5,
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
    return S.nodes.paragraph.create({ id: 'p' + i, widow }, kids)
  }
  const doc = S.nodes.doc.create(null, Array.from({ length: 130 }, paragraph))
  addTab(makeTab(doc, applyNewDocLayout(M.newDocMeta('בדיקה'))))
  userPrefs.prefs.writeLayout = 'pages'
  userPrefs.prefs.view = 'write'
  pw.sync()
  for (let t = 0, was = ''; t < 40; t++) {
    await settle(300)
    const now = pw.pages.map(p => Math.round(p.fill || 0)).join()
    if (pw.pages.length > 9 && now === was) break
    was = now
  }
  const line = pw.bodyLh(app.view.dom) / (pw.ratio?.() || 1),
    inner = pw.pages.slice(0, -1),
    blank = inner.map(p => (p.fill || 0) / line),
    { contentH } = pw.geom(),
    notesH = p => pw.pageEls.get(p.uid).notesBox.offsetHeight
  return {
    pages: inner.length,
    over: blank.filter(b => b > 2.5).length,
    most: Math.max(...blank),
    longer: Math.max(...inner.map(p => p.endY - p.y0 + (p.notes.length ? notesH(p) : 0) - contentH))
  }
}
const loose = await measure(null),
  strict = await measure(true)
for (const tab of app.tabs) tab.dirty = false
return {
  long: loose.pages > 30,
  rare: loose.over * 12 <= loose.pages,
  noHole: loose.most < 6,
  noOverflow: loose.longer <= 1 && strict.longer <= 1,
  ownWidow: strict.over > loose.over
}
