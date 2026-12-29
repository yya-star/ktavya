// התכנסות בעימוד החוזר: אחרי שינוי, כשעמוד מתחיל בדיוק כמו קודם – שאר העמודים מהעימוד הקודם. משווים לעימוד מלא מאפס.
// שינוי בפסקה בראש החיבור – מתכנס; ביאור חדש (המספור של הביאורים שאחריו משתנה) או פסקה חדשה – לא מתכנס, ועדיין זהה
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
const out = {}
const lay = (doc, meta, opts = {}) => layoutDocument(doc, meta, m, o, opts)
const { isBasicLayout } = await import('ky/src/doc/basiclayout.js')
for (const tpl of ['mb', 'regular', 'columns', 'basic']) {
  const meta = newDocMeta('בדיקה')
  if (tpl === 'basic') meta.settings = { ...(meta.settings || {}), printLayout: true, plPaginate: 'basic' }
  else {
    meta.layout = templateLayout(tpl === 'columns' ? 'regular' : tpl, meta.systems)
    if (tpl === 'columns') meta.layout.body.columns = 2
  }
  const parts = [schema.nodes.heading.create({ id: 'h0', level: 2 }, schema.text('פרק ראשון'))]
  for (let i = 1; i <= N; i++) parts.push(para(i))
  const doc1 = schema.nodes.doc.create(null, parts)
  const row = { basic: tpl === 'basic' ? isBasicLayout(meta) : undefined }
  const cases = {
    word: p => ((p[2] = para(2, ' מילה נוספת שנכתבה עכשיו')), p),
    newNote: p => (
      (p[2] = schema.nodes.paragraph.create({ id: 'p2' }, [
        ...p[2].content.content,
        note('s1', 'ביאור חדש באמצע', 999)
      ])),
      p
    ),
    newPara: p => (p.splice(3, 0, para(500)), p)
  }
  for (const [k, change] of Object.entries(cases)) {
    const reuse = {}
    const a0 = await lay(doc1, meta, { reuse })
    const doc2 = schema.nodes.doc.create(null, change([...parts]))
    const t0 = performance.now()
    const a = await lay(doc2, meta, { reuse, converge: true })
    const ta = performance.now() - t0
    const ha = hash(a)
    const b = await lay(doc2, meta)
    row[k] = {
      pages: a.pages.length === b.pages.length && a.pages.length > 6,
      converged: a.timing.converged != null,
      early: a.timing.converged != null && a.timing.converged < a.pages.length / 2,
      same: ha === hash(b)
    }
    // עוד שינוי אחרי התכנסות – העימוד שנשמר (כולל העמודים שנלקחו) נכון לשימוש חוזר
    if (k === 'word') {
      const p3 = change([...parts])
      p3[4] = para(4, ' ועוד מילה')
      const doc3 = schema.nodes.doc.create(null, p3)
      const c = await lay(doc3, meta, { reuse, converge: true })
      const hc = hash(c)
      row.again = { converged: c.timing.converged != null, same: hc === hash(await lay(doc3, meta)) }
    }
    void a0
    void ta
  }
  out[tpl] = row
}
return out
