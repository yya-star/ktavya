// עיצוב גופן ופסקה כמו ב־Word (doc/runfx.js, doc/ctxspace.js, doc/outlinelevel.js):
// 1. אפקטי גופן ומאפייני פסקה נשמרים ל־Word ונקראים בחזרה (גם במצב Word), ונכתבים לפי ה־XML הנכון.
// 2. טקסט מוסתר לא נכנס לעימוד: אותו מספר עמודים ואותו גובה כמו בלעדיו.
// 3. בלי רווח בין פסקאות באותו סגנון – בעורך ובעימוד; ריווח "לפחות"; רמת חלוקה בתוכן העניינים.
const { app } = await import('ky/src/ctx.js')
const S = (await import('ky/src/doc/schema.js')).schema
const { exportDOCX } = await import('ky/src/io/export.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { readDocx } = await import('ky/src/io/docx/read.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const w = ms => new Promise(r => setTimeout(r, ms)),
  v = app.view,
  o = {},
  M = S.marks,
  t = (s, ms) => S.text(s, ms)
const fx = [
  M.underline.create({ kind: 'wavy', color: '#1155cc' }),
  M.strike.create({ double: true }),
  M.raise.create({ pt: -2 }),
  M.letterspace.create({ pt: 1.5 }),
  M.caps.create({ kind: 'small' })
]
const doc = S.nodes.doc.create(null, [
  S.nodes.paragraph.create({ id: 'p1' }, [
    t('רגיל '),
    t('גלי', [fx[0]]),
    t(' כפול', [fx[1]]),
    t(' מונמך', [fx[2]]),
    t(' מרווח', [fx[3]]),
    t(' Small', [fx[4]]),
    t(' מוסתר', [M.hidden.create()])
  ]),
  S.nodes.paragraph.create(
    {
      id: 'p2',
      lineMin: 20,
      ctxSpace: true,
      widow: false,
      mirror: true,
      outline: 2,
      indent: 2,
      spaceBefore: 12,
      spaceAfter: 12
    },
    t('פסקה ראשונה עם רמת חלוקה')
  ),
  S.nodes.paragraph.create({ id: 'p3', ctxSpace: true, spaceBefore: 12, spaceAfter: 12 }, t('פסקה שנייה באותו סגנון'))
])
// 1. Word
const { blob } = exportDOCX(doc, app.meta, {})
const buf = await blob.arrayBuffer(),
  rd = zipParts(buf)
const x = new TextDecoder().decode(await rd('word/document.xml', true))
o.xml = {
  u: /<w:u w:val="wave" w:color="1155CC"\/>/.test(x),
  dstrike: x.includes('<w:dstrike/>'),
  vanish: x.includes('<w:vanish/>'),
  pos: x.includes('<w:position w:val="-4"/>'),
  spacing: x.includes('<w:spacing w:val="30"/>'),
  smallCaps: x.includes('<w:smallCaps/>'),
  atLeast: x.includes('w:line="400" w:lineRule="atLeast"'),
  ctx: x.includes('<w:contextualSpacing/>'),
  widow: x.includes('<w:widowControl w:val="0"/>'),
  mirror: x.includes('<w:mirrorIndents/>'),
  outline: x.includes('<w:outlineLvl w:val="1"/>')
}
o.xmlValid = !new DOMParser().parseFromString(x, 'application/xml').querySelector('parsererror')
const back = async word => {
  const r = await readDocx(buf, { word })
  const ps = []
  r.doc.forEach(n => ps.push(n))
  const ms = new Set()
  ps[0].forEach(c =>
    c.marks.forEach(m =>
      ms.add(
        m.type.name +
          (m.attrs.kind ? ':' + m.attrs.kind : '') +
          (m.attrs.color ? ':' + m.attrs.color : '') +
          (m.attrs.double ? ':dbl' : '') +
          (m.attrs.pt != null ? ':' + m.attrs.pt : '')
      )
    )
  )
  const a = ps[1]?.attrs || {}
  return {
    marks: [...ms].filter(s => !/^(font|size|wchar|color|bold)/.test(s)).sort(),
    type1: ps[1]?.type.name,
    p2: [a.lineMin, a.ctxSpace, a.widow, a.mirror, a.outline],
    hiddenText: ps[0].textContent.includes('מוסתר')
  }
}
o.back = await back(false)
o.backWord = await back(true)
// 2+3. עימוד
let m = document.getElementById('T-m')
if (!m) {
  m = document.createElement('div')
  m.id = 'T-m'
  m.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(m)
}
let out = document.getElementById('T-out')
if (!out) {
  out = document.createElement('div')
  out.id = 'T-out'
  out.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:#888'
  document.body.append(out)
}
const meta = structuredClone(app.meta),
  filler = 'שורת מילוי ארוכה בגוף הטקסט כדי למלא עמודים אחדים בחיבור הבדיקה '
const mk = hidden =>
  S.nodes.doc.create(
    null,
    Array.from({ length: 40 }, (_, i) =>
      S.nodes.paragraph.create({ id: 'f' + i }, [
        t(filler + i),
        ...(hidden ? [t(' ' + filler.repeat(3), [M.hidden.create()])] : [])
      ])
    )
  )
const ra = await layoutDocument(mk(false), meta, m, out),
  pa = ra.pages.length,
  ha = ra.pages.map(p => p.querySelector('.flow-bodybox')?.scrollHeight).join()
const rb = await layoutDocument(mk(true), meta, m, out)
o.hiddenNoEffect =
  pa === rb.pages.length && ha === rb.pages.map(p => p.querySelector('.flow-bodybox')?.scrollHeight).join() && pa > 1
const rc = await layoutDocument(doc, meta, m, out),
  pg = rc.pages[0]
const pe = id => pg.querySelector(`[data-bid="${id}"]`),
  cs = e => e && getComputedStyle(e)
o.layoutCtx = [cs(pe('p2'))?.marginBottom, cs(pe('p3'))?.marginTop]
o.layoutHidden = getComputedStyle(pg.querySelector('.ky-hidden')).display
// עורך
v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, doc.content))
await w(300)
const ed = id => v.dom.querySelector(`[data-bid="${id}"]`)
o.editorCtx = [cs(ed('p2')).marginBottom, cs(ed('p3')).marginTop, cs(ed('p2')).marginTop]
o.lineMin = parseFloat(cs(ed('p2')).lineHeight) >= 26
o.editorHiddenShown = getComputedStyle(v.dom.querySelector('.ky-hidden')).display
const { tocLevel } = await import('ky/src/doc/outlinelevel.js')
o.toc = []
v.state.doc.forEach(n => {
  if (tocLevel(n)) o.toc.push(n.attrs.id + ':' + tocLevel(n))
})
// הזחות מראה בעימוד: בעמוד זוגי ההזחה עוברת לצד השני; בלי רווח באותו סגנון גם מהסגנון (וב־Word)
const mdoc = S.nodes.doc.create(
  null,
  Array.from({ length: 40 }, (_, i) =>
    S.nodes.paragraph.create({ id: 'm' + i, mirror: true, indent: 3 }, t(filler + i))
  )
)
const rm = await layoutDocument(mdoc, meta, m, out),
  side = pg => {
    const e = pg.querySelector('[data-mirror]')
    return e ? [getComputedStyle(e).marginInlineStart, getComputedStyle(e).marginInlineEnd].join('/') : ''
  }
