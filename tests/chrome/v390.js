// כרטיס אחיד ביוצר התבניות: הטקסט, הכותרות והמפרשים באותן קבוצות; כל שינוי נשמר בתבנית וחוזר בביטול, נראה בתצוגה,
// והחיבור הפתוח לא משתנה עד השמירה
const { app } = await import('ky/src/ctx.js')
const { example } = await import('ky/src/doc/examples.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { lookOf } = await import('ky/src/doc/looks.js')
const { applyMyLayout, checkRecord, layoutToRecord } = await import('ky/src/doc/mylayout.js')
const { switchTemplate, newDocMeta } = await import('ky/src/doc/model.js')
const { makeDraft } = await import('ky/src/ui/dialogs/layoutmaker/draft.js')
const { FULL } = await import('ky/src/ui/dialogs/layoutmaker/full.js')
const { SIMPLE } = await import('ky/src/ui/dialogs/layoutmaker/simple.js')
const { setBody } = await import('ky/src/ui/dialogs/layoutmaker/textcard.js')
const { realPreview } = await import('ky/src/ui/dialogs/layoutreal.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
addTab(makeTab(example('mb-right').doc, example('mb-right').meta))
await wait(600)
const source = JSON.stringify(app.meta)
const host = document.createElement('div')
document.body.append(host)
const ctxOf = d => ({
  meta: d.meta,
  organized: true,
  nameOf: s => s.title,
  colorOf: () => '',
  changed: d.commit,
  paint() {},
  redraw() {},
  setMark() {}
})
const open = (d, kind, topic) =>
  host.replaceChildren(...(kind === 'full' ? FULL : SIMPLE)[topic](ctxOf(d)).filter(Boolean))
const groups = sel => [...host.querySelectorAll(sel + ' [data-group-of]')].map(e => e.dataset.groupOf)

// אותו סדר קבוצות בכרטיס של הטקסט ובכרטיס של מפרש
{
  const d = makeDraft(app.meta, null)
  d.start('gemara')
  open(d, 'full', 'text')
  o.body = groups('[data-card=body]')
  o.headings = host.querySelectorAll('[data-heading]').length
  open(d, 'full', 'notes')
  o.note = groups('.sec-card').slice(0, 5)
  // "להחיל על כל המפרשים": האותיות בלבד
  const [one, two] = d.meta.layout.sections
  Object.assign(one, { font: 'David Libre', fontSize: 8, wordSpace: 140, lh: 1.7 })
  const lh = two.lh
  open(d, 'full', 'notes')
  host.querySelector('.sec-card [data-group-of=letters] .sec-share').click()
  o.share = [two.font, two.fontSize, two.wordSpace, two.lh === lh]
}
// כל פקד של הטקסט והכותרות: משנה, נשמר בתבנית וחוזר ממנה, וביטול מחזיר בדיוק
{
  const dead = [],
    lost = [],
    stuck = []
  let n = 0
  for (let i = 0; ; i++) {
    const d = makeDraft(app.meta, null)
    d.start('mb')
    const before = JSON.stringify(lookOf(d.meta))
    open(d, 'full', 'text')
    const f = [...host.querySelectorAll('.tc select, .tc input')].filter(
      e => !e.disabled && !/יחידת המידה|ההזחה/.test(e.getAttribute('aria-label') || '')
    )[i]
    if (!f) break
    n++
    const name = (f.closest('[data-heading]')?.dataset.heading || '') + (f.getAttribute('aria-label') || i)
    if (f.type === 'checkbox') f.click()
    else {
      f.value =
        f.tagName === 'SELECT'
          ? [...f.options].find(x => x.value !== f.value && x.value && x.value !== 'none').value
          : (+f.value || 100) + 5 * f.step
      f.dispatchEvent(new Event('change', { bubbles: true }))
    }
    const look = lookOf(d.meta),
      now = JSON.stringify(look)
    if (now === before) dead.push(name)
    const rec = checkRecord(JSON.parse(JSON.stringify(layoutToRecord(d.meta, 'ת', '', look)))),
      doc = newDocMeta('א')
    switchTemplate(doc, 'mb')
    const own = JSON.stringify(lookOf(doc))
    applyMyLayout(doc, rec)
    const got = lookOf(doc)
    if (Object.entries(look).some(([k, v]) => k.startsWith('para.body') && (got[k] ?? null) !== v)) lost.push(name)
    switchTemplate(doc, 'mb')
    if (JSON.stringify(lookOf(doc)) !== own) stuck.push('חזרה: ' + name)
    d.undo()
    if (JSON.stringify(lookOf(d.meta)) !== before) stuck.push(name)
  }
  Object.assign(o, { many: n > 30, dead, lost, stuck })
}
// סגנון ששונה מהטקסט באותו שדה נשאר כמו שהוא
{
  const P = { body: { size: 13 }, dibur: { size: 13 }, seif: { size: 15 } }
  setBody(P, 'size', 11)
  setBody(P, 'wordSpace', 120)
  o.together = P
}
// המצב הפשוט, והתצוגה מראה את הטקסט של הטיוטה
{
  const d = makeDraft(app.meta, null)
  d.start('mb')
  open(d, 'simple', 'text')
  ;[...host.querySelectorAll('.tc .lw-choice button')].find(b => b.textContent === 'גדולות').click()
  o.simple = d.meta.styles.para.body.size
  const view = realPreview(),
    box = document.createElement('div')
  box.style.width = '600px'
  box.append(view.el)
  document.body.append(box)
  const size = () => {
    const p = view.el.querySelector('.flow-bodybox p')
    return p ? Math.round((parseFloat(getComputedStyle(p).fontSize) * 72) / 96) : 0
  }
  const shown = async look => {
    view.el.querySelector('.lw-real-row')?.remove()
    view.update(d.meta.layout, 0, look)
    for (let i = 0; i < 300 && !size(); i++) await wait(20)
    return size()
  }
  o.preview = [await shown(lookOf(d.meta)), (await shown(null)) === Math.round(app.meta.styles.para.body.size)]
  view.dispose()
  box.remove()
}
host.remove()
o.untouched = JSON.stringify(app.meta) === source
return o
