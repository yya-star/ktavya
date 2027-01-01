// מפרידים מצוירים: מספיק עיטורים מכל סוג, כל אחד מצויר עם כיתוב ובלעדיו בלי לחרוג מהשורה, הצורות הוותיקות לא השתנו,
// והאפשרויות (צבע, רוחב, גודל, מקום הכיתוב) נשמרות רק כשהן בשימוש
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { slimJSON } = await import('ky/src/doc/lateattrs.js')
const { DIVIDER_LOOKS } = await import('ky/src/doc/dividers.js')
const { ornamentsOf } = await import('ky/src/shared/ornaments/registry.js')
const { exportHTML } = await import('ky/src/io/export/text.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newId } = await import('ky/src/util.js')
const { DOMParser: PMParser, DOMSerializer } = await import('prosemirror-model')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const v = docState.view
const D = (kind, a = {}) => S.nodes.divider.create({ id: newId(), kind, ...a })
const P = t => S.nodes.paragraph.create({ id: newId() }, S.text(t))
const dom = node => DOMSerializer.fromSchema(S).serializeNode(node)
const read = html =>
  PMParser.fromSchema(S).parse(Object.assign(document.createElement('div'), { innerHTML: html })).firstChild
const same = (a, b) => JSON.stringify({ ...a.attrs, id: 0 }) === JSON.stringify({ ...b.attrs, id: 0 })
const LIBRARY = ornamentsOf('divider', 'headpiece', 'tailpiece', 'medallion').map(r => r.id)

// ---------- כמה יש מכל סוג ----------
o.enough = Object.entries({ divider: 24, headpiece: 10, tailpiece: 10, medallion: 8 }).map(
  ([kind, least]) => kind + ': ' + (ornamentsOf(kind).length >= least)
)

// ---------- הצורות הוותיקות: אותו מבנה כמו תמיד ----------
o.classic = DIVIDER_LOOKS.flatMap(([kind]) =>
  ['', 'סימן א'].map(caption => dom(S.nodes.divider.create({ id: 'x', kind, caption })).outerHTML)
)
o.slim = [
  slimJSON(D('line').toJSON()),
  slimJSON(D('divider-olive', { color: '#1d4e89', width: 90, scale: 1.4, under: true }).toJSON())
].map(j => Object.keys(j.attrs))

// ---------- שמירה ב־HTML, וערכים זדוניים ----------
const sample = [
  ...LIBRARY.flatMap(k => [D(k), D(k, { caption: 'סימן ראשון' })]),
  D('divider-olive', { color: '#1d4e89', width: 90, scale: 1.4, caption: 'א', under: true }),
  D('line', { color: '#8a1c1c', width: 80 })
]
o.lost = sample.filter(n => !same(read(dom(n).outerHTML), n)).map(n => n.attrs.kind)
{
  const bad = read(
    `<div class="dvc" data-kind="divider-olive" data-color="red;background:url(x)" data-width="900" data-scale="-3" data-caption="&lt;img src=x&gt;"></div>`
  )
  o.evil = { ...bad.attrs, id: 0 }
  o.evilDrawn = [/url\(|red/.test(dom(bad).outerHTML), !!dom(bad).querySelector('img')]
  // מסמך מגירסה עתידית: הסוג נשמר, והמפריד נראה
  const future = read('<div class="dvc" data-kind="divider-from-the-future"></div>')
  o.future = [future.attrs.kind, dom(future).className]
}

// ---------- העורך והעמודים: כל מפריד נראה, ולא חורג מהשורה ----------
const long = 'כיתוב ארוך מאוד שאמור לגלוש לשתי שורות לפחות כי הוא ארוך יותר מן המקום שנותר בין שני צדי המפריד הזה'
const all = [
  ...sample,
  ...['divider-leaf', 'medallion-cartouche', 'medallion-pearls'].map(k => D(k, { caption: long }))
]
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [P('א'), ...all.flatMap(n => [n, P('טקסט')])]))
await w(1500)
const faults = root => {
  const list = [...root.querySelectorAll('.dvo')],
    out = []
  for (const e of list) {
    const box = e.getBoundingClientRect(),
      line = e.parentElement.getBoundingClientRect(),
      art = [...e.querySelectorAll('svg')].map(s => s.getBoundingClientRect()),
      cap = e.querySelector('.dvo-cap')?.getBoundingClientRect(),
      say = why => out.push(e.dataset.kind + ': ' + why)
    if (!art.length || art.some(r => r.height < 1)) say('אין ציור')
    if ([box, ...art].some(r => r.left < line.left - 2 || r.right > line.right + 2)) say('חורג מהשורה')
    if (art.some(r => r.bottom > box.bottom + 2 || r.top < box.top - 2)) say('חורג לגובה')
    if (cap && (cap.top < box.top - 2 || cap.bottom > box.bottom + 2)) say('הכיתוב חורג')
    if (Math.abs(box.left + box.right - line.left - line.right) > 4) say('לא במרכז')
  }
  return [list.length === all.filter(n => n.attrs.kind !== 'line').length, out]
}
o.editor = faults(v.dom)
const stage = document.body.appendChild(document.createElement('div')),
  out = document.body.appendChild(document.createElement('div'))
stage.style.cssText = out.style.cssText = 'position:absolute;left:-30000px;top:0'
for (const engine of ['lines', 'book']) {
  userPrefs.prefs.layoutEngine = engine
  const r = await layoutDocument(v.state.doc, docState.meta, stage, out)
  for (const p of r.pages) if (!p.isConnected) out.append(p)
  o[engine] = faults(out)
  out.replaceChildren()
}

// ---------- קובץ HTML: הציור כתוב בתוכו ----------
const file = new DOMParser().parseFromString(exportHTML(v.state.doc, docState.meta), 'text/html')
o.file = [...file.querySelectorAll('.dvo')].every(e => e.querySelector('svg path') && e.getAttribute('style'))
return o
