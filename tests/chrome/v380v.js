// ברירות המחדל של תבנית "משנה ברורה": שורות אחרונות במרכז, הזחה בביאור הארוך, כותרת עם סימן, שם הספר ועמוד, ואות סעיף עם
// נקודה; ומה שלא משתנה – חיבור קיים, מסמך רגיל והתבנית הקודמת ("למפתחים")
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const M = await import('ky/src/doc/model.js')
const { basicMeta } = await import('ky/src/doc/basiclayout.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const { notesLikeTemplate } = await import('ky/src/ui/styles/bodynotes.js')
const { textStyles } = await import('ky/src/doc/textstyles.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0'),
  o = {}
let ids = 0
const id = () => 'n' + ++ids
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const T = n => S.text(Array.from({ length: n }, (_, i) => voc[(i * 5 + n) % voc.length]).join(' '))
const note = (sys, n) => S.nodes.note.create({ id: id(), sys }, [T(n)])
const seif = (...kids) => S.nodes.paragraph.create({ id: id(), style: 'seif' }, kids)
const body = (...kids) => S.nodes.paragraph.create({ id: id() }, kids)
const head = (level, t) => S.nodes.heading.create({ id: id(), level, numbered: false }, S.text(t))
const doc = S.nodes.doc.create(null, [
  head(2, 'סימן א׳'),
  head(3, 'הלכות הנהגת אדם בבוקר'),
  seif(T(40), note('s1', 31), note('s2', 60), S.text(' '), T(20), note('s1', 17)),
  seif(T(33), note('s1', 12)),
  head(2, 'סימן ב׳'),
  body(T(30), note('s1', 26), note('s2', 45), S.text(' '), T(20), note('s1', 38), note('s4', 6))
])
const summary = m => {
  const L = m.layout,
    s = k => L.sections.find(x => x.id === k)
  return {
    template: L.template,
    look: L.look ?? null,
    center: L.body.lastCenter ?? null,
    x1: [s('x1').lastCenter ?? null, s('x1').indent2 ?? null],
    x2: [s('x2').lastCenter ?? null, s('x2').indent2 ?? null],
    head: L.page.hfZones?.top.odd ?? null,
    pageNum: L.page.pageNum,
    seif: m.styles.para.seif.num ?? null,
    h3: [m.styles.heading[3].num, m.styles.heading[3].align],
    styles: textStyles(m).map(x => x.name)
  }
}
app.prefs.mbLook = 'on'

// 1. חיבור חדש בתבנית, ומעבר אליה מחיבור חדש שנכתב כמסמך רגיל
o.preset = summary(M.applyBookPreset(M.newDocMeta('ספר'), 'mb'))
const later = M.newDocMeta('ספר')
app.prefs.familiarUi = true
app.prefs.newDocLayout = 'print'
applyNewDocLayout(later)
o.plain = summary(later)
o.first = [M.switchTemplate(later, 'mb'), M.switchTemplate(later, 'mb')]
o.later = summary(later).head

// 2. במסמך הרגיל לא נשאר מה שהתבנית קבעה. השורה האחרונה במרכז היא ברירת המחדל שלו (doc/lastlines.js)
const basic = basicMeta(later)
o.basic = [
  basic.layout.body.lastCenter ?? null,
  basic.layout.sections.map(s => [s.lastCenter ?? null, s.indent2 ?? null])
]

// 3. חיבור שכבר מעומד במשנה ברורה לא משתנה, גם במעבר הלוך וחזור; והתבנית הקודמת – במתג
const old = M.newDocMeta('ספר')
delete old.layout.look
const before = JSON.stringify(old.layout)
M.switchTemplate(old, 'regular')
M.switchTemplate(old, 'mb')
o.old = JSON.stringify(old.layout) === before
app.prefs.mbLook = 'off'
o.off = summary(M.applyBookPreset(M.newDocMeta('ספר'), 'mb'))
app.prefs.mbLook = 'on'

// 4. סעיפים שכבר נכתבו לא מקבלים מספור
const typed = M.applyBookPreset(M.newDocMeta('ספר'), 'mb', doc)
o.typed = [typed.styles.para.seif.num ?? null, typed.styles.heading[3].num]

// 5. "ביאורים כמו בתבנית"
const like = M.newDocMeta('ספר')
M.switchTemplate(like, 'regular')
notesLikeTemplate(like, 'mb', 'tpl')
o.like = like.layout.sections.slice(0, 2).map(s => [s.lastCenter ?? null, s.indent2 ?? null])

// 6. העימוד עצמו, בשני המנועים
const book = M.applyBookPreset(M.newDocMeta('ארצות החיים'), 'mb')
for (const engine of ['lines', 'book']) {
  app.prefs.layoutEngine = engine
  out.replaceChildren()
  await layoutDocument(doc, book, measure, out)
  const zone = p => [...p.querySelectorAll('.phead > *')].map(x => x.textContent.trim())
  const last = p => getComputedStyle(p).textAlignLast
  o[engine] = {
    head: zone(out.querySelector('.pg, .page') || out),
    seif: [...out.querySelectorAll('.flow-piece p.st-seif')].map(p => p.textContent.slice(0, 3)),
    body: [
      ...new Set(
        [...out.querySelectorAll('.flow-piece p.st-body, .flow-piece p.st-seif, .flow-piece p:not([class])')].map(last)
      )
    ]
  }
  if (engine === 'lines') {
    // קו אחד, מעל הערות השוליים בלבד; ושורה במרכז אחת בסוף כל סימן, אף שהמספור ממשיך
    o.runEnds = [...out.querySelectorAll('.ln.run')].filter(l => l.style.textAlignLast === 'center').length
    o.rules = [...out.querySelectorAll('.ln-rule')].map(e => [
      e.firstChild.dataset.k,
      e.nextElementSibling?.textContent.trim().slice(0, 1)
    ])
  }
}
// בחירה של המשתמש במפריד קודמת לקו של התבנית
app.prefs.layoutEngine = 'lines'
book.settings.toraniRule = 'none'
out.replaceChildren()
await layoutDocument(doc, book, measure, out)
o.noRule = out.querySelectorAll('.ln-rule').length
return o
