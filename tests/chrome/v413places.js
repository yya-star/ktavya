// "מי עומד איפה" בלחיצה על ציור הדף, "התבנית של המסמך הנוכחי", ותבנית שמורה שלא משתנה
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { layoutToRecord } = await import('ky/src/doc/mylayout.js')
const { myLayouts, saveMyLayout, importLayoutsText, freeName } = await import('ky/src/io/layoutstore.js')
const { TEMPLATES } = await import('ky/src/doc/model.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
const q = s => document.querySelector('.maker-dlg ' + s)
const all = s => [...document.querySelectorAll('.maker-dlg ' + s)]
const text = list => list.map(e => e.textContent)
const kind = name => all('.pm-kind').find(b => b.querySelector('b').textContent === name)
const at = (place, k = 0) => all('.pm [data-place="' + place + '"]')[k]
// מי עומד בכל מקום במפה, בלי המקומות הפנויים
const map = () => all('.pm [data-place]:not(.pm-free)').map(b => b.dataset.place + ': ' + b.textContent)
const open = async id => {
  runCommand(id)
  await wait(200)
}
const close = async () => {
  q('.dlg-x').click()
  await wait(100)
  const yes = [...document.querySelectorAll('.dlg.small button')].find(b => b.textContent === 'סגירה בלי שמירה')
  yes?.click()
  await wait(100)
}

const ex = example('mb-right')
addTab(makeTab(ex.doc, ex.meta))
await wait(600)

// במסמך שני סוגי הערות, ורק עליהם שואלים
await open('layout_doc_template')
o.title = document.querySelector('.maker-dlg h2').textContent
o.kinds = text(all('.pm-kind b'))
o.start = map()
o.disabled = at('inner').disabled
const [first, second] = o.kinds
// בוחרים סוג ולוחצים על הצד
kind(first).click()
o.picking = [!!q('.pm-picking'), at('inner').disabled]
at('inner').click()
o.side = map()
// לחיצה בציור על הערה, ואז על הערה אחרת: מתחלפים
at('inner').click()
at('bottom').click()
o.swap = map()
// בשוליים, בסוף החיבור ולא מודפס
for (const place of ['margin-outer', 'end', 'hidden', 'bottom']) {
  kind(second).click()
  at(place, all('.pm [data-place="' + place + '"]').length - 1).click()
  o[place] = map()
}
// ביטול: שינוי אחד אחורה
;[...q('.lm-bar').querySelectorAll('button')].find(b => b.textContent === 'ביטול שינוי').click()
o.undo = map()
await close()

// משנה ברורה: החלפה בתוך הזוג נראית בדף
await open('layout_doc_template')
kind(first).click()
at('bottom', 1).click()
o.pair = map()

// שמירה: חלה על המסמך ונוספת לרשימה
const names = () => myLayouts().map(r => r.name)
const before = myLayouts().length
const save = async name => {
  q('[data-topic=save]').click()
  const input = q('.lm-topic input[type=text]')
  input.value = name
  input.dispatchEvent(new Event('input'))
  q('.lm-topic .btn.pri').click()
  await wait(300)
}
await save('לניסיון')
o.saved = [myLayouts().length - before, names().at(-1), app.meta.layout.mine?.name]
const kept = JSON.stringify(myLayouts().find(r => r.name === 'לניסיון'))

// אותו שם: נוספת תבנית, והראשונה לא משתנה
await open('layout_doc_template')
kind(first).click()
at('end').click()
await save('לניסיון')
o.again = [myLayouts().length - before, names().at(-1)]
o.untouched = JSON.stringify(myLayouts().find(r => r.name === 'לניסיון')) === kept
o.builtin = freeName(TEMPLATES.mb.name)

// ייבוא: אותו קובץ לא מוסיף דבר, וגרסה אחרת של אותה תבנית נוספת לידה
const rec = saveMyLayout(layoutToRecord({ ...app.meta, layout: { ...app.meta.layout, mine: undefined } }, 'מקובץ')),
  file = r => JSON.stringify({ format: 'ktav-layout', version: 1, templates: [r] }),
  count = myLayouts().length
importLayoutsText(file(rec))
o.sameFile = myLayouts().length - count
const [other] = importLayoutsText(file({ ...rec, saved: '2026-01-01T00:00:00.000Z' }))
o.newer = [myLayouts().length - count, other.name, other.id !== rec.id]

// ביוצר הכללי – כל סוגי ההערות
await open('layout_maker')
q('[data-topic=place]').click()
o.general = all('.pm-kind').length > 2
await close()
return o
