// פריסת ההדפסה: כששורה אחת מביאה כמה הערות ארוכות, כמה מהן ממשיכות בעמוד הבא, אחת לכל היותר מכל סוג (pagewrite/manynotes.js).
// כל הערה מתחילה בעמוד של הציון שלה ומוצגת כולה, אף עמוד לא גולש, וההמשך נערך במקומו
const { app } = await import('ky/src/ctx.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { addTab, makeTab } = await import('ky/src/io/fileops.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { NotesAcc } = await import('ky/src/ui/pages/pagewrite/notesacc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const VOC = 'ענן גשם שלג קשת נחל עמק הר שביל אבן חול גלים רוח שמש ירח כוכב'.split(' ')
const pw = app.pageWrite
let seed = 5,
  n = 0
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  words = count =>
    Array.from({ length: Math.max(1, Math.round(count)) }, () => VOC[Math.floor(rnd() * VOC.length)]).join(' ')
const kinds = [
  ['s1', 0.5, 70],
  ['s2', 0.5, 70],
  ['s3', 0.3, 40],
  ['s4', 0.3, 40]
]
// ההערות של כמה סוגים עומדות באותה שורה
const paragraph = (_, i) => {
  const kids = []
  for (let j = 0; j < 3; j++) {
    kids.push(S.text(words(14 + rnd() * 20) + ' '))
    for (const [sys, chance, long] of kinds)
      if (rnd() < chance)
        kids.push(S.nodes.note.create({ id: 'n' + ++n, sys }, S.text(words(2 + rnd() * long))), S.text(' '))
  }
  return S.nodes.paragraph.create({ id: 'p' + i }, kids)
}
const ends = () => pw.pages.map(p => p.brk?.pos).join()
const calm = async () => {
  for (let t = 0, was = ''; t < 40; t++) {
    await settle(300)
    const now = ends()
    if (pw.pages.length > 1 && now === was) return now
    was = now
  }
  return 'לא נרגע'
}
const open = async kids => {
  addTab(makeTab(S.nodes.doc.create(null, kids), applyNewDocLayout(M.newDocMeta('בדיקה'))))
  userPrefs.prefs.writeLayout = 'pages'
  userPrefs.prefs.view = 'write'
  pw.sync()
  await calm()
}
/** מה לא תקין בעמודים: הערה שלא מוצגת כולה או לא מתחילה בעמוד של הציון, שתיים מסוג אחד שממשיכות, ועמוד שגולש */
const faults = () => {
  const acc = new NotesAcc(pw.lastHeights),
    shown = new Map(),
    { contentH } = pw.geom(),
    out = { part: 0, away: 0, twice: 0, long: 0 }
  pw.pages.forEach((page, k) => {
    const from = k ? pw.pages[k - 1].brk.pos : 0,
      to = page.brk?.pos ?? Infinity,
      going = page.notes.filter(x => x.count != null).map(x => x.sys)
    if (new Set(going).size < going.length) out.twice++
    for (const x of page.notes) {
      if (!x.from && (x.pos < from || x.pos >= to)) out.away++
      if ((shown.get(x.id) || 0) !== (x.from || 0)) out.part++
      shown.set(x.id, x.count == null ? acc.lines(x) : (x.from || 0) + x.count)
    }
    const box = pw.pageEls.get(page.uid).notesBox
    if (page.endY - page.y0 + (box.hidden ? 0 : box.offsetHeight) - contentH > 1) out.long++
  })
  for (const x of pw.noteById.values()) if (shown.get(x.id) !== acc.lines(x)) out.part++
  return out
}

await open(Array.from({ length: 70 }, paragraph))
pw.paginate(true)
await calm()
const several = pw.pages.findIndex(p => p.carryOut?.also),
  first = faults()

// עריכה בחלק השני שממשיך לעמוד: לחיצה עליו, והאות נכנסת להערה
const part = pw.pages[several].carryOut.also[0],
  clip = pw.pageEls.get(pw.pages[several + 1].uid).notesBox.querySelector(`.pw-clip[data-nid="${part.n.id}"]`)
clip.scrollIntoView({ block: 'center' })
await settle(300)
const at = clip.getBoundingClientRect(),
  textOf = id => {
    let text = ''
    app.view.state.doc.descendants(x => void (x.attrs.id === id && (text = x.textContent)))
    return text
  },
  before = textOf(part.n.id)
clip.dispatchEvent(
  new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: at.right - 30, clientY: at.top + 8 })
)
await settle(200)
const inner = pw.live?.innerView,
  caret = inner?.state.selection.head,
  here = !!inner && clip.contains(inner.dom)
inner?.dispatch(inner.state.tr.insertText('אאא', caret))
await calm()
const edited = textOf(part.n.id),
  typed = ends()
pw.paginate(true)
const same = typed === (await calm())
const after = faults()

// שורה אחרונה בחיבור שההערות שלה ארוכות מעמוד: ההמשך בעמודים של הערות בלבד
const tall = kinds.slice(0, 3).map(([sys]) => S.nodes.note.create({ id: 'n' + ++n, sys }, S.text(words(900))))
await open([
  S.nodes.paragraph.create({ id: 'a' }, S.text(words(150))),
  S.nodes.paragraph.create({ id: 'b' }, [S.text(words(4) + ' '), ...tall.flatMap(x => [x, S.text(' ')])])
])
const last = faults()
for (const tab of app.tabs) tab.dirty = false
return {
  several: several > 0,
  first,
  here,
  inside: caret > 20,
  edited: edited.length === before.length + 3 && edited.includes('אאא'),
  same,
  after,
  last
}
