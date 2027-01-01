// שערים ב־Word: כל הטקסט נכנס בעמוד אחד גם בשם ארוך ובפתח צר, הרווחים נכתבים כמעט במלואם, ועיטור כותרת משובש לא מפיל
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { exportDOCX } = await import('ky/src/io/export/docx.js')
const { allTemplates } = await import('ky/src/doc/titletemplates.js')
const { titleText } = await import('ky/src/doc/titletext.js')
const { cleanArt, titlePlan } = await import('ky/src/shared/ornaments/titleart.js')
const { clearBorder } = await import('ky/src/doc/borderroom.js')
const { setDecor, BORDER } = await import('ky/src/doc/pagedecor.js')
const M = await import('ky/src/doc/model.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const o = {}
const PT = 72 / 25.4
await document.fonts.load('700 30px "Frank Ruhl Libre"')
await document.fonts.load('30px "Frank Ruhl Libre"')
const make = () => PL.applyNewDocLayout(M.newDocMeta('שערים'))
const body = async (kids, meta) => {
  const { blob } = exportDOCX(S.nodes.doc.create(null, kids), meta),
    read = zipParts(await blob.arrayBuffer())
  return new TextDecoder().decode(await read('word/document.xml', true))
}
// מדידה של הדפדפן, ולא ההערכה של הייצוא: כמה מהגובה שבין השוליים הטקסט תופס
const probe = document.createElement('div')
probe.style.cssText = 'position:fixed;left:0;top:0;direction:rtl;visibility:hidden;font-family:"Frank Ruhl Libre"'
document.body.append(probe)
const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
function used(paras, sect) {
  const val = (e, tag, k) => e?.getElementsByTagNameNS(NS, tag)[0]?.getAttributeNS(NS, k),
    size = k => +val(sect, 'pgSz', k),
    mar = k => +val(sect, 'pgMar', k),
    wide = (size('w') - mar('left') - mar('right') - (mar('gutter') || 0)) / 20,
    high = (size('h') - mar('top') - mar('bottom')) / 20
  probe.style.width = wide + 'pt'
  let sum = 0,
    after = 0
  for (const p of paras) {
    const sp = k => +(val(p, 'spacing', k) || 0) / 20,
      pt = Math.max(0, ...[...p.getElementsByTagNameNS(NS, 'szCs')].map(e => +e.getAttributeNS(NS, 'val') / 2)),
      text = [...p.getElementsByTagNameNS(NS, 't')].map(t => t.textContent).join(''),
      exact = val(p, 'spacing', 'lineRule') === 'exact'
    probe.style.font = `${p.getElementsByTagNameNS(NS, 'bCs').length ? 700 : 400} ${pt || 12}pt "Frank Ruhl Libre"`
    probe.style.lineHeight = '20pt'
    probe.textContent = text
    const lines = Math.max(1, Math.round(probe.offsetHeight / 0.75 / (20 / 0.75 / 0.75)))
    // Word מראה בין שתי פסקאות את הרווח הגדול מביניהם
    sum += Math.max(after, sp('before')) + lines * (exact ? sp('line') : Math.max(sp('line'), pt * 1.3))
    after = sp('after')
  }
  return { sum: sum + after, high }
}
const names = {
  title: 'ספר חידושי הלכות וביאורי סוגיות על מסכת בבא מציעא עם פירושים והערות',
  author: 'הרב אברהם יצחק הלוי רוזנצוויג',
  year: 'תשפ״ז'
}
const short = { title: 'שערי האורה', author: 'אברהם כהן', year: 'תשפ״ז' }
for (const [key, who, size] of [
  ['a5long', names, { w: 148, h: 210 }],
  ['a5mid', { ...names, title: 'חידושי הלכות על מסכת בבא מציעא' }, { w: 148, h: 210 }],
  ['a4short', short, {}]
]) {
  const meta = make(),
    P = Object.assign(meta.layout.page, size),
    room = { w: P.w - P.inner - P.outer, h: P.h - P.top - P.bottom },
    list = allTemplates().filter(t => t.id !== 'blank'),
    kids = list.map(t => {
      const art = cleanArt(t.art || {})
      return S.nodes.title_page.create({ id: newId(), look: t.look, art }, titleText({ ...t, art }, who, room).lines)
    })
  const xml = new DOMParser().parseFromString(await body(kids, meta), 'application/xml'),
    main = xml.getElementsByTagNameNS(NS, 'body')[0]
  let run = [],
    k = 0
  const over = [],
    loose = []
  for (const node of main.children) {
    if (node.localName === 'p') run.push(node)
    const sect = node.localName === 'sectPr' ? node : node.getElementsByTagNameNS(NS, 'sectPr')[0]
    if (!sect || !list[k]) continue
    const { sum, high } = used(run, sect),
      plan = titlePlan(kids[k].attrs, room, 1)
    if (sum > high) over.push([list[k].id, Math.round(sum), Math.round(high)])
    // טקסט פרוש לגובה: השורה האחרונה קרובה לתחתית של הפתח
    if (plan.place === 'spread' && kids[k].children.some(p => p.attrs.keepNext)) {
      const free = (room.h - plan.inset.top - plan.inset.bottom) * PT - sum
      if (key === 'a4short' && Math.abs(free) > 40) loose.push([list[k].id, Math.round(free)])
    }
    run = []
    k++
  }
  o[key] = { titles: k === list.length, over, loose }
}
probe.remove()

// ---------- כותרות ----------
const H = (deco, text = 'הלכות שבת') => S.nodes.heading.create({ id: newId(), level: 2, deco }, S.text(text))
o.odd = []
for (const deco of ['constructor', '__proto__', 'toString'])
  o.odd.push(
    await body([H(deco)], make()).then(
      x => x.includes('הלכות'),
      e => String(e)
    )
  )
const runs = async (deco, change = () => {}) => {
  const meta = make()
  change(meta)
  const x = new DOMParser().parseFromString(await body([H(deco)], meta), 'application/xml')
  return [...x.getElementsByTagNameNS(NS, 'r')].map(r => [
    r.textContent,
    +(r.getElementsByTagNameNS(NS, 'szCs')[0]?.getAttributeNS(NS, 'val') || 0) / 2
  ])
}
// האות הגדולה היא הראשונה בשורה, כמו על המסך – גם כשהיא של המספר
o.drop = {
  numbered: await runs('drop', m => (m.styles.heading[2].num = 'siman')),
  bare: await runs('drop', m => (m.styles.heading[2].num = 'none'))
}

// ---------- מספר העמוד מחוץ למסגרת מעוטרת ----------
{
  const meta = make(),
    border = { ...BORDER, style: 'frame-scrolls', width: 22, dist: { t: 16, r: 16, b: 16, l: 16 } }
  setDecor(meta, 'border', border)
  clearBorder(meta, border)
  const xml = await body([S.nodes.paragraph.create({ id: newId() }, S.text('א'))], meta),
    at = k => +new RegExp(`w:${k}="(\\d+)"`).exec(/<w:pgMar[^>]*>/.exec(xml)[0])[1] / 20
  o.footer = { clear: at('footer') > 16 + 22, room: at('bottom') > at('footer') + 14 }
}
return o
