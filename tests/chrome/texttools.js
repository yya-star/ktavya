const v = __ky.view,
  S = __ky.schema
const note = S.nodes.note.create({ id: 'nT', sys: 's1' }, S.text('ע"פ דברי ר\' יוסף'))
const p1 = S.nodes.paragraph.create(null, [
  S.text('אמר ר"ת  בשם ר\' חנינא , שאין בית-דין "מוסמך" כאן. בְּרֵאשִׁ֖ית בָּרָ֣א'),
  note
])
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, S.nodes.doc.create(null, [p1]).content))
const { TextTools } = await import('ky/src/ui/styles/texttools.js')
const n = TextTools.apply(v, ['gershayim', 'maqaf', 'spaces', 'taamim'], { notes: true })
const after = v.state.doc.textContent
const n2 = TextTools.apply(v, ['nikud'], { notes: true })
const after2 = v.state.doc.textContent
// typing
v.dispatch(
  v.state.tr.replaceWith(
    0,
    v.state.doc.content.size,
    S.nodes.doc.create(null, [S.nodes.paragraph.create(null, [S.text('כתב ר')])]).content
  )
)
const { TextSelection } = await import('prosemirror-state').catch(() => ({}))
const end = v.state.doc.content.size - 1
const type = t => {
  const { from, to } = v.state.selection
  if (!v.someProp('handleTextInput', f => f(v, from, to, t))) v.dispatch(v.state.tr.insertText(t))
}
for (const ch of '"ת ר\' יוסף אמר "שלום" כאן') type(ch)
__ky.ui.textTools()
await new Promise(r => setTimeout(r, 300))
const dlg = document.querySelector('.text-tools .hint[role=status]')?.textContent
document.querySelector('.dlg-close,.dlg button:last-child')?.click()
__ky.ui.specialChars()
await new Promise(r => setTimeout(r, 300))
const sc = document.querySelectorAll('.special-chars .sc').length
return { n, after, n2, after2, typed: v.state.doc.textContent, dlg, sc }
