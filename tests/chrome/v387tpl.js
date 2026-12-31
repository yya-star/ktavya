// המראה בתוך תבנית עימוד: שמירה, החלה בחיבור אחר וחזרה; "ספר קלאסי" כתבנית; קובץ מתוכנה אחרת; והתיקייה המשותפת
const { newDocMeta, switchTemplate, applyBookPreset, templateList, layoutKey } = await import('ky/src/doc/model.js')
const M = await import('ky/src/doc/mylayout.js')
const Y = { ...(await import('ky/src/doc/layoutstyle.js')), ...(await import('ky/src/doc/looks.js')) }
const S = await import('ky/src/io/layoutstore.js')
const { disk, ls } = await import('ky/src/io/disk.js')
const o = {}
const look = m => ({
  body: m.styles.para.body.font + ' ' + m.styles.para.body.size,
  head: m.styles.heading[1].deco + ' ' + m.styles.heading[1].num,
  mark: m.systems[0].markFmt,
  rule: m.settings.noteRule || ''
})
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// תבנית שנשמרה בחיבור אחד נראית אותו דבר בחיבור אחר
const from = newDocMeta('א')
switchTemplate(from, 'sa')
Object.assign(from.styles.para.body, { font: 'David Libre', size: 15 })
Object.assign(from.styles.heading[1], { deco: 'arch', num: 'custom', numBefore: 'שער', dropTop: 30 })
from.systems[0].markFmt = 'num'
from.systems[0].markSize = 0.6
from.settings.noteRule = 'orn'
const rec = M.checkRecord(
  JSON.parse(JSON.stringify(M.layoutToRecord(from, 'מעוצבת', '', Y.lookOf(from), { look: 'gate' })))
)
const to = newDocMeta('ב'),
  was = JSON.stringify([to.styles, to.systems, to.settings])
M.applyMyLayout(to, rec)
o.applied = [look(to), same(Y.lookOf(to), Y.lookOf(from)), rec.style.cover]
// שינוי של המשתמש נשאר, וכל השאר חוזר כשעוברים לתבנית אחרת
to.styles.para.source.size = 9
switchTemplate(to, 'mb')
o.kept = to.styles.para.source.size
delete to.styles.para.source.size
const restored = JSON.parse(was)
delete restored[0].para.source.size
o.restored = same(
  [to.styles, to.systems, to.settings].map(x => sorted(x)),
  restored.map(x => sorted(x))
)
M.applyMyLayout(to, rec)
o.back = [look(to), to.styles.para.source.size]
function sorted(x) {
  if (Array.isArray(x)) return x.map(sorted)
  if (!x || typeof x !== 'object') return x
  return Object.fromEntries(
    Object.keys(x)
      .sort()
      .map(k => [k, sorted(x[k])])
  )
}

// תוכנה אחרת שינתה את התבנית: קובע החלק המשותף
const other = JSON.parse(JSON.stringify(rec))
other.saved = '2030-01-01T00:00:00.000Z'
other.style.body.size = 20
other.app['roshem-office'] = { v: 3, values: { a: 1 } }
other.app.evil = { x: 1 }
const m3 = newDocMeta('ג')
M.applyMyLayout(m3, M.checkRecord(other))
o.other = [m3.styles.para.body.size, m3.styles.para.seif.size, m3.systems[0].markFmt]

// ערכים לא מוכרים: נפתחת בלעדיהם, ואומרת מה חסר
const odd = JSON.parse(JSON.stringify(other))
Object.assign(odd.style, { rule: 'x', cover: 'moon' })
odd.style.body = { font: 'a";}b{', size: 900, lh: 1.5 }
odd.style.headings[1] = { deco: 'cube', size: 18 }
o.missing = Y.missingInStyle(odd.style)
o.cleaned = (({ body, headings, rule, cover }) => [body, headings[1], rule, cover])(M.checkRecord(odd).style)
const hostile = JSON.parse(JSON.stringify(rec))
hostile.app.roshem.values = {
  'para.body.font': '"}*{',
  'para.__proto__.x': 1,
  'heading.1.constructor': 1,
  'mark.main-0.role': 'x'
}
o.hostile = Y.lookOfRecord(M.checkRecord(hostile))
const plain = { ...rec }
delete plain.style
delete plain.app
const m4 = newDocMeta('ד'),
  b4 = JSON.stringify(m4.styles)
M.applyMyLayout(m4, M.checkRecord(plain))
o.plain = JSON.stringify(m4.styles) === b4

// ספר קלאסי ברשימה, ומעבר ממנו לרגיל ובחזרה
o.list = templateList().map(t => t[0])
const m5 = newDocMeta('ה')
applyBookPreset(m5, 'classic')
const cols = () =>
  layoutKey(m5.layout) + ':' + m5.layout.sections.filter(s => s.position === 'bottom').map(s => s.columns)
o.classic = [cols()]
for (const k of ['regular', 'classic']) {
  switchTemplate(m5, k)
  o.classic.push(cols())
}

// התיקייה המשותפת, מול שרת מדומה
const fetch0 = window.fetch,
  dir = new Map()
let exists = true,
  unread = 0
window.fetch = async (url, init) => {
  const q = JSON.parse(init.body || '{}')
  let out = {}
  if (url.endsWith('/list')) out = { templates: [...dir.values()], unread, exists }
  else if (url.endsWith('/templates/save')) dir.set(q.id, q.text)
  else if (url.endsWith('/templates/delete')) dir.delete(q.id)
  return new Response(JSON.stringify(out))
}
const names = () => S.myLayouts().map(r => r.name + (r.style ? '*' : ''))
const tick = () => new Promise(r => setTimeout(r, 30))
disk.on = true
try {
  const mine = S.saveMyLayout(rec)
  await tick()
  o.written = dir.size
  // נשמרה בתוכנה אחרת: תבנית חדשה, ושינוי בקיימת
  const add = { ...JSON.parse(JSON.stringify(plain)), id: 'other1', name: 'מהתוסף' }
  dir.set('other1', JSON.stringify(add))
  dir.set(mine.id, JSON.stringify({ ...other, name: 'שונתה' }))
  await S.refreshShared()
  o.merged = names()
  // שמירה חוזרת ברושם משאירה את ההגדרות של התוכנה האחרת ואת המראה
  const again = { ...M.layoutToRecord({ ...from, layout: { ...from.layout, mine: { id: mine.id } } }, 'שונתה') }
  const kept = S.saveMyLayout(again)
  o.keptApp = [Object.keys(kept.app).sort(), kept.style.body.size]
  await tick()
  unread = 1
  dir.delete('other1')
  await S.refreshShared()
  o.unsure = names().length
  unread = 0
  await S.refreshShared()
  o.deleted = names()
  // תיקייה שנעלמה כולה נכתבת מחדש
  dir.clear()
  exists = false
  await S.refreshShared()
  o.rewritten = [names().length, dir.size]
  S.deleteMyLayout(mine.id)
  await tick()
  o.removed = [names().length, dir.size]
} finally {
  disk.on = false
  window.fetch = fetch0
}
return o
