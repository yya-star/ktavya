// ביקורת הקוד, סעיפים 11 ו־12 – שני כללי עימוד, נבדקים על התוצאה עצמה (לא רק השוואה להרצה קודמת):
// 12. כל ביאור (בנתיבי הביאורים בעמוד) מתחיל באותו עמוד שבו נמצא הציון שלו – בכל 9 הדוגמאות, עם "מילוי עמודים" פועל.
// 11. אין עמוד שהגוף שלו נגמר בכותרת (כשהעמוד הבא ממשיך את אותו פרק) – גם כששתי כותרות רצופות מגיעות לתחתית העמוד.
//     מסמך עם N שורות מילוי ואחריהן "פרק" + "סימן" + פסקה, לכל N בטווח – כך הכותרות נופלות בכל מקום בעמוד.
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example, catalog } = await import('ky/src/doc/examples.js')
const S = (await import('ky/src/doc/schema.js')).schema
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
const out = { notes: {}, headsAlone: [], headsTried: 0 }
const pageOf = (pages, sel) => {
  const r = new Map()
  pages.forEach((pg, i) =>
    pg.querySelectorAll(sel).forEach(e => {
      if (!r.has(e.dataset.nid)) r.set(e.dataset.nid, i + 1)
    })
  )
  return r
}
for (const [k] of catalog) {
  const e = example(k)
  e.meta.layout.fillPage = true
  const r = await layoutDocument(e.doc, e.meta, m, o)
  const anchors = pageOf(r.pages, '.flow-bodybox .nmark[data-nid]'),
    starts = pageOf(r.pages, '.flow-notesbox .flow-note[data-nid]')
  const late = [...starts]
    .filter(([id, p]) => anchors.has(id) && anchors.get(id) !== p)
    .map(([id, p]) => anchors.get(id) + '→' + p)
  out.notes[k] = { checked: [...starts.keys()].filter(id => anchors.has(id)).length, late }
}
// 11: שתי כותרות רצופות
const base = example('writing'),
  line = 'שורת מילוי בגוף הטקסט כדי שהכותרות יגיעו לתחתית העמוד במקומות שונים ושונים'
for (let n = 18; n <= 34; n++) {
  const blocks = [S.nodes.heading.create({ level: 1, id: 'h0' }, S.text('פתיחה'))]
  for (let i = 0; i < n; i++) blocks.push(S.nodes.paragraph.create({ id: 'f' + i }, S.text(line + ' ' + i)))
  blocks.push(
    S.nodes.heading.create({ level: 1, id: 'hA' }, S.text('פרק ג')),
    S.nodes.heading.create({ level: 2, id: 'hB' }, S.text('סימן א'))
  )
  for (let i = 0; i < 12; i++)
    blocks.push(S.nodes.paragraph.create({ id: 't' + i }, S.text('תוכן הסימן ' + line + ' ' + i)))
  const r = await layoutDocument(S.nodes.doc.create(null, blocks), base.meta, m, o)
  out.headsTried++
  r.pages.slice(0, -1).forEach((pg, i) => {
    const last = [...pg.querySelectorAll('.flow-bodybox .flow-piece')].at(-1)
    if (last && last.querySelector('h1,h2,h3,h4,h5,h6'))
      out.headsAlone.push(n + ':p' + (i + 1) + ':' + last.textContent.trim().slice(0, 12))
  })
}
return out
