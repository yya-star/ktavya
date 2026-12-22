// גופן שמות המדורים (מעל ההערות בעימוד הספר): הגדרה לחיבור בלשונית מערכות ההערות
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const ex = example('mb-right')
addTab(makeTab(ex.doc, ex.meta))
await wait(800)
const titleFont = async () => {
  const m = document.createElement('div'),
    out = document.createElement('div')
  m.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(m, out)
  await layoutDocument(app.view.state.doc, app.meta, m, out)
  const t = out.querySelector('.flow-titles .flow-lane')
  const r = t ? [t.textContent, getComputedStyle(t).fontFamily.split(',')[0].replace(/"/g, '').trim()] : null
  m.remove()
  out.remove()
  return r
}
const o = { before: await titleFont() }
app.meta.settings.noteTitleFont = 'David Libre'
app.metaChanged()
await wait(500)
o.after = await titleFont()
delete app.meta.settings.noteTitleFont
app.metaChanged()
await wait(500)
o.reset = await titleFont()
// השורה בלשונית מערכות ההערות
const { runCommand } = await import('ky/src/commands.js')
// גם מ־F2: הפקודה פותחת את ההגדרה ומתמקדת בה
runCommand('note_title_font')
await wait(800)
o.focused = document.activeElement?.id === 'note-title-font'
const label = [...document.querySelectorAll('label, .l, span, div')].find(
  x => x.textContent.trim() === 'גופן שמות המדורים'
)
o.row = !!label && !!label.parentElement?.querySelector('select[data-font-picker]')
return o
