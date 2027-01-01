// עיטורי כותרות ואותיות פתיחה: הרשומות תקינות, הציור במסך ובצורות אחד, אותו מראה בעורך ובשני מנועי העימוד גם בכותרת
// שנשברת לכמה שורות ובטור צר, הגלריות בוחרות בצעד ביטול אחד, ומה שלא נבחר לא נשמר
const { docState } = await import('ky/src/ctx/doc.js')
const { userPrefs } = await import('ky/src/ctx/prefs.js')
const { runCommand } = await import('ky/src/commands.js')
const { setHeadingDeco } = await import('ky/src/commands/format.js')
const { HEAD_LOOKS } = await import('ky/src/shared/ornaments/data/heads.js')
const { CAP_LOOKS } = await import('ky/src/shared/ornaments/data/caps.js')
const { OLD_HEADS } = await import('ky/src/shared/ornaments/data/oldheads.js')
const { flexShapes, flexSvg } = await import('ky/src/shared/ornaments/flex.js')
const { headLookCss } = await import('ky/src/ornaments/looks.js')
const { PATH } = await import('ky/src/shared/ornaments/path.js')
const M = await import('ky/src/doc/model.js')
const { docCSS } = await import('ky/src/doc/docstyles.js')
const { cleanPageFields } = await import('ky/src/doc/pagefields.js')
const { exportHTML } = await import('ky/src/io/export/text.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { slimJSON } = await import('ky/src/doc/lateattrs.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { headPanel } = await import('ky/src/ui/looks/headgallery.js')
const { lookField, headLooks } = await import('ky/src/ui/looks/lookgrid.js')
const { newId } = await import('ky/src/util.js')
const { DOMParser: PMParser, DOMSerializer } = await import('prosemirror-model')
const { TextSelection } = await import('prosemirror-state')
const { undo } = await import('prosemirror-history')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const v = docState.view
const long = ' בכותרת ארוכה מאוד שנשברת לשתי שורות או לשלוש, ואפילו עוד קצת'
const text = n => 'טקסט הפסקה שאחרי הכותרת נמשך כמה שורות. '.repeat(n)
const H = (deco, t = 'סימן א', a = {}) =>
  S.nodes.heading.create({ id: newId(), level: 1, deco, numbered: false, ...a }, S.text(t))
const P = (a = {}, n = 8) => S.nodes.paragraph.create({ id: newId(), ...a }, S.text(text(n)))

// ---------- הנתונים ----------
const strokes = parts => parts.flatMap(p => p.paths || []),
  all = [...HEAD_LOOKS, ...CAP_LOOKS, ...Object.values(OLD_HEADS)]
o.counts = [HEAD_LOOKS.length, CAP_LOOKS.length, Object.keys(M.HEADING_DECOS).length]
o.ids =
  new Set(Object.keys(M.HEADING_DECOS)).size === HEAD_LOOKS.length + 14 && HEAD_LOOKS.every(l => /^[a-z]+$/.test(l.id))
o.badPaths = all.filter(l => strokes(l.parts).some(s => !PATH.test(s.d) || !!s.fill === !!s.w)).map(l => l.id)
o.badSvg = all.filter(l => {
  const svg = new DOMParser().parseFromString(flexSvg(l.parts, { unit: 0.3, color: '#123456' }), 'image/svg+xml')
  return svg.querySelector('parsererror')
}).length
// הצורות נשארות בתוך התיבה בכל גודל
o.outside = all.flatMap(l =>
  [
    [120, 40],
    [300, 160]
  ].flatMap(([bw, bh]) => {
    const xs = flexShapes(l.parts, { w: bw, h: bh }, 0.2).flatMap(s =>
        s.path.flatMap(([, ...n]) => n.filter((_, i) => i % 2 === 0))
      ),
      out = Math.max(-Math.min(...xs, 0), Math.max(...xs, 0) - bw)
    return out > 1.5 ? [[l.id, Math.round(out)]] : []
  })
)
o.evilColor = headLookCss('ribbon', 12, 'red;}x{').includes('red')

// ---------- שמירה ----------
const node = P({ dropcap: true, capLook: 'leaves' })
o.saved = [slimJSON(P().toJSON()).attrs.capLook === undefined, slimJSON(node.toJSON()).attrs.capLook]
const read = html =>
  PMParser.fromSchema(S).parse(Object.assign(document.createElement('div'), { innerHTML: html })).firstChild.attrs
    .capLook
o.html = [
  read(DOMSerializer.fromSchema(S).serializeNode(node).outerHTML),
  read(`<p data-dropcap="2" data-cap="x'] {}">אב</p>`),
  read('<p data-cap="box">אב</p>')
]
const L = { body: { opener: 3, openerLook: 'evil' }, page: {}, sections: [] }
cleanPageFields(L)
o.opener = L.body

// ---------- בעורך ובעימוד ----------
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, [H('cartouche'), P({ dropcap: 2, capLook: 'box' })]))
await w(400)
const h1 = v.dom.querySelector('h1'),
  letter = getComputedStyle(v.dom.querySelector('p'), '::first-letter')
