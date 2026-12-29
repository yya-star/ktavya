// הערות בממשק המוכר: לשונית "הערות", המילים "הערה" ו"סוג הערות", והפיכת סוגריים להערות ובחזרה
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { shownText } = await import('ky/src/ui/i18n/translate.js')
const B = await import('ky/src/editor/notes/brackets.js')
const { undo } = await import('prosemirror-history')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const q = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const o = {}
const set = async change => {
  Object.assign(app.prefs, change)
  app.applyTheme()
  app.emit('ribbon')
  await wait()
}
const tab = () => all('.ribbon .rgroup').map(g => [g.dataset.g, g.querySelector('.rgroup-title')?.textContent])
const labels = () => all('.ribbon .lbl').map(e => e.textContent.replace(' ▾', ''))

await set({ familiarUi: false, ribbonTab: 'notes' })
o.oldWords = labels().includes('שולחן הביאורים')
await set({ familiarUi: true })
await app.file.newDoc('plain')
await wait(500)
o.groups = tab()
o.labels = labels()
o.title = q('.ribbon [data-cmd=note_next]').title.split('\n')[0]
// שמות שאינם מילים של הממשק לא משתנים, והמילים הישנות ממשיכות למצוא
o.kept = ['ביאור הלכה', 'שער הציון', 'ביאורי הגר״א'].every(s => shownText(s) === s)
await set({ familiarUi: false })
o.back = labels().includes('שולחן הביאורים') && !labels().includes('כל ההערות')
await set({ familiarUi: true })

// חיפוש בהגדרות: המילה שמוצגת מוצאת לא פחות מהמילה הקודמת
const { services } = await import('ky/src/ctx/services.js')
services.ui.settings('common')
await wait(400)
const field = q('.dlg .set-search')
const hits = async t => {
  field.value = t
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await wait(350)
  return all('.dlg [class*=result]').filter(x => x.offsetParent).length
}
const [was, now] = [await hits('ביאורים'), await hits('הערות')]
o.settingsSearch = was > 0 && now >= was
q('.dlg-x').click()
await wait()

// סוגריים ← הערות
const view = docState.view
const lines = ['(א) אמר רבי יוחנן (ברכות ח) כל האומר [שם] מובטח לו (עיין רש״י (שם)).', 'סוף דבר (כך), ועוד () ריק']
const { schema } = view.state
view.dispatch(
  view.state.tr.replaceWith(
    0,
    view.state.doc.content.size,
    lines.map(t => schema.nodes.paragraph.create(null, schema.text(t)))
  )
)
const text = () => {
  const out = []
  docState.view.state.doc.forEach(p => {
    let t = ''
    p.forEach(n => (t += n.type.name === 'note' ? '{' + n.textContent + '}' : n.text))
    out.push(t)
  })
  return out
}
const type = docState.meta.systems.find(s => s.role === 'foot').id
const end1 = view.state.doc.child(0).nodeSize
o.count = [B.countBrackets(view.state.doc, 'round'), B.countBrackets(view.state.doc, 'square')]
o.inRange = B.countBrackets(view.state.doc, 'round', { from: 0, to: end1 })
o.converted = B.bracketsToNotes('round', type)
o.notes = text()
undo(view.state, view.dispatch)
o.undone = JSON.stringify(text()) === JSON.stringify(lines)
B.bracketsToNotes('round', type)
o.returned = B.notesToBrackets('round', type)
o.roundTrip = JSON.stringify(text()) === JSON.stringify(lines)

// גודל הסוגריים, יחסית למה שיש
o.smaller = [B.scaleBrackets(['square'], -10), B.scaleBrackets(['square'], -10)].map(r => [r.count, r.sizes])
B.scaleBrackets(['square'], 20)
let scaled = 0
docState.view.state.doc.descendants(n => (n.marks.some(m => m.type.name === 'scale') && scaled++, true))
o.scaleGone = scaled === 0

// החלון: מונה, ובלי תוצאות אי אפשר להמיר
const D = await import('ky/src/ui/notes/bracketnotes.js')
D.bracketNotesDialog(true)
await wait()
o.dialog = [q('.dlg h2').textContent, q('.dlg [role=status]').textContent, q('.dlg .pri').disabled]
const kind = q('.dlg select')
kind.value = 'curly'
kind.dispatchEvent(new Event('change'))
o.none = [q('.dlg [role=status]').textContent, q('.dlg .pri').disabled]
q('.dlg-x').click()
return o
