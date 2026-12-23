// חלון "גוף וביאורים": הזחת שורה שנייה, דיבור המתחיל ושורה אחרונה – לגוף, ולביאורים בכל התבניות או רק בתבנית
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { setNoteOption, notesLikeTemplate } = await import('ky/src/ui/styles/bodynotes.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const ex = example('mb-right')
addTab(makeTab(ex.doc, ex.meta))
await wait(800)
const o = {}
const meta = app.meta
const dlg = () => document.querySelector('.dlg[aria-label="גוף וביאורים"]')
runCommand('body_notes')
await wait(300)
const rowNames = () => [...dlg().querySelectorAll('.bn-row:not(.bn-head) .bn-name')].map(x => x.firstChild.textContent)
o.rows = rowNames()
const rowOf = name =>
  [...dlg().querySelectorAll('.bn-row')].find(r => r.querySelector('.bn-name')?.firstChild.textContent === name)
// גוף: הזחת שורה שנייה ודיבור המתחיל עד הנקודה
rowOf('גוף החיבור').querySelectorAll('.bn-toggle')[0].click()
await wait(100)
const lead = rowOf('גוף החיבור').querySelector('select')
lead.value = 'until'
lead.dispatchEvent(new Event('change'))
await wait(100)
const B = meta.styles.para.body
o.body = { indent2: B.indent2, leadEnd: B.leadEnd, lead: B.lead }
o.preview = {
  bold: dlg().querySelector('.bn-sample b')?.textContent,
  indent: dlg().querySelector('.bn-sample').style.textIndent
}
// ביאור ראשי בכל התבניות: הזחה
const main = meta.systems.find(s => s.role === 'main')
rowOf(main.name).querySelectorAll('.bn-toggle')[0].click()
await wait(100)
o.allTemplates = !!main.smartIndent
// "עוד" – שאר הסגנונות והמערכות
dlg().querySelector('.bn-more').click()
await wait(100)
o.more = rowNames().length > o.rows.length
dlg().querySelector('.dlg-x').click()
// רק בתבנית: ביטול בתבנית הנוכחית כשמוגדר לכל התבניות – עובר לשאר התבניות
const { switchTemplate } = await import('ky/src/doc/model.js')
const tpl = meta.layout.template
switchTemplate(meta, 'sa')
switchTemplate(meta, tpl)
const secIn = L => L.sections.find(s => s.systems.includes(main.id))
setNoteOption(meta, main, 'tpl', 'indent2', false)
o.tplOff = { sys: !!main.smartIndent, here: !!secIn(meta.layout).indent2, other: !!secIn(meta.layouts.sa)?.indent2 }
// ביאורים כמו בשולחן ערוך, רק בתבנית הנוכחית
notesLikeTemplate(meta, 'sa', 'tpl')
o.likeSa = secIn(meta.layout).lead
o.command = (await import('ky/src/commands.js')).commands.get('body_notes')?.name
return o
