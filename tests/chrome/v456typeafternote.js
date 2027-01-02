// תו שמוקלד מיד אחרי ביאור: התיקון האוטומטי מסתכל רק על הטקסט של הפסקה, ולא משנה את מה שכתוב בתוך הביאור
const { TextSelection } = await import('prosemirror-state')
const { schema: S } = await import('ky/src/doc/schema.js')
const { app } = await import('ky/src/ctx.js')
const note = text => S.nodes.note.create({ id: 'n1', sys: app.meta.systems[0].id }, S.text(text))
const out = {}
for (const [name, content, typed] of [
  ['נקודות בסוף הביאור', [S.text('לפני'), note('מצר..')], '.'],
  ['נקודות משני הצדדים', [S.text('לפני'), note('מצר.'), S.text('.')], '.'],
  ['מקפים בסוף הביאור', [S.text('לפני'), note('מצר -')], '-'],
  ['אחרי הביאור', [S.text('לפני'), note('מצר'), S.text('..')], '.'],
  ['בתוך הביאור', [S.text('לפני'), note('מצר..')], null]
]) {
  app.file.newDoc('plain')
  await new Promise(r => setTimeout(r, 50))
  const { view } = app
  view.dispatch(
    view.state.tr.replaceWith(0, view.state.doc.content.size, S.nodes.paragraph.create({ id: 'p1' }, content))
  )
  const end = view.state.doc.content.size - (typed ? 1 : 2)
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)))
  const ch = typed || '.',
    { from } = view.state.selection
  if (!view.someProp('handleTextInput', f => f(view, from, from, ch))) view.dispatch(view.state.tr.insertText(ch))
  out[name] = view.state.doc.firstChild.children.map(c => (c.isText ? c.text : '[' + c.textContent + ']')).join('|')
}
return out