o.editor = [
  getComputedStyle(h1).backgroundImage.startsWith('url("data:image/svg'),
  letter.backgroundImage.startsWith('url(')
]
// עיטור מצויר של הסגנון נראה גם בכתיבה
docState.meta.styles.heading[1].deco = 'ribbon'
v.dispatch(
  v.state.tr.setNodeMarkup(0, null, { ...v.state.doc.firstChild.attrs, deco: null }).setMeta('metaChanged', true)
)
o.byStyle = v.dom.querySelector('h1').className.includes('deco-ribbon')

const stage = document.body.appendChild(document.createElement('div')),
  out = document.body.appendChild(document.createElement('div'))
stage.style.cssText = out.style.cssText = 'position:absolute;left:-30000px;top:0'
const doc = S.nodes.doc.create(
  null,
  HEAD_LOOKS.flatMap((l, i) => [
    H(l.id, i % 2 ? 'סימן א' : 'סימן' + long, { level: 1 + (i % 2) }),
    P({ dropcap: [true, 2, 4][i % 3], capLook: CAP_LOOKS[i % CAP_LOOKS.length].id })
  ])
)
for (const [name, engine, cols] of [
  ['lines', 'lines', 1],
  ['book', 'book', 1],
  ['narrow', 'lines', 2],
  ['narrowBook', 'book', 2]
]) {
  userPrefs.prefs.layoutEngine = engine
  const meta = M.newDocMeta('א')
  Object.assign(meta.layout.body, { columns: cols, headInCols: true })
  const r = await layoutDocument(doc, meta, stage, out)
  for (const p of r.pages) if (!p.isConnected) out.append(p)
  const heads = r.pages.flatMap(p => [...p.querySelectorAll('.hd')]),
    seen = {}
  let bad = 0
  for (const h of heads) {
    const box = h.getBoundingClientRect(),
      range = document.createRange(),
      own = [...h.classList].find(c => c.startsWith('deco-'))
    range.selectNodeContents(h)
    const ink = range.getBoundingClientRect(),
      column = h.parentElement.getBoundingClientRect()
    const fits =
      ink.left >= box.left - 1 && ink.right <= box.right + 1 && ink.top >= box.top - 3 && ink.bottom <= box.bottom + 3
    if (!fits || box.width > column.width + 1 || !getComputedStyle(h).backgroundImage.startsWith('url(')) bad++
    seen[own] = 1
  }
  // בתחתית העמוד: האות במסגרת עם כל השורות שלידה
  const caps = [...out.querySelectorAll('.ln-cap')].filter(c => c.style.background.includes('svg')).length
  o[name] = { heads: Object.keys(seen).length, bad, caps: engine === 'lines' ? caps >= CAP_LOOKS.length : null }
  for (const p of r.pages) p.remove()
}

// ---------- הגלריות ----------
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 2)))
await w(600) // כדי שהפעולה שנבדקת לא תתאחד בביטול עם הכנת החיבור
const before = JSON.stringify(v.state.doc)
let closed = 0
const panel = document.body.appendChild(headPanel(() => closed++))
o.panel = [panel.querySelectorAll('.gal-card').length, panel.querySelector('[aria-checked="true"]').dataset.id]
panel.querySelector('[data-id="crown"]').click()
o.chosen = [v.state.doc.firstChild.attrs.deco, closed]
undo(v.state, v.dispatch)
o.undo = JSON.stringify(v.state.doc) === before
panel.remove()
{
  let got = ''
  const field = document.body.appendChild(
    lookField(
      () => headLooks(),
      'plain',
      id => (got = id),
      'צורת הכותרת'
    )
  )
  field.querySelector('button').click()
  const open = !!field.querySelector('.look-panel:popover-open'),
    focused = document.activeElement.dataset.id
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
  const next = document.activeElement.dataset.id
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  const shut = !field.querySelector('.look-panel')
  field.querySelector('button').click()
  field.querySelector('[data-id="sprigs"]').click()
  o.field = [open, focused, next, shut, got, field.dataset.value, !field.querySelector('.look-panel')]
  field.remove()
}
v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, v.state.doc.firstChild.nodeSize + 3)))
await w(600)
runCommand('dropcap_look')
await w(500)
const dlg = document.querySelector('.dlg')
dlg.querySelector('[data-id="vine"]').click()
;[...dlg.querySelectorAll('.btn')].find(b => b.textContent === 'אישור').click()
await w(50)
o.capDialog = [v.state.doc.child(1).attrs.dropcap, v.state.doc.child(1).attrs.capLook]
undo(v.state, v.dispatch)
o.capUndo = v.state.doc.child(1).attrs.capLook
setHeadingDeco('crown')

// ---------- קובץ HTML ----------
{
  const page = exportHTML(
    S.nodes.doc.create(null, [H('book'), P({ dropcap: true, capLook: 'solid' })]),
    M.newDocMeta('א')
  )
  o.file = [
    page.includes('h1.deco-book{'),
    page.includes('h1.deco-crown{'),
    page.includes("[data-cap='solid']::first-letter{")
  ]
  o.css = Math.round(docCSS(M.newDocMeta('א')).length / 50000)
}
return o
