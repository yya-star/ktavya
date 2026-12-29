// עיצוב סוגריים: גופן לכל סוג – בגוף ובתוך הביאורים; "הסרה" מסירה גם אותו
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { BracketsDialog } = await import('ky/src/ui/styles/brackets.js')
const N = schema.nodes
const o = {}
userPrefs.prefs.brackets = { kinds: ['round'], notes: true, per: { round: { pct: 100 } } }
const note = N.note.create({ id: 'n1', sys: 's1' }, schema.text('ביאור (ראה שם) סוף'))
addTab(
  makeTab(
    N.doc.create(null, [N.paragraph.create({ id: 'a' }, [schema.text('כתב (עיין שם) '), note, schema.text(' סוף')])]),
    newDocMeta('סוגריים')
  )
)
await w(300)
BracketsDialog.open()
await w(200)
const dlg = [...document.querySelectorAll('.dlg')].at(-1)
const fs = dlg.querySelector('select[aria-label="גופן"]')
o.select = !!fs
fs.value = [...fs.options].some(x => x.value === 'David') ? 'David' : fs.options[1].value
const pick = fs.value
fs.dispatchEvent(new Event('change'))
o.summary = dlg.querySelector('.br-kind[data-kind="round"]').textContent.includes(pick)
;[...dlg.querySelectorAll('button')].find(b => b.textContent === 'החלה').click()
await w(200)
const fonts = () => {
  const out = []
  app.view.state.doc.descendants(n => {
    if (n.isText && n.marks.some(m => m.type.name === 'font' && m.attrs.family === pick)) out.push(n.text)
  })
  return out
}
o.applied = fonts().map(t => t.replace(/[()]/g, '|'))
o.saved = userPrefs.prefs.brackets.per.round.font === pick
BracketsDialog.open()
await w(200)
const clear = [...[...document.querySelectorAll('.dlg')].at(-1).querySelectorAll('button')].find(b =>
  /ניקוי עיצוב/.test(b.textContent)
)
clear.click()
await w(200)
o.cleared = fonts().length === 0
return o
