// חיפוש לפי כל סוגי העיצוב והחלפה בהם: מה שנראה בטקסט (ישיר או מהסגנון), פסקה, וביאור שהפסקה שסביבו לא משתנה
const { schema } = await import('ky/src/doc/schema.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { EditorState } = await import('prosemirror-state')
const { search } = await import('ky/src/ui/shell/findMatches.js')
const { emptyLook, applyLook, TEXT_LOOKS, PARA_LOOKS } = await import('ky/src/ui/shell/findlook.js')
const N = schema.nodes,
  M = schema.marks
const meta = newDocMeta('עיצוב')
meta.styles.para.body.font = 'David'
meta.styles.para.body.size = 12
meta.styles.para.source.lang = 'yi'
meta.styles.wchars = { t1: { name: 'שם ספר', font: 'Arial', color: '#1d4e89' } }
const T = (t, ...m) => schema.text(t, m)
const P = (attrs, ...kids) => N.paragraph.create({ id: 'p' + Math.random(), ...attrs }, kids)
const doc = N.doc.create(null, [
  P({}, T('רגיל '), T('גדול', M.size.create({ pt: 18 })), T(' '), T('אריאל', M.font.create({ family: 'Arial' }))),
  P(
    { align: 'center', spaceAfter: 6, keepNext: true },
    T('ממורכז '),
    T('בספר', M.wchar.create({ id: 't1' })),
    T(' '),
    T('צהוב', M.highlight.create({ color: '#fff2a8' })),
    T(' '),
    T('קו', M.underline.create({ kind: 'wavy' })),
    T(' '),
    T('מחוק', M.strike.create({ double: true }))
  ),
  P(
    { style: 'source', tabs: '20:start:none', shade: '#eeeeee', lineHeight: 2 },
    T('מקור '),
    T('עילי', M.sup.create()),
    N.note.create({ id: 'n1', sys: 's1' }, [T('בביאור '), T('ירוק', M.highlight.create({ color: '#c8f0c8' }))])
  ),
  N.heading.create({ id: 'h1', level: 1 }, T('כותרת'))
])
const look = f => ({ ...emptyLook().find, ...f })
const find = (f, q = '') => search(doc, q, { full: true, nikud: true, notes: true, fmt: look(f) }, meta)
const hit = (f, q) => find(f, q).map(h => h.match.trim())
const r = { find: {} }
for (const [k, v] of Object.entries({
  size: '18',
  font: 'Arial',
  color: '*',
  highlight: '*',
  underline: 'wavy',
  strike: 'double',
  script: 'sup',
  align: 'center',
  spaceAfter: '6',
  keepNext: 'yes',
  tabs: 'yes',
  shade: '#eeeeee',
  lineHeight: '2',
  lang: 'yi'
}))
  r.find[k + '=' + v] = hit({ [k]: v })
r.styleFont = hit({ font: 'David' }, 'רגיל')
r.styleHeading = hit({ para: 'h1' })
r.noColorHere = hit({ highlight: 'none' }, 'צהוב')
r.two = hit({ highlight: '#c8f0c8', bold: 'no' })
// החלפה: כל סוג עיצוב נקבע, נמצא שוב, ומוסר
const values = {
  font: 'Arial',
  size: '20',
  color: '#8a1c1c',
  highlight: '#ffd0dc',
  underline: 'double',
  strike: 'single',
  script: 'sub',
  hidden: 'yes',
  caps: 'all',
  letterspace: '2',
  raise: '-3',
  align: 'left',
  dir: 'ltr',
  indent: '2',
  indentEnd: '1',
  firstIndent: '1.5',
  spaceBefore: '9',
  spaceAfter: '3',
  lineHeight: '1.8',
  keepNext: 'yes',
  keepTogether: 'yes',
  breakBefore: 'yes',
  border: 'box',
  shade: '#c8e4ff'
}
const plain = N.doc.create(null, [P({}, T('אחד שתים שלוש'))])
r.roundTrip = [...TEXT_LOOKS, ...PARA_LOOKS]
  .filter(x => x.side !== 'find')
  .filter(x => {
    const tr = EditorState.create({ doc: plain }).tr
    const h = search(plain, 'שתים', { full: true }, meta)[0]
    applyLook(tr, h.from, h.to, look({ [x.key]: values[x.key] }), null)
    tr.doc.check()
    return search(tr.doc, 'שתים', { full: true, fmt: look({ [x.key]: values[x.key] }) }, meta).length !== 1
  })
  .map(x => x.key)
const at = find({ highlight: '#c8f0c8' })[0]
const tr = EditorState.create({ doc }).tr
applyLook(tr, at.from, at.to, look({ highlight: 'none', align: 'left', para: 'h2', bold: 'add' }), at.nid)
r.inNote = [
  tr.doc.child(2).type.name,
  tr.doc.child(2).attrs.align,
  search(tr.doc, 'ירוק', { full: true, notes: true, fmt: look({ highlight: 'none', bold: 'yes' }) }, meta).length
]
const heads = EditorState.create({ doc: plain }).tr
applyLook(heads, 1, 5, look({ para: 'h2' }), null)
const toHead = [heads.doc.child(0).type.name, heads.doc.child(0).attrs.level]
applyLook(heads, 1, 5, look({ para: 'source' }), null)
r.styles = [...toHead, heads.doc.child(0).type.name, heads.doc.child(0).attrs.style]
return r
