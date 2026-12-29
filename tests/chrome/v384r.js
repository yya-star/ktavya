// סידור "עיצוב תורני" בארבע קבוצות עם תיבות סימון, וחלונות הסגנון והפסקה במסך אחד
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { TextSelection } = await import('prosemirror-state')
const { runCommand } = await import('ky/src/commands.js')
const { editStyleCard } = await import('ky/src/ui/styles/stylecard.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const o = {}
const marked = S.text('מקור', [S.marks.source.create()])
F.addTab(
  F.makeTab(
    S.nodes.doc.create(null, [
      S.nodes.paragraph.create({ id: 'a' }, S.text('אמר רבי יוחנן בשם רבי שמעון. כך הוא הדין')),
      S.nodes.paragraph.create({ id: 'b' }, [S.text('פסקה שנייה '), marked, S.text(' וסוף')])
    ]),
    M.newDocMeta('סידור')
  )
)
await wait(400)
app.prefs.ribbonTab = 'torah'
app.emit('ribbon')
await wait()
o.groups = [...document.querySelectorAll('.ribbon .rgroup')].map(g => g.dataset.g)
const attrs = () => {
  const a = app.view.state.doc.child(0).attrs
  return [a.lead, a.leadEnd, a.dropcap, a.firstIndent, a.indent2, a.indent, a.lastCenter, a.ending]
}
const at = pos => app.view.dispatch(app.view.state.tr.setSelection(TextSelection.create(app.view.state.doc, pos)))
const box = kind => $('.ribbon [data-check=' + kind + ']')
const shown = kind => [box(kind).getAttribute('aria-checked'), box(kind).querySelector('.lbl').textContent]
const click = async kind => {
  box(kind).click()
  await wait(80)
  return [...shown(kind), JSON.stringify(attrs())]
}
const choose = async (kind, text) => {
  box(kind).parentElement.querySelector('.split-more').click()
  await wait(80)
  ;[...document.querySelectorAll('.menu .mi')].find(m => m.textContent.includes(text)).click()
  await wait(80)
  return [...shown(kind), JSON.stringify(attrs())]
}
at(3)
await wait(80)
o.start = ['lead', 'dropcap', 'indent', 'last', 'goblet'].map(k => shown(k)[0]).join()
o.lead = [await click('lead'), await choose('lead', 'שתי מילים'), await click('lead'), await click('lead')]
o.until = [await choose('lead', 'עד הנקודה'), await click('lead')]
o.indent = [
  await click('indent'),
  await choose('indent', 'תלויה'),
  await choose('indent', 'שנייה'),
  await click('indent')
]
o.drop = [await choose('dropcap', 'בגובה 2'), await click('dropcap')]
o.toggles = [await click('last'), await click('last'), await click('goblet'), await click('goblet')]

// הסרת סימון: הסמן בתוך המילה, בלי בחירה
at(app.view.state.doc.child(0).nodeSize + 14)
runCommand('mark_clear')
o.cleared = app.view.state.doc.child(1).childCount
runCommand('undo')
o.restored = app.view.state.doc.child(1).childCount

// החלונות
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = text => [...dlg().querySelectorAll('button')].find(b => b.textContent.trim() === text).click()
const visible = e => !!e && e.getClientRects().length > 0
const layout = () => ({
  sections: [...dlg().querySelectorAll('.topics-box > .frm:not([hidden]) > h4')].map(h => h.textContent).join(' · '),
  topics: [...dlg().querySelectorAll('.topic')].map(b => b.textContent).join(' ')
})
const st = app.meta.styles.para.body
const open = () => editStyleCard({ kind: 'para', id: 'body', st, name: 'גוף' })
open()
await wait()
o.style = layout()
const lead = () => dlg().querySelector('select[aria-label="דיבור המתחיל"]')
const check = () => lead().previousElementSibling.querySelector('input')
check().click()
o.checkOn = lead().value
lead().value = '3'
lead().dispatchEvent(new Event('change'))
check().click()
o.checkOff = lead().value
check().click()
o.checkBack = lead().value // הבחירה האחרונה חוזרת
press('עוד הגדרות…')
o.topic = [visible(dlg().querySelector('.lead-look')), visible(lead()), visible(dlg().querySelector('.topic-nav'))]
// שדה לא תקין במסך שאינו מוצג נפתח לפני ההודעה
const size = dlg().querySelector('.topics-box input[type=number]')
size.value = ''
press('עדכון הסגנון בחיבור')
o.invalidShown = visible(size)
size.value = '14'
size.dispatchEvent(new Event('change'))
press('עדכון הסגנון בחיבור')
await wait()
o.saved = [st.lead, st.size]
editStyleCard({ kind: 'heading', id: 'h1', st: app.meta.styles.heading[1], name: 'כותרת 1' })
o.heading = layout()
press('ביטול')
at(app.view.state.doc.child(0).nodeSize + 3)
runCommand('para_dialog')
await wait()
o.para = [...dlg().querySelectorAll('.inner-tabs .tab2')].map(b => b.textContent)
press('גופן ועיצוב')
// הפסקה יורשת מהסגנון: התיבה מסומנת אף שהבורר על "לפי הסגנון"
o.inherited = [lead().value, check().checked]
check().click()
press('החלה')
await wait()
o.off = app.view.state.doc.child(1).attrs.lead
return o