o.mirror = [side(rm.pages[0]), side(rm.pages[1])]
const sm = structuredClone(app.meta),
  sid = sm.settings.defaultStyle || 'body'
sm.styles.para[sid].ctxSpace = true
const sx = new TextDecoder().decode(
  await zipParts(
    await exportDOCX(
      S.nodes.doc.create(null, [
        S.nodes.paragraph.create({ id: 's1' }, t('א')),
        S.nodes.paragraph.create({ id: 's2' }, t('ב'))
      ]),
      sm,
      {}
    ).blob.arrayBuffer()
  )('word/document.xml', true)
)
o.styleCtxWord = (sx.match(/<w:contextualSpacing\/>/g) || []).length
// החלונות נפתחים בלי שגיאה (גופן עם "אפקטים", פסקה עם האפשרויות החדשות)
v.dispatch(v.state.tr.setSelection(app.TextSelection ? app.TextSelection.create(v.state.doc, 3, 6) : v.state.selection))
const nd = () => document.querySelectorAll('select,input').length
let n0 = nd()
try {
  app.ui.fontDialog()
  await w(200)
  o.fontDlg = nd() - n0 > 8
} catch (e) {
  o.fontDlg = String(e)
}
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
document.querySelectorAll('.modal,.dlg-back,.ky-dialog').forEach(e => e.remove())
await w(200)
n0 = nd()
try {
  app.ui.paraDialog()
  await w(200)
  o.paraDlg = nd() - n0 > 8
} catch (e) {
  o.paraDlg = String(e)
}
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
document.querySelectorAll('.modal,.dlg-back,.ky-dialog').forEach(e => e.remove())
return o
