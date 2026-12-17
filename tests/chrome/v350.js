// משנה ברורה: ביאור שהציון שלו בעמוד לא נחתך אחרי שתיים־שלוש שורות כשהגוף ממלא את העמוד – הגוף מתקצר והביאור נשלם בעמוד;
// ביאור שממשיך לרוחב מלא – בלי רצועה ריקה לפני החלק הרחב; סימן הביאור בפריסת הדפסה בשורה הראשונה; "בלי מפריד" – בלי קו מעל המדור התחתון
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const voc = 'קרלקחיפ חיפקלר דגכדג כגדכ הגדכה גחדכלג כלחגדכי כחלגדכיחל גכי חלכי גחכ לגחד חגדכ'.split(' ')
const w = n => Array.from({ length: n }, (_, i) => voc[(i * 7) % voc.length]).join(' ')
const note = (sys, n) => schema.nodes.note.create({ id: newId('n'), sys }, schema.text(w(n)))
const e = example('mb-right')
Object.assign(e.meta.layout.page, { w: 210, h: 297 })
const P = c => schema.nodes.paragraph.create({ id: newId() }, c)
const doc = schema.nodes.doc.create(null, [
  schema.nodes.heading.create({ id: newId(), level: 1 }, schema.text('חיבור חדש')),
  P([schema.text(w(90)), note('s1', 120), schema.text(' ' + w(60))]),
  P([schema.text(w(80)), note('s2', 120), schema.text(' ' + w(70))]),
  P([schema.text(w(120))]),
  P([schema.text(w(90)), note('s1', 120), schema.text(' ' + w(40))]),
  P([schema.text(w(70)), note('s2', 120), schema.text(' ' + w(30))]),
  P([schema.text(w(60))])
])
const m = document.createElement('div')
m.style.cssText = 'position:absolute;left:-30000px;top:0'
document.body.append(m)
const o = document.createElement('div')
o.style.cssText = 'position:absolute;left:0;top:0'
document.body.append(o)
const r = await layoutDocument(doc, e.meta, m, o)
const pg = r.pages[0]
const pr = pg.getBoundingClientRect()
const notes = [...pg.querySelectorAll('.flow-piece:has(.flow-note)')]
  .filter(x => !x.closest('.flow-margin'))
  .map(x => x.getBoundingClientRect())
  .filter(x => x.height)
const top = Math.min(...notes.map(x => x.top)),
  bottom = Math.max(...notes.map(x => x.bottom))
// הביאורים של העמוד הראשון תופסים יותר משישית מגובה העמוד (לפני התיקון – כשתי שורות)
const out = { pages: r.pages.length, notesSixth: bottom - top > pr.height / 6 }
// ביאור ראשון ארוך ושני קצר: הראשון ממשיך לרוחב מלא, צמוד לסוף הטור הצר שלו
const doc2 = schema.nodes.doc.create(null, [
  P([schema.text(w(60)), note('s1', 160), schema.text(' ' + w(20)), note('s2', 40), schema.text(' ' + w(40))])
])
const r2 = await layoutDocument(doc2, e.meta, m, o)
const pair = r2.pages[0].querySelector('.flow-pair'),
  wide = r2.pages[0].querySelector('.flow-wide')
out.wideTouches =
  !!pair &&
  !!wide &&
  Math.abs(wide.getBoundingClientRect().top - pair.children[0].lastElementChild.getBoundingClientRect().bottom) < 2
// "בלי מפריד": הקו מעל המדור התחתון שקוף (המידות לא משתנות)
const fake = document.createElement('article')
fake.className = 'page adaptive-page'
fake.dataset.rule = 'none'
fake.innerHTML = '<div class="flow-notesbox"><div class="flow-band"></div><div class="flow-bottom">x</div></div>'
document.body.append(fake)
const line = () => getComputedStyle(fake.querySelector('.flow-bottom')).borderTopColor
out.noRuleNoLine = line() === 'rgba(0, 0, 0, 0)'
fake.dataset.rule = 'torah'
out.ruleKeepsLine = line() !== 'rgba(0, 0, 0, 0)'
fake.remove()
// פריסת הדפסה: סימן הביאור (כפתור) בשורה הראשונה ולא באמצע הביאור
const box = document.createElement('div')
box.innerHTML =
  '<div class="pw-row" style="width:300px"><button class="pw-lab">(א)</button><div class="pw-txt">' +
  'מילה '.repeat(200) +
  '</div></div>'
document.body.append(box)
const rg = document.createRange()
rg.selectNodeContents(box.querySelector('.pw-lab'))
out.labelOnFirstLine = rg.getClientRects()[0].top - box.firstChild.getBoundingClientRect().top < 10
box.remove()
m.remove()
o.remove()
return out
