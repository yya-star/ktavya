// הקודים, אפשרויות ההתאמה וההחלפה: ביאורים ועיצוב נשמרים, מעברים, מגיה, ביאור בתוך תוצאה, צורות מילה
const { schema } = await import('ky/src/doc/schema.js')
const { EditorState } = await import('prosemirror-state')
const { search } = await import('ky/src/ui/shell/findMatches.js')
const { replaceHit, clipboardSlice } = await import('ky/src/ui/shell/findreplace.js')
const N = schema.nodes,
  M = schema.marks
const T = (t, ...m) => schema.text(t, m)
const P = (...kids) => N.paragraph.create({ id: 'p' + Math.random() }, kids)
const note = (id, ...kids) => N.note.create({ id, sys: 's1' }, kids)
const base = { full: true, nikud: true, notes: true, controls: false, kashida: false, hamza: false }
const find = (d, q, o = {}) => search(d, q, { ...base, ...o })
const words = (text, q, o) => find(N.doc.create(null, [P(T(text))]), q, o).map(h => h.match)
const shape = d => {
  const out = []
  d.descendants((n, pos, parent) => {
    if (n.isText)
      out.push((parent.type.name === 'note' ? '‹' : '') + n.marks.map(m => m.type.name).join('+') + ':' + n.text)
    else if (!n.isTextblock || n.type.name === 'heading') out.push('[' + n.type.name + ']')
    else out.push('¶')
  })
  return out.join(' ')
}
const change = (d, q, rv, o = {}, extra = {}) => {
  const tr = EditorState.create({ doc: d }).tr
  for (const h of find(d, q, o).reverse()) replaceHit(tr, h, rv, { wild: o.wild, ...extra })
  tr.doc.check()
  return shape(tr.doc)
}
const r = {}
// ---- אפשרויות ההתאמה
r.prefix = words('ספר ספרים הספר', 'ספר', { prefix: true }).length
r.suffix = words('ספר ספרים הספר', 'ספר', { suffix: true }).length
r.space = words('א ב  ג אבג', 'אבג', { space: true })
r.controls = [words('של\u200fום', 'שלום').length, words('של\u200fום', 'שלום', { controls: true }).length]
r.kashida = [words('كـتاب', 'كتاب').length, words('كـتاب', 'كتاب', { kashida: true }).length]
r.hamza = [words('أحمد', 'احمد').length, words('أحمد', 'احمد', { hamza: true }).length]
r.forms = words('תורה התורה תורתו תורות ובתורתם אור תור הוראה', 'תורה', { forms: true })
r.formsBook = words('ספר הספר ספרים ספרי וספריהם מספר סופר', 'ספר', { forms: true })
r.formsEnglish = words('walk walked walking walks talk study studies', 'walk', { forms: true })
r.sounds = words('קרא כרע קרה ברא', 'קרע', { sounds: true })
r.soundsEnglish = words('Smith Smyth Schmidt Jones', 'smith', { sounds: true })
r.nikudPattern = words('שָׁלוֹם שלום', '<ש[א-ת]@ם>', { wild: true })
// ---- קודים
const rich = N.doc.create(null, [
  P(T('אחד '), note('n1', T('ביאור 12', M.bold.create())), T(' שני')),
  N.image.create({ id: 'i1' }),
  P(T('לפני '), N.xref.create({ to: 'x', cache: '5' }), T(' מגיה', M.comment.create({ id: 'c1' }))),
  N.page_break.create({ id: 'b1' }),
  P(T('סוף'))
])
r.codes = Object.fromEntries(
  ['^g', '^d', '^a', '^f', '^2', '^m', '^12', '^p', '^#', '^u1488', '^0224'].map(q => [q, find(rich, q).length])
)
r.digitsInNote = find(rich, '^#^#').map(h => [h.match, h.nid])
// ---- החלפה
const styled = N.doc.create(null, [P(T('כתב '), T('רש״י', M.bold.create()), note('n2', T('מקור')), T(' (שם) סוף'))])
r.keepsNote = change(styled, 'כתב (*) \\((*)\\)', '\\2: \\1', { wild: true })
r.found = change(styled, 'רש״י', '«^&»')
r.split = change(styled, ' (שם)', '^pשם^lכאן')
r.pageBreak = change(styled, ' (שם) ', '^m')
r.columnAtEnd = change(N.doc.create(null, [P(T('אX')), P(T('ב'))]), 'X', '^n')
r.sectionInNote = change(N.doc.create(null, [P(T('א'), note('n3', T('בXג')))]), 'X', '^b')
r.inTable = change(
  N.doc.create(null, [N.table.create(null, N.table_row.create(null, N.table_cell.create(null, P(T('אXב')))))]),
  'X',
  '^m'
)
r.breakToText = change(rich, '^m', 'כאן').split(' ').slice(-4).join(' ')
r.join = change(N.doc.create(null, [P(T('אב')), P(T('גד'))]), 'ב^pג', '-')
// ---- הלוח
const real = navigator.clipboard.read
const clip = types =>
  (navigator.clipboard.read = async () => [
    { types: Object.keys(types), getType: async t => new Blob([types[t]], { type: t }) }
  ])
clip({ 'text/html': '<b>מודבק</b> רגיל', 'text/plain': 'מודבק רגיל' })
r.clipHtml = change(styled, 'סוף', '[^c]', {}, { clip: await clipboardSlice() })
clip({ 'text/plain': 'שורה א\nשורה ב' })
r.clipLines = change(styled, 'סוף', '^c', {}, { clip: await clipboardSlice() })
navigator.clipboard.read = real
// ---- ביטוי רגולרי עם קבוצות
r.regexGroups = change(N.doc.create(null, [P(T('דף יב'))]), '(דף) (\\S+)', '\\2 \\1', { regex: true }, { wild: true })
r.regexHits = find(N.doc.create(null, [P(T('דף יב'))]), '(דף) (\\S+)', { regex: true })[0].groups
return r
