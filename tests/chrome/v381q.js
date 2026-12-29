// שיבוץ ביאורים מקבצים נפרדים במקומם בטקסט, והתאמת קודים נפרדת לכל קובץ: המקום של כל ציון, מה שלא נמצא, מה שאין לו סעיף,
// ושום מילה לא אובדת
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { importCodesDialog, importCodes } = await import('ky/src/ui/dialogs/importcodes.js')
const { scanCodes, suggestActions } = await import('ky/src/io/codes/scan.js')
const { align, wordsIn } = await import('ky/src/io/codes/match.js')
const { numberOf } = await import('ky/src/io/codes/place.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}
let id = 0
const D = lines =>
  S.nodes.doc.create(
    null,
    lines.map(t => S.nodes.paragraph.create({ id: 'p' + ++id }, S.text(t)))
  )
const show = got => {
  const names = got.meta.styles.wchars
  const inline = n => {
    let s = ''
    n.forEach(c => {
      if (c.type.name === 'note') s += '{' + c.attrs.sys + ' ' + inline(c) + '}'
      else if (!c.isText) s += '/'
      else {
        const m = c.marks.map(x => (x.type.name === 'wchar' ? names[x.attrs.id].name : x.type.name)).join('+')
        s += m ? '[' + m + ':' + c.text + ']' : c.text
      }
    })
    return s
  }
  const out = []
  got.doc.forEach(n => out.push((n.type.name === 'heading' ? 'h' + n.attrs.level + ' ' : '') + inline(n)))
  return out
}
const source = (name, lines, sys) => {
  const r = { doc: D(lines) }
  return { name, r, sys, map: suggestActions(scanCodes([r])) }
}
const letters = doc => {
  let n = 0
  doc.descendants(x => {
    if (x.isText) n += (x.text.match(/[א-ת]/g) || []).length
  })
  return n
}

const TEXT = [
  '!2 א',
  '!3 א',
  '48השולחן עומד בחדר, והכיסא עומד לידו. ועל כן שניהם במקום אחד22',
  '!3 ב',
  '48הספר מונח על המדף העליון, ואף על פי כן אפשר להגיע אליו22',
  '!2 ב',
  '!3 א',
  '48השולחן השני גדול מן הראשון, והנר עומד עליו22'
]
const A = [
  'באר הדוגמה',
  'S2 סימן א',
  'S3 סעיף א',
  'S4 ס"ק א',
  '<b>השולחן.</b> ביאור ראשון',
  'S4 ס"ק ב',
  '<b>עומד לידו.</b> העמידה השנייה, לא הראשונה',
  'המשך בפסקה נוספת',
  'S4 ס"ק ג',
  '<b>וע"כ.</b> ראשי תיבות בדיבור',
  'S4 ס"ק ה',
  '<b>הספר מונח.</b> שייך לסעיף הבא',
  'S3 סעיף ב',
  'S4 ס"ק ו',
  '<b>המדפים.</b> דומה ולא שווה',
  'S4 ס"ק ז',
  '<b>מילה שאינה.</b> אין לה מקום',
  'S4 ס"ק ח',
  '<b>ואע"פ כן.</b> אחרי זו שלא נמצאה',
  'S2 סימן ב',
  'S3 סעיף א',
  'S4 ס"ק א',
  '<b>והנר.</b> בסימן השני',
  'S3 סעיף ט',
  'S4 ס"ק ב',
  '<b>השולחן השני.</b> הסעיף לא קיים',
  'S2 סימן ז',
  'S3 סעיף א',
  'S4 ס"ק א',
  '<b>כלום.</b> הסימן לא קיים'
]
const parts = [source('פנים.txt', TEXT), source('באר.txt', A, 's1')],
  got = importCodes(parts, {}),
  sys = got.meta.systems.find(s => s.id === 's1')
o.text = show(got)
o.issues = got.issues
o.sums = [got.placed, got.guessed, got.left]
o.system = [sys.name, sys.reset]
o.valid = (() => {
  try {
    got.doc.check()
    return true
  } catch (e) {
    return String(e)
  }
})()
// כל המילים של הביאורים נשארו: חסרים רק המספרים והשם, שנעשו המספור והשם של סוג ההערה
o.kept = ['ביאור ראשון', 'בפסקה נוספת', 'אין לה מקום', 'הסעיף לא קיים', 'הסימן לא קיים'].every(
  t => got.doc.textContent.split(t).length === 2
)
o.before = show(importCodes(parts, {}, { before: true, names: { s1: 'שם אחר' } }))[1]
// בלי מספרי ס״ק ובלי סעיפים: כל פסקה שמתחילה במודגש היא ביאור
o.simple = show(
  importCodes(
    [
      source('א.txt', ['סימן א', 'הבית גדול והחצר קטנה', 'סימן ב', 'החצר רחבה']),
      source(
        'ב.txt',
        ['סימן א', '<b>והחצר</b> ראשון', 'עוד שורה', '<b>קטנה</b> שני', 'סימן ב', '<b>החצר</b> שלישי'],
        's2'
      )
    ],
    {}
  )
)
// שני סוגי ביאור, עם אותו קוד במשמעות אחרת בכל קובץ, ושני קבצים של טקסט
const two = importCodes(
  [
    {
      ...source('א.txt', ['!2 א', '<b>הראשון</b> והשני', '!2 ב', '<b>השלישי</b> והרביעי']),
      map: { '!2': 'siman', '<b>': 'style:המחבר', '</b>': 'end' }
    },
    { ...source('ג.txt', ['!2 ג', 'החמישי והשישי']), map: { '!2': 'siman' } },
    {
      ...source('ב.txt', ['S2 סימן א', '<b>והשני</b> ביאור', 'S2 סימן ג', '<b>והשישי</b> ביאור'], 's1'),
      map: { S2: 'h2', '<b>': 'bold', '</b>': 'end' }
    },
    {
      ...source('ד.txt', ['S2 סימן ב', '<b>השלישי</b> אחר'], 's2'),
      map: { S2: 'h2', '<b>': 'style:המחבר', '</b>': 'end' }
    }
  ],
  {}
)
o.two = show(two)
o.styles = Object.values(two.meta.styles.wchars).map(s => s.name)
o.numbers = ['סימן קכ״ח', "סי' ב", 'ס"\'ק יב', 'סעיף 12', 'ג', 'סימן א דיני הבוקר', 'שלום לכולם', 'דבר'].map(t => {
  const n = numberOf(t)
  return n && n.value
})
// חיבור גדול: 10,000 מילים ו־700 ביאורים, כולם במקומם
const many = Array.from(
    { length: 10000 },
    (_, i) =>
      'מ' +
      'אבגדהוזחטיכלנסעפקרשת'[i % 20] +
      'אבגדהוזחטי'[((i / 20) % 10) | 0] +
      'אבגדהוזחטי'[((i / 200) % 10) | 0] +
      'קרש'[((i / 2000) % 3) | 0]
  ),
  lemmas = Array.from({ length: 700 }, (_, i) => many.slice(i * 13, i * 13 + 3).join(' ')),
  time = performance.now(),
  found = align(
    wordsIn(many.join(' ')).map(x => x.text),
    lemmas
  )
o.many = [found.filter((g, i) => g.at === i * 13).length, performance.now() - time < 6000]

// החלון: קובץ אחד טקסט ואחד ביאורים
const file = (name, lines) => new File([lines.join('\n')], name, { type: 'text/plain' })
const dlg = () => [...document.querySelectorAll('.dlg')].at(-1)
const press = async text => {
  ;[...dlg().querySelectorAll('button')].find(b => b.textContent.trim().startsWith(text)).click()
  await w(200)
}
const set = async (el, v) => {
  el.value = v
  el.dispatchEvent(new Event('change', { bubbles: true }))
  await w(30)
}
const byLabel = t => dlg().querySelector('[aria-label="' + t + '"]')
const codes = () =>
  [...dlg().querySelectorAll('.codes-table tbody tr')].map(r => r.dataset.code + ' ' + r.querySelector('select').value)
await importCodesDialog([file('1 פנים.txt', TEXT), file('2 באר.txt', A)])
o.together = codes().length
o.oneGroup = !byLabel('הקודים של')?.offsetParent
await set(byLabel('מה יש בקובץ 2 באר.txt'), 's1')
o.groups = [...byLabel('הקודים של').options].map(x => x.textContent)
o.first = codes()
await set(byLabel('הקודים של'), '1')
o.second = codes()
await set(dlg().querySelector('tr[data-code="<b>"] select'), 'style')
await set(byLabel('הקודים של'), '0')
await set(byLabel('הקודים של'), '1')
o.keeps = dlg().querySelector('tr[data-code="<b>"] select').value
;[...dlg().querySelectorAll('label')]
  .find(l => l.textContent.includes('נפרדת לכל קובץ'))
  .querySelector('input')
  .click()
await w(50)
o.apart = [...byLabel('הקודים של').options].map(x => x.textContent)
await set(byLabel('מה יש בקובץ 1 פנים.txt'), 's2')
await press('ייבוא')
o.needsText = dlg().textContent.includes('הקודים של')
await set(byLabel('מה יש בקובץ 1 פנים.txt'), '')
await press('ייבוא')
await w(500)
o.report = dlg().querySelector('p').textContent
await press('סגירה')
let count = 0
app.view.state.doc.descendants(n => {
  if (n.type.name === 'note') count++
})
o.opened = [count, app.meta.systems.find(s => s.id === 's1').name]
o.letters = letters(app.view.state.doc) === letters(got.doc)
return o
