// עיצוב סוגריים: הגדרה נפרדת לכל סוג, החלה לפי ההגדרה של כל סוג, ועיצוב בזמן ההקלדה של הסוגר
// (Ctrl+Z מיד אחרי מבטל רק את העיצוב; הטקסט שאחרי הסוגר לא מוקטן)
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { BracketsDialog } = await import('ky/src/ui/styles/brackets.js')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const N = schema.nodes
const o = {}
// הגדרה ישנה (אחת לכל הסוגים) עוברת לכל סוג
userPrefs.prefs.brackets = { kinds: ['round', 'square'], what: 'all', pct: 80, notes: true }
addTab(
  makeTab(
    N.doc.create(null, [N.paragraph.create({ id: 'a' }, schema.text('כתב (עיין שם) וגם [מקור] סוף'))]),
    newDocMeta('סוגריים')
  )
)
await w(300)
const v = app.view
BracketsDialog.open()
await w(200)
const dlg = [...document.querySelectorAll('.dlg')].at(-1)
const tab = k => dlg.querySelector(`.br-kind[data-kind="${k}"]`)
o.tabs = [...dlg.querySelectorAll('.br-kind')].map(b => b.textContent)
// סוגריים מרובעים: 60% ורק התוכן
tab('square').click()
await w(50)
const size = dlg.querySelector('select[aria-label="גודל"]')
size.value = '60'
size.dispatchEvent(new Event('change'))
const inside = [...dlg.querySelectorAll('.br-kind-panel label')]
  .find(l => l.textContent === 'רק התוכן')
  .querySelector('input')
inside.checked = true
inside.dispatchEvent(new Event('change'))
// סוגריים עגולים: גם בזמן ההקלדה
tab('round').click()
await w(50)
const live = [...dlg.querySelectorAll('.br-kind-panel label')]
  .find(l => /כשמקלידים|בסגירת סוגריים/.test(l.textContent))
  .querySelector('input')
live.checked = true
live.dispatchEvent(new Event('change'))
o.status = dlg.querySelector('.hint[role=status]').textContent
;[...dlg.querySelectorAll('button')].find(b => b.textContent === 'החלה').click()
await w(200)
const scales = () => {
  const out = []
  v.state.doc.descendants(n => {
    if (n.isText) out.push((n.marks.find(m => m.type.name === 'scale')?.attrs.pct || 100) + ':' + n.text)
  })
  return out
}
o.applied = scales()
o.saved = JSON.stringify(userPrefs.prefs.brackets.per.square) + JSON.stringify(userPrefs.prefs.brackets.per.round)
// הקלדה: (ראה) ואחריו טקסט
const end = v.state.doc.content.size - 1
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, end)))
const type = s => {
  for (const ch of s) {
    const { from, to } = v.state.selection
    if (!v.someProp('handleTextInput', f => f(v, from, to, ch))) v.dispatch(v.state.tr.insertText(ch, from, to))
  }
}
type(' (ראה)')
o.typed = scales().slice(-2)
type(' אחרי')
o.after = scales().slice(-1)
undo(v.state, v.dispatch) // " אחרי"
undo(v.state, v.dispatch) // העיצוב בלבד
o.undoOnce = scales().slice(-1)
return o
