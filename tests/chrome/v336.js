// בחירת כל הטקסט בסגנון – עיצוב חל על כל הפסקאות בסגנון ורק עליהן; הקלדה לא מוחקת; ביטול; וסמל הזחת שורה שנייה
const { app } = await import('ky/src/ctx.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const errs = []
const oe = console.error
console.error = (...a) => {
  errs.push(a.join(' '))
  oe(...a)
}
const F = await import('ky/src/io/fileops.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const SS = await import('ky/src/editor/styleselect.js')
const R = await import('ky/src/commands/registry.js')
const { runCommand } = await import('ky/src/commands/keys.js')
const meta = newDocMeta('סגנון')
const sk = Object.keys(meta.styles.para).find(k => k !== 'body')
const P = (t, style) => S.nodes.paragraph.create({ id: newId(), style: style || null }, S.text(t))
F.addTab(F.makeTab(S.nodes.doc.create(null, [P('אחת'), P('שתיים', sk), P('שלוש'), P('ארבע', sk)]), meta))
await w(800)
const v = app.view,
  o = {}
const n = SS.selectStyle('body')
await w(200)
o.count = n === 2
o.sel = v.state.selection instanceof SS.StyleSelection
o.highlight = v.dom.querySelectorAll('.style-sel').length === 2
runCommand('mark_bold')
await w(100)
const bold = i => v.state.doc.child(i).firstChild.marks.some(m => m.type.name === 'bold' || m.type.name === 'strong')
o.boldOnly = bold(0) && !bold(1) && bold(2) && !bold(3)
runCommand('align_center')
await w(100)
o.alignOnly =
  v.state.doc.child(0).attrs.align === 'center' &&
  v.state.doc.child(2).attrs.align === 'center' &&
  v.state.doc.child(1).attrs.align !== 'center'
v.someProp('handleTextInput', f => f(v, v.state.selection.from, v.state.selection.to, 'X'))
o.typingSafe =
  v.state.doc.child(0).textContent === 'אחתX' &&
  v.state.doc.child(2).textContent === 'שלוש' &&
  !(v.state.selection instanceof SS.StyleSelection)
o.cmd = R.commands.has('select_style')
// רק השורה השנייה מוזחת, בלי חץ
const ic = R.commands.get('indent2')?.icon || ''
o.icon = (ic.match(/width="10"/g) || []).length === 1 && !ic.includes('<path')
o.errs = errs.length ? errs.slice(0, 3).join(' | ') : 0
return o
