// פריסת ההדפסה: החלוקה לעמודים תלויה בחיבור ובגודל התצוגה, ולא במה שקרה לפני כן.
// גובה של הערה שנמדד בתצוגה מוקטנת לא נשאר אחרי שהיא חוזרת ל־100%, ושינוי ההגדלה מעמד שוב גם בלי הקלדה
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
const ends = () => pw.pages.map(p => p.brk?.pos).join()
/** גובה כל ההערות, כפי שהעימוד האחרון השתמש בו */
const heights = () => JSON.stringify([...pw.lastHeights.row, ...pw.lastHeights.head])
const calm = async () => {
  for (let t = 0, was = ''; t < 40; t++) {
    await settle(400)
    const now = ends()
    if (pw.pages.length > 1 && now === was) return
    was = now
  }
}
const zoom = async z => {
  app.ui.zoomTo(z)
  await settle(900)
  await calm()
  return [ends(), heights()]
}
/** אותו חיבור, בלי שום דבר שנשמר מעימוד קודם */
const fresh = async () => {
  pw.hcache = new WeakMap()
  pw.headCache.clear()
  pw.padH = null
  pw.paginate(true)
  await calm()
  return [ends(), heights()]
}
const same = (a, b) => a.map((x, i) => x === b[i])

userPrefs.prefs.writeLayout = 'pages'
userPrefs.prefs.view = 'write'
addTab(makeTab(S.nodes.doc.create(null, Array.from({ length: 30 }, paragraph)), applyNewDocLayout(M.newDocMeta('ב'))))
pw.sync()
await calm()
const out = {}
await zoom(1)
const plain = await fresh()
const small = await zoom(0.79)
out.small = same(small, await fresh())
out.back = same(await zoom(1), plain)
// הקלדה בתצוגה מוקטנת וחזרה ממנה: כמו עימוד של החיבור מההתחלה
await zoom(0.79)
app.view.dispatch(app.view.state.tr.insertText('ענן גשם ', 1))
await calm()
out.typed = same(await zoom(1), await fresh())
out.ratio = pw.ratio()
for (const tab of app.tabs) tab.dirty = false
return out
