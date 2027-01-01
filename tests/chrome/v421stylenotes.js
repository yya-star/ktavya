// פירוש בסגנון משלו הופך להערות: לפי הסימן, לפי הדיבור המתחיל ובסוף הפסקה, גם מילים בתוך השורה;
// מה שלא נמצא לו מקום מוצג, שום מילה לא אובדת, וביטול אחד מחזיר הכול
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { schema } = await import('ky/src/doc/schema.js')
const { runCommand } = await import('ky/src/commands.js')
const { planOf, styledBlocks, styledToNotes, stylesIn } = await import('ky/src/editor/notes/styled.js')
const { undo } = await import('prosemirror-history')
const { newId } = await import('ky/src/util.js')
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms))
const N = schema.nodes,
  T = (t, mark, attrs) => schema.text(t, mark ? [schema.marks[mark].create(attrs)] : [])
const para =
  (style, more) =>
  (...c) =>
    N.paragraph.create(
      { id: newId(), style, ...more },
      c.map(x => (typeof x === 'string' ? T(x) : x))
    )
const p = para(null),
  r = para('rs'),
  t = para('ts')
const o = {}
await app.file.newDoc('plain')
await wait(400)
const { meta } = docState
meta.styles.para.rs = { ...meta.styles.para.body, name: 'פירוש ראשון' }
meta.styles.para.ts = { ...meta.styles.para.body, name: 'סגנון שני' }
meta.styles.wchars = { t1: { name: 'מקורות', bold: true } }
const set = (...nodes) => {
  const { state, dispatch } = docState.view
  docState.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, nodes).setMeta('addToHistory', false))
}
const show = () => {
  const out = []
  const line = n => {
    let s = ''
    n.forEach(c => {
      if (c.isText) s += c.marks.length ? '*' + c.text + '*' : c.text
      else if (c.type === N.note) s += `{${c.attrs.sys === foot ? '' : '2:'}${line(c)}}`
      else s += '/'
    })
    return s
  }
  docState.view.state.doc.descendants(n => {
    if (!n.isTextblock) return true
    out.push(line(n) + (n.attrs.breakBefore ? '|עמוד' : ''))
    return false
  })
  return out
}
const now = () => JSON.stringify(docState.view.state.doc.toJSON())
const words = () =>
  show()
    .join(' ')
    .match(/[א-ת]{2,}/g)
    .sort()
    .join(' ')
const foot = meta.systems.find(s => s.role === 'foot').id,
  second = meta.systems.find(s => s.id !== foot && !s.nestedOnly && s.role !== 'side').id
const run = (types, join = 'each') => {
  const was = now(),
    kept = words(),
    found = styledBlocks(),
    map = new Map(Object.entries(types)),
    plan = planOf(found, map, join)
  const n = styledToNotes(found, plan, map),
    out = { n, how: plan.notes.map(x => x.how).join(), left: plan.left.length, doc: show(), kept: words() === kept }
  undo(docState.view.state, docState.view.dispatch)
  if (now() !== was) out.undo = 'לא חזר'
  return out
}

// שני פירושים יחד: אחד לפי סימנים, ואחד לפי דיבור המתחיל; שורה ריקה ביניהם יורדת, ומעבר העמוד נשאר
const two = () =>
  set(
    p('ענף ירוק (א) ועלה (ב) נופל, שולחן גבוה מאד'),
    p('כסא נמוך'),
    r('(א) אחת ראשונה'),
    r('(ב) שתיים'),
    p(),
    para('ts', { breakBefore: 'page' })('שולחן גבוה. שלוש'),
    t(T('כסא', 'bold'), ' ארבע'),
    t('לא נמצא בשום מקום. חמש'),
    p('חלק שני'),
    r('בלי סימן ובלי דיבור')
  )
two()
o.styles = stylesIn(styledBlocks()).map(s => [s.key, s.name, s.paras, s.spans, s.likely])
o.two = run({ 'p:rs': foot, 'p:ts': second })
o.one = run({ 'p:rs': foot })

// פסקאות המשך
const follow = () => set(p('ענף ירוק, עלה נופל'), r('ענף. אחת'), r('וזה המשך ארוך של אחת'), r('עלה. שתיים'))
follow()
o.join = ['each', 'own', 'run'].map(j => run({ 'p:rs': foot }, j).doc)

// מילים בסגנון טקסט, עם סוגריים ובלעדיהם; פסקה שכולה בסגנון הזה היא הערה שלמה
set(
  p('ענף ', T('(מקור ראשון)', 'wchar', { id: 't1' }), ', ירוק (', T('מקור שני', 'wchar', { id: 't1' }), ') ועלה'),
  p(T('פסקה שלמה', 'wchar', { id: 't1' }))
)
o.inline = run({ 'c:t1': foot })

// כותרת בין ההערות לא מפרידה אותן מהטקסט; מה שכבר יש בו הערה, ומה שאין לפניו טקסט, נשאר
set(
  r('בראש החיבור'),
  p('ענף (1) עלה (2) גזע (3)'),
  N.heading.create({ id: newId(), level: 2 }, T('הערות')),
  r('1. אחת'),
  r('2. שתיים', N.note.create({ id: 'n9', sys: second }, T('פנימית'))),
  N.heading.create({ id: newId(), level: 2 }, T('עוד')),
  r('3. שלוש')
)
o.heads = run({ 'p:rs': foot })

// "תנא." הוא דיבור ולא מספר; והציון לפני המילה
set(p('אמר תנא קמא ענף ירוק'), r('תנא. אחת'), r('ענף. שתיים'))
o.word = run({ 'p:rs': foot }).doc
const sys = docState.sys(foot),
  side = sys.markSide
sys.markSide = 'before'
two()
o.before = run({ 'p:rs': foot, 'p:ts': second })
sys.markSide = side

// מעקב שינויים: שום מילה לא נעלמת
meta.settings.track = true
two()
o.tracked = run({ 'p:rs': foot }).doc
meta.settings.track = false

// החלון: הסגנון של הפירוש נבחר לבד, ומה שלא נמצא לו מקום מוצג ואפשר להשאיר אותו
two()
runCommand('style_to_notes')
await wait(500)
const dlg = document.querySelector('.styled-dlg')
const texts = () => [...dlg.querySelectorAll('[role=status], .typed-row')].map(x => x.textContent)
o.picked = [...dlg.querySelectorAll('.styled-row select')].map(s => s.selectedOptions[0].textContent)
o.dialog = texts().slice(-4)
const last = [...dlg.querySelectorAll('.styled-row')]
  .find(x => x.textContent.includes('סגנון שני'))
  .querySelector('select')
last.value = '+'
last.dispatchEvent(new Event('change'))
dlg.querySelector('.chk input').click()
o.status = dlg.querySelector('[role=status]').textContent
;[...document.querySelectorAll('.dlg-foot button')].find(b => b.textContent === 'המרה').click()
await wait(400)
o.done = [show(), meta.systems.some(s => s.name === 'סגנון שני'), document.querySelector('.styled-dlg') === null]

// ארוך: 3,000 הערות
const many = []
for (let i = 1; i <= 1500; i++)
  many.push(p(`מילה ענף${i % 7} ירוק (${i}) ועלה נופל כאן`), r(`(${i}) הערה`), t('ועלה. עוד'))
set(...many)
const from = performance.now(),
  big = run({ 'p:rs': foot, 'p:ts': second })
o.big = [big.n, big.kept, performance.now() - from < 15000]
console.log('ms', performance.now() - from)
return o
