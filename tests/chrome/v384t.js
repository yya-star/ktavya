// יוצר התבניות בחלון אחד: כל שדה של עימוד רשום בקטלוג, כל הגדרה נשמרת בתבנית וחוזרת ממנה, מעבר בין המצבים וסגירה
// בלי שמירה לא משנים כלום, הגדרה שלא פועלת נעולה, וקובץ עם ערכים זרים מנוקה
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { runCommand } = await import('ky/src/commands.js')
const { templateLayout, readyLayout } = await import('ky/src/doc/model.js')
const { mbLayoutLook } = await import('ky/src/doc/mblook.js')
const { layoutToRecord, layoutFromRecord, checkRecord } = await import('ky/src/doc/mylayout.js')
const { toraniRuleStyle, sideConf, setSideConf, setToraniRule } = await import('ky/src/doc/notelook.js')
const { LAYOUT_ITEMS, SECTION_FIELDS } = await import('ky/src/ui/dialogs/settings/layoutitems.js')
const { lookOf, replaceLook } = await import('ky/src/doc/looks.js')
const { makeDraft } = await import('ky/src/ui/dialogs/layoutmaker/draft.js')
const { FULL, makerRows } = await import('ky/src/ui/dialogs/layoutmaker/full.js')
const { SIMPLE } = await import('ky/src/ui/dialogs/layoutmaker/simple.js')
const S = await import('ky/src/io/layoutstore.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const o = {}
addTab(makeTab(example('mb-right').doc, example('mb-right').meta))
await wait(800)
const { systems } = app.meta
const TPL = ['regular', 'mb', 'sa', 'gemara', 'parallel', 'nehardea', 'friedman']

// כל שדה בעימוד של כל תבנית רשום
const known = new Set(Object.values(LAYOUT_ITEMS).flatMap(i => i.keys)),
  internal = new Set(['template', 'sections', 'mine', 'marks', 'preset', 'ready']),
  innerSec = new Set(['id', 'systems', 'colsManual', 'rule'])
const missing = new Set()
for (const t of TPL) {
  const L = mbLayoutLook(readyLayout(t, systems))
  for (const [k, v] of Object.entries(L)) {
    if (internal.has(k)) continue
    const keys = v && typeof v === 'object' ? Object.keys(v).map(x => k + '.' + x) : [k]
    for (const x of keys) if (!known.has(x)) missing.add(x)
  }
  for (const s of L.sections)
    for (const k of Object.keys(s)) if (!innerSec.has(k) && !SECTION_FIELDS.includes(k)) missing.add('sections.' + k)
}
o.missing = [...missing]

// כל פקד במצב המלא: השינוי נכנס לטיוטה, נשמר בתבנית וחוזר ממנה זהה
const makeCtx = d => ({
  asks: () => true,
  meta: d.meta,
  nameOf: s => s.title,
  colorOf: () => '',
  changed: d.commit,
  paint() {},
  redraw() {},
  setMark(k, v) {
    d.meta.layout.marks = { ...d.meta.layout.marks, [k]: v }
  }
})
const topics = Object.keys(FULL),
  dead = [],
  lost = []
let tried = 0
// תיבת סימון שולחת change רק כשהיא במסמך
const host = document.createElement('div')
document.body.append(host)
for (const t of TPL) {
  const d = makeDraft(app.meta, null)
  d.start(t)
  const ctx = makeCtx(d),
    clean = JSON.stringify(d.meta.layout),
    cleanLook = lookOf(d.meta)
  for (const topic of topics) {
    const fields = () => {
      host.replaceChildren(...FULL[topic](ctx).filter(Boolean))
      // הטקסט והכותרות נבדקים ב־v390; מדורים באותו מקום – אותם שדות, ומספיק אחד
      for (const e of host.querySelectorAll('.tc')) e.remove()
      const seen = new Set()
      for (const card of host.querySelectorAll('[data-section-card], .sec-card')) {
        const place = card.querySelector('select')?.value
        if (seen.has(place)) card.remove()
        seen.add(place)
      }
      return [...host.querySelectorAll('select, input')].filter(
        f => !f.disabled && !f.closest('[inert], .fontbox') && f.getAttribute('aria-label') !== 'המדור שממנו מעתיקים'
      )
    }
    for (let i = 0; ; i++) {
      d.meta.layout = JSON.parse(clean)
      replaceLook(d.meta, cleanLook)
      d.commit()
      const f = fields()[i]
      if (!f) break
      const before = JSON.stringify(d.meta.layout)
      if (f.type === 'checkbox') f.click()
      else {
        const { value } = f
        if (f.tagName === 'SELECT') f.value = [...f.options].find(x => x.value !== value && !x.disabled)?.value ?? value
        else if (f.type === 'number') {
          const next = value === '' ? 10 : +value + +f.step
          f.value = next > +f.max ? +value - +f.step : next
        } else f.value = value + 'א'
        if (f.value === value) continue
        f.dispatchEvent(new Event('change', { bubbles: true }))
      }
      tried++
      const L = d.meta.layout,
        name = [
          t,
          topic,
          f.getAttribute('aria-label') ||
            f.closest('.frm, .sec-grid')?.querySelector('[id="' + f.getAttribute('aria-labelledby') + '"]')
              ?.textContent ||
            i
        ].join(' / ')
      const sameLook = JSON.stringify(lookOf(d.meta)) === JSON.stringify(cleanLook)
      if (JSON.stringify(L) === before && sameLook) dead.push(name)
      try {
        const rec = checkRecord(JSON.parse(JSON.stringify(layoutToRecord({ systems, layout: L }, 'ת'))))
        const back = layoutFromRecord(rec, systems)
        delete back.mine
        const flat = x =>
          JSON.stringify(x, (k, v) =>
            v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v
          )
        const want = JSON.parse(JSON.stringify(L))
        delete want.mine
        delete want.preset
        if (flat(back) !== flat(want)) lost.push(name)
      } catch (e) {
        lost.push(name + ': ' + e.message)
      }
    }
  }
}
host.remove()
o.tried = tried > 150
o.dead = dead
o.lost = lost
// מה נעול בכל צורת דף
o.locked = Object.fromEntries(
  TPL.map(t => {
    const d = makeDraft(app.meta, null)
    d.start(t)
    return [
      t,
      makerRows(makeCtx(d))
        .filter(r => r.off)
        .map(r => r.id)
        .join(' ')
    ]
  })
)
// בניית שני המצבים לא משנה ערכים
o.pure = TPL.every(t => {
  const d = makeDraft(app.meta, null)
  d.start(t)
  const was = JSON.stringify(d.meta.layout)
  for (const k of topics) for (const set of [SIMPLE, FULL]) set[k](makeCtx(d))
  return JSON.stringify(d.meta.layout) === was
})

// החלון עצמו
const q = s => document.querySelector('.maker-dlg ' + s)
const btn = (root, text) => [...root.querySelectorAll('button')].find(b => b.textContent.includes(text))
const meta0 = JSON.stringify(app.meta)
runCommand('layout_maker')
await wait(200)
o.topics = document.querySelectorAll('.maker-dlg [data-topic]').length
btn(q('.lw-cards'), 'שולחן ערוך').click()
await wait(50)
o.sketch = document.querySelectorAll('.maker-dlg .ls-side').length
q('[data-topic=page]').click()
btn(q('.lm-topic'), 'B5').click()
const size = () => btn(q('.lm-topic'), 'B5').classList.contains('on')
o.undo = [size()]
btn(q('.lm-bar'), 'ביטול שינוי').click()
o.undo.push(size())
btn(q('.lm-bar'), 'חזרה').click()
o.undo.push(size())
const find = q('.lm-search')
find.value = 'כריכה'
find.dispatchEvent(new Event('input'))
o.found = [...document.querySelectorAll('.maker-dlg .set-content .l')].map(x => x.textContent)
find.value = 'סימון מודגש'
find.dispatchEvent(new Event('input'))
o.foundNotes = !!btn(q('.set-content'), 'בכל אחד מסוגי')
q('.dlg-x').click()
await wait(150)
const ask = [...document.querySelectorAll('.dlg.small')].at(-1)
o.asks = !!ask
btn(ask, 'סגירה בלי שמירה').click()
await wait(150)
o.closed = !document.querySelector('.maker-dlg')
o.docSame = JSON.stringify(app.meta) === meta0

// שמירה והחלה
runCommand('layout_maker')
await wait(200)
btn(q('.lw-cards'), 'שולחן ערוך').click()
await wait(50)
q('[data-topic=gaps]').click()
btn(q('.lm-topic'), 'קו לכל הרוחב').click()
q('[data-topic=save]').click()
const name = q('.lm-topic input[type=text]')
name.value = 'צדדים'
name.dispatchEvent(new Event('input'))
btn(q('.lm-topic'), 'שמירת התבנית').click()
await wait(500)
const L = app.meta.layout
o.applied = [L.mine?.name, L.template, toraniRuleStyle(app.meta), app.meta.settings.toraniRule ?? null]
// המפריד וכותרות הצד של התבנית: שינוי בחיבור נכתב אליה, ובתבנית אחרת הגדרת החיבור במקומה
setToraniRule(app.meta, 'short')
L.marks.sideHead = { side: 'left', look: 'box' }
setSideConf(app.meta, { look: 'shade' })
o.marks = [L.marks, sideConf(app.meta).side, sideConf({ ...app.meta, layout: { ...L, marks: undefined } }).look]
S.deleteMyLayout(L.mine.id)

// קובץ מבחוץ: ערכים לא מוכרים במפריד ובכותרות הצד לא נכנסים לדף
const rec = layoutToRecord({ systems, layout: templateLayout('mb', systems) }, 'זר')
rec.layout.marks = { toraniRule: '"><b>', sideHead: { look: 'x y', side: 'left', size: 900, font: 5 }, other: 1 }
o.cleaned = checkRecord(rec).layout.marks
rec.layout.marks = 'x'
o.dropped = 'marks' in checkRecord(rec).layout
rec.layout.sections[0].position = 'inline'
o.inline = same(checkRecord(rec).layout.sections[0].position, 'inline')
return o
