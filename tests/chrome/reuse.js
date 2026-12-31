// עימוד חוזר בזמן הכתיבה. משנים פסקה אחת באמצע, ומשווים עימוד עם שימוש חוזר בעמודים לעימוד מלא מאפס.
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
let m = document.getElementById('T-m')
if (!m) {
  m = document.createElement('div')
  m.id = 'T-m'
  m.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(m)
}
let o = document.getElementById('T-out')
if (!o) {
  o = document.createElement('div')
  o.id = 'T-out'
  o.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
  document.body.append(o)
}
const N = window.NPARA || 24
const voc = [
  'המחבר',
  'כותב',
  'במחברת',
  'קטע',
  'לדוגמה',
  'ובשוליים',
  'מצרף',
  'הערה',
  'קצרה',
  'המבהירה',
  'את',
  'סדר',
  'הדברים',
  'בשעת',
  'העריכה'
]
const w = (c, id) =>
  Array.from({ length: c }, (_, i) => voc[(i * 7 + id.length) % voc.length] + (i % 13 === 12 ? '־' + id : '')).join(' ')
const note = (sys, t, i) => schema.nodes.note.create({ id: 'n' + sys + '_' + i }, schema.text(t))
const para = (i, extra = '') => {
  const len = [60, 140, 40, 90, 200, 70][i % 6]
  return schema.nodes.paragraph.create({ id: 'p' + i }, [
    schema.text('סעיף ' + i + ' ' + w(len, 'ג' + i) + extra),
    note('s1', w(40 + ((i * 37) % 120), 'א' + i), i),
    schema.text(' והמשך ' + w(20, 'ד' + i)),
    note('s2', w(30 + ((i * 53) % 110), 'ב' + i), i),
    note('s3', 'ציון ' + i + ' ' + w(8, 'צ' + i), i),
    note('s4', 'הערה ' + i + ' ' + w(15 + ((i * 11) % 30), 'ה' + i), i)
  ])
}
const hash = r => {
  let hh = 0
  const s = r.pages
    .map(p => {
      const t = p.getBoundingClientRect()
      return [...p.querySelectorAll('.flow-piece,.pnum,.phead,.margin-group')]
        .map(x => {
          const b = x.getBoundingClientRect()
          return (
            x.className +
            Math.round(b.top - t.top) +
            ',' +
            Math.round(b.left - t.left) +
            ',' +
            Math.round(b.height) +
            x.textContent
          )
        })
        .join('|')
    })
    .join('#')
  for (let i = 0; i < s.length; i++) hh = (hh * 31 + s.charCodeAt(i)) | 0
  return hh
}
const out = []
const L0 = layoutDocument
const lay = async (...a) => {
  try {
    return await L0(...a)
  } catch (e) {
    throw Error(e.message + ' ' + JSON.stringify(e.detail) + ' ' + (a[4]?.reuse ? 'R' : 'F'))
  }
}
for (const tpl of ['gemara', 'sa', 'mb', 'regular', 'parallel', 'columns']) {
  const meta = newDocMeta('בדיקה')
  meta.layout = templateLayout(tpl === 'columns' ? 'regular' : tpl, meta.systems)
  if (tpl === 'columns') meta.layout.body.columns = 2
  const parts = [schema.nodes.heading.create({ id: 'h0', level: 2 }, schema.text('פרק ראשון'))]
  for (let i = 1; i <= N; i++) parts.push(para(i))
  const doc1 = schema.nodes.doc.create(null, parts)
  const reuse = {}
  await lay(doc1, meta, m, o, { reuse })
  for (const at of [Math.round(N * 0.75), N - 1, Math.round(N / 2)]) {
    const p2 = [...parts]
    p2[at] = para(at, ' מילה נוספת שנכתבה עכשיו')
    const doc2 = schema.nodes.doc.create(null, p2)
    let a
    const t0 = performance.now()
    try {
      a = await lay(doc2, meta, m, o, { reuse })
    } catch (e) {
      out.push([tpl, at, 'ERR', e.message, JSON.stringify(e.detail), reuse.dbg])
      await lay(doc1, meta, m, o, { reuse })
      continue
    }
    const ta = performance.now() - t0
    const ha = hash(a),
      pa = a.pages.length
    const t1 = performance.now()
    const b = await lay(doc2, meta, m, o)
    const tb = performance.now() - t1
    const hb = hash(b)
    out.push([
      tpl,
      at,
      pa,
      b.pages.length,
      a.timing.reused,
      ha === hb ? 'same' : 'DIFF',
      Math.round(ta) + 'ms',
      Math.round(tb) + 'ms'
    ])
    // מחזירים את המצב הקודם לסבב הבא
    await lay(doc1, meta, m, o, { reuse })
  }
}
return out
