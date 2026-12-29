// מנוע השורות (layout/lines): אותן שורות ואותו טקסט כמו במנוע הקודם, כללי העמוד, חזרה למנוע הקודם, ובחירה בהגדרות
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { makeTab, addTab } = await import('ky/src/io/fileops.js')
const { PREF_DEFAULTS, checkPrefs } = await import('ky/src/io/storage.js')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#888')
const prefs = app.prefs
const o = {
  default: PREF_DEFAULTS.layoutEngine,
  badValue: checkPrefs({ layoutEngine: 'x' }).prefs.layoutEngine
}

let seed = 5
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc =
  'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים (73) בְּרֵאשִׁ֖ית עַל־פְּנֵ֣י Word 12-34 וכן'.split(
    ' '
  )
const words = n => Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' ')
const text = (t, ...marks) =>
  S.text(
    t,
    marks.map(m => S.marks[m].create())
  )
const note = (sys, n) => S.nodes.note.create({ id: newId('n'), sys }, text(words(n)))
const para = (attrs, ...c) => S.nodes.paragraph.create({ id: newId(), ...attrs }, c)
const parts = []
for (let i = 0; i < 60; i++) {
  if (i % 12 === 0) parts.push(S.nodes.heading.create({ id: newId(), level: 2 }, text('פרק ' + (i + 1))))
  parts.push(
    para(
      {
        firstIndent: i % 4 ? null : 1.5,
        align: i % 9 === 5 ? 'center' : null,
        keepTogether: i % 10 === 7 || null,
        track: i % 8 === 3 ? 15 : null
      },
      text(words(2) + ' ', 'bold'),
      text(words(20)),
      note('s1', 10 + (i % 5) * 12),
      text(' ' + words(25), ...(i % 6 === 2 ? ['rashi'] : [])),
      ...(i % 3 ? [] : [note('s2', 25), S.nodes.hard_break.create()]),
      text(' ' + words(30))
    )
  )
}
const doc = S.nodes.doc.create(null, parts)
const meta = newDocMeta('בדיקה')
meta.settings.printLayout = true
meta.settings.plPaginate = 'basic'
const run = async (engine, d, m) => {
  prefs.layoutEngine = engine
  return layoutDocument(d, m, measure, out, {})
}

// השורות כמו שהן נראות: מילים באותו גובה בתוך אותה תיבה
const range = document.createRange()
const lines = pages => {
  const all = []
  for (const box of pages.flatMap(p => [...p.querySelectorAll('.flow-bodybox, .flow-lane')])) {
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
    let y = null,
      s = ''
    for (let n; (n = walk.nextNode());)
      for (const m of n.data.matchAll(/[^\s־-]+[־-]*/g)) {
        range.setStart(n, m.index)
        range.setEnd(n, m.index + m[0].length)
        const r = range.getClientRects()[0]
        const mid = n.parentElement.closest('.nmark') ? y : r.top + r.height / 2
        if (y != null && mid - y > 8) {
          all.push(s)
          s = ''
        }
        if (mid != null) y = mid
        s += m[0]
      }
    all.push(s)
  }
  return all.sort()
}
const chars = pages =>
  pages
    .flatMap(p => [...p.querySelectorAll('.flow-piece')])
    .map(e => e.textContent)
    .sort()
    .join('')
    .replace(/\s/g, '').length

const a = await run('book', doc, meta),
  la = lines(a.pages),
  ca = chars(a.pages)
const b = await run('lines', doc, meta),
  lb = lines(b.pages)
o.engine = b.engine === 'lines' && !b.fallback
const count = new Map()
for (const x of la) count.set(x, (count.get(x) || 0) + 1)
const same = lb.filter(x => count.get(x) > 0 && count.set(x, count.get(x) - 1)).length
o.sameLines = same / la.length > 0.99 && la.length === lb.length
o.sameText = chars(b.pages) === ca
o.pagesClose = Math.abs(a.pages.length - b.pages.length) <= 1

