// עימודים תורניים בלי קו מפריד כברירת מחדל, גם כשלשאר העימודים מוגדר קו; בחירה מפורשת בהגדרה – גוברת
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const F = await import('ky/src/io/fileops.js')
const { newDocMeta, newId } = { ...(await import('ky/src/doc/model.js')), ...(await import('ky/src/util.js')) }
const { toraniRuleStyle } = await import('ky/src/doc/notelook.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const meta = newDocMeta('קווים')
meta.settings.noteRule = 'full'
const byTpl = tpl => toraniRuleStyle({ ...meta, layout: { ...meta.layout, template: tpl } })
const o = { auto: Object.fromEntries(['regular', 'mb', 'sa', 'gemara'].map(t => [t, byTpl(t)])) }
meta.settings.toraniRule = 'center'
o.explicit = byTpl('sa')
delete meta.settings.toraniRule
// עמוד מעומד בשולחן ערוך עם ביאור
const sys = meta.systems.find(s => s.role === 'main').id
const note = S.nodes.note.create({ id: newId('n'), sys }, S.text('ביאור'))
F.addTab(
  F.makeTab(S.nodes.doc.create(null, [S.nodes.paragraph.create(null, [S.text('טקסט '.repeat(30)), note])]), meta)
)
await w(300)
app.ui.setTemplate('sa')
app.ui.setView('split')
await w(3000)
o.saPage = document.querySelector('.pages-pane .adaptive-page')?.dataset.rule
app.ui.setView('write')
return o
