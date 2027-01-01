// השורה האחרונה במרכז בכל תבנית שנבחרת: בטקסט, בכותרות ובכל סוגי ההערות. ובעימוד הבסיסי כשבוחרים בו.
// דפי הכתיבה בפריסת הדפסה: v414writelast. פריסה שכבר שמורה לא משתנה, ומי שכיבה נשאר כבוי
const { layoutDocument } = await import('ky/src/layout/layout.js')
const model = await import('ky/src/doc/model.js')
const { basicChosen } = await import('ky/src/doc/lastlines.js')
const { basicMeta } = await import('ky/src/doc/basiclayout.js')
const { docCSS } = await import('ky/src/doc/docstyles.js')
const { layoutToRecord, layoutFromRecord } = await import('ky/src/doc/mylayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#fff')
const VOC = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const words = (n, k = 0) => Array.from({ length: n }, (_, i) => VOC[(i * 7 + n + k) % VOC.length]).join(' ')
const head = level => S.nodes.heading.create({ id: 'h' + level, level }, S.text(words(3, level)))
const doc = S.nodes.doc.create(null, [
  head(2),
  head(3),
  S.nodes.paragraph.create({ id: 'p' }, [
    S.text(words(40)),
    ...['s1', 's2', 's3', 's4'].map((sys, k) => S.nodes.note.create({ id: 'n' + k, sys }, S.text(words(33, k)))),
    S.text(' ' + words(33))
  ])
])
// השורה האחרונה של האלמנט במרכז השטח שלו: הרווח מימין ומשמאל שווה, ויש כזה
const centered = (el, box) => {
  const range = document.createRange()
  range.selectNodeContents(el)
  const rects = [...range.getClientRects()].filter(r => r.width > 1),
    low = Math.max(...rects.map(r => r.bottom)),
    last = rects.filter(r => r.bottom > low - 6),
    at = box.getBoundingClientRect(),
    left = Math.min(...last.map(r => r.left)) - at.left,
    right = at.right - Math.max(...last.map(r => r.right))
  return left > 3 && Math.abs(left - right) < 3
}
const fresh = (print = false) => {
  const meta = model.newDocMeta('בדיקה')
  meta.settings.printLayout = print
  return meta
}
const lasts = L => [
  L.body.lastCenter,
  L.body.lastHeads,
  L.sections.filter(s => s.position !== 'hidden').map(s => s.lastCenter)
]
const o = {}
try {
  o.templates = []
  for (const [key] of model.templateList()) {
    const meta = fresh()
    if (key === 'mb') model.applyBookPreset(meta, 'mb')
    else model.switchTemplate(meta, key)
    const { pages } = await layoutDocument(doc, meta, measure, out, {}),
      heads = pages.flatMap(p => [...p.querySelectorAll('h3')])
    o.templates.push([key, ...lasts(meta.layout), heads.length > 0 && heads.every(h => centered(h, h))])
  }
  // פריסה שמורה, וכיבוי של המשתמש
  const old = fresh()
  model.switchTemplate(old, 'friedman')
  for (const L of [old.layout]) {
    L.body.lastCenter = L.body.lastHeads = false
    for (const s of L.sections) s.lastCenter = false
  }
  model.switchTemplate(old, 'mb')
  model.switchTemplate(old, 'friedman')
  o.off = lasts(old.layout)
  const regular = fresh()
  model.switchTemplate(regular, 'regular')
  delete regular.layout.body.lastHeads
  delete regular.layout.body.lastCenter
  model.switchTemplate(regular, 'mb')
  model.switchTemplate(regular, 'regular')
  o.kept = lasts(regular.layout).slice(0, 2)
  // העימוד הבסיסי: חיבור קיים (גם אחרי שעמד בתבנית), בחירה מחדש, וכיבוי. בחיבור קיים דפי הכתיבה בלי מרכוז
  const plain = fresh(true)
  model.switchTemplate(plain, 'friedman')
  o.basic = [lasts(basicMeta(plain).layout)]
  const chosen = fresh(true)
  basicChosen(chosen)
  o.basic.push(lasts(basicMeta(chosen).layout))
  chosen.settings.basicLast = false
  basicChosen(chosen)
  o.basic.push(lasts(basicMeta(chosen).layout))
  const headRule = css => /h3\{[^}]*text-align-last:center/.test(css)
  o.css = [headRule(docCSS(plain)), headRule(docCSS(plain, '.pv')), headRule(docCSS(basicMeta(plain), '.pv'))]
  // פריט ברשימה ותא בטבלה נשארים בתחילת השורה, אלא אם הסגנון שלהם עצמו ממרכז
  const box = host('position:absolute;left:-30000px;top:0;width:400px')
  box.className = 'll-test'
  const listed = meta => {
    box.innerHTML =
      '<style>' +
      docCSS(meta, '.ll-test') +
      '</style><ol><li><p class="st-body">א</p></li></ol>' +
      '<table><tr><td><p class="st-body">א</p></td></tr></table><p class="st-body">א</p>'
    return [...box.querySelectorAll('p')].map(p => getComputedStyle(p).textAlignLast)
  }
  const list = fresh()
  model.switchTemplate(list, 'regular')
  o.list = [listed(list)]
  list.styles.para.body.lastCenter = true
  o.list.push(listed(list))
  box.remove()
  // תבנית אישית שומרת את הבחירה
  const mine = layoutFromRecord(layoutToRecord(old, 'שלי'), old.systems)
  o.mine = lasts(mine).slice(0, 2)
} finally {
  measure.remove()
  out.remove()
}
return o