// הביאורים צמודים לתחתית העמוד, הגוף לא עולה על הביאורים, וכל שורה בגובה שחושב
o.inPage = b.pages.every(p => {
  const f = p.querySelector('.flow-frame').getBoundingClientRect(),
    n = p.querySelector('.flow-notesbox')?.getBoundingClientRect(),
    last = [...p.querySelectorAll('.flow-bodybox .ln')].at(-1)?.getBoundingClientRect()
  return (!n || Math.abs(n.bottom - f.bottom) < 1) && (!last || last.bottom <= (n?.top ?? f.bottom) + 1)
})
o.heights = [...out.querySelectorAll('.ln')].every(l => {
  const h = l.getBoundingClientRect().height
  l.style.height = ''
  const real = l.getBoundingClientRect().height
  l.style.height = h + 'px'
  return Math.abs(real - h) < 0.05
})
o.noWide = [...out.querySelectorAll('.ln')].every(l => {
  range.selectNodeContents(l)
  return range.getBoundingClientRect().width <= l.getBoundingClientRect().width + 1
})
// ביאור מתחיל בעמוד של הציון שלו; "שמור יחד" – בעמוד אחד; כותרת לא אחרונה בעמוד
o.notesStart = b.pages.every(p =>
  [...p.querySelectorAll('.flow-bodybox .nmark')].every(m =>
    p.querySelector('.flow-piece[data-flow-id="' + m.dataset.nid + '"][data-from="0"]')
  )
)
const keep = new Set(parts.filter(n => n.attrs.keepTogether).map(n => n.attrs.id))
o.keepTogether = [...keep].every(id => out.querySelectorAll('.flow-piece[data-flow-id="' + id + '"]').length === 1)
o.headNotLast = b.pages.every(p => !p.querySelector('.flow-bodybox > .flow-piece:last-child h2'))

// מה שלא במנוע הזה – המנוע הקודם, עם הסבר
prefs.linesSides = 'off'
const gemara = newDocMeta('דף גמרא')
gemara.layout = templateLayout('gemara', gemara.systems)
const small = S.nodes.doc.create(null, parts.slice(0, 5))
const f = await run('lines', small, gemara)
o.fallback = !f.engine && !!f.fallback && !f.issues.length && f.pages.length > 0

// בחלונית: אותו חיבור, החלפה בהגדרות, ולחיצה על מילה מובילה למקום שלה בחיבור
out.replaceChildren()
prefs.layoutEngine = 'book'
prefs.paneScope = 'all'
addTab(makeTab(small, meta))
app.ui.setView('split')
const settle = async () => {
  await w(300)
  while (app.pv.state.running) await w(50)
}
await settle()
o.paneBefore = !document.querySelector('.pages-wrap .ln')
const { settingsDialog } = await import('ky/src/ui/dialogs/settings.js')
settingsDialog('layout')
await w(300)
const picker = [...document.querySelectorAll('.dlg.settings select')].find(s =>
  [...s.options].some(x => x.value === 'lines')
)
o.picker = picker?.value
picker.value = 'lines'
picker.dispatchEvent(new Event('change', { bubbles: true }))
await settle()
document.querySelector('.dlg.settings .dlg-x, .dlg.settings [aria-label="סגירה"]')?.click()
await app.pv.run(true)
await settle()
o.paneAfter = !!document.querySelector('.pages-wrap .ln')
const ln = document.querySelectorAll('.pages-wrap .flow-bodybox .ln')[6],
  walk = document.createTreeWalker(ln, NodeFilter.SHOW_TEXT)
let target = walk.nextNode()
while (target && !/[א-ת]{4}/.test(target.data)) target = walk.nextNode()
const at = /[א-ת]{4}/.exec(target.data)
range.setStart(target, at.index)
range.setEnd(target, at.index + 1)
ln.scrollIntoView({ block: 'center' })
const spot = range.getBoundingClientRect()
document.querySelectorAll('.dlg-back, .modal-back').forEach(x => x.remove())
target.parentElement.dispatchEvent(
  new MouseEvent('dblclick', { bubbles: true, clientX: spot.right - 1, clientY: spot.top + spot.height / 2 })
)
await w(150)
const pos = app.view.state.selection.from
o.click = app.view.state.doc.textBetween(pos, pos + 4) === at[0]
prefs.layoutEngine = 'book'
await app.pv.run(true)
await settle()
o.paneBack = !document.querySelector('.pages-wrap .ln') && !!document.querySelector('.pages-wrap .flow-piece')
measure.remove()
out.remove()
return o
