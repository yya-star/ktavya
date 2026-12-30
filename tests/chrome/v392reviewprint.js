// אפשרויות הדפסה: טווחי עמודים, זוגיים, סדר הפוך, עותקים, כמה עמודים על דף ונייר אחר – בדפי הכתיבה ובעימוד הספר,
// הטקסט המסומן בלבד, תצוגה מקדימה של הסידור, ובחירה שאין בה עמודים שלא מדפיסה דבר
const { docState } = await import('ky/src/ctx/doc.js')
const { services } = await import('ky/src/ctx/services.js')
const { runCommand } = await import('ky/src/commands.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const G = await import('ky/src/ui/pages/pagepick.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const { TextSelection } = await import('prosemirror-state')
const w = ms => new Promise(r => setTimeout(r, ms))
const o = {}

// ---------- החשבון ----------
o.ranges = ['1,3,5-8', '5-', '-2', '8-6', '3 , 4', '2 - 4, 6', '9', '0', 'א', '2-1-3', ''].map(x => [
  x,
  G.parseRanges(x, 8)
])
o.pick = [
  G.pickPages({ which: 'all', parity: 'odd', reverse: true }, 6),
  G.pickPages({ which: 'current', current: 4 }, 6),
  G.pickPages({ which: 'ranges', ranges: '2-5', parity: 'even' }, 6)
]
o.sheets = [G.sheetsOf([1, 2, 3], { per: 2, copies: 2 }), G.sheetsOf([1, 2], { copies: 2, collate: false })]
o.grids = G.PER_SHEET.map(per => {
  const g = G.sheetGrid({ W: 210, H: 297, per, paper: 'a4' })
  return [per, g.PW + '×' + g.PH, g.cols + '×' + g.rows, Math.round(g.scale * 100)]
})

// ---------- דפי הכתיבה ----------
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const P = (text, note) =>
  S.nodes.paragraph.create({ id: newId() }, [
    S.text(text),
    ...(note ? [S.nodes.note.create({ id: newId(), sys: 's4' }, S.text(note))] : [])
  ])
const text = Array.from({ length: 34 }, (_, i) => P('פסקה ' + (i + 1) + '. ' + T.repeat(4)))
text.splice(2, 0, P('הקטע שמסומן', 'הערה על הקטע'))
const meta = PL.applyNewDocLayout(M.newDocMeta('הדפסה'))
F.addTab(F.makeTab(S.nodes.doc.create(null, text), meta))
await w(1200)
let printed = null
window.print = () => {
  const root = document.getElementById('print-root')
  const page = [...root.children].find(e => e.tagName === 'STYLE' && /@page/.test(e.textContent))
  const items = [...root.children].filter(e => e.tagName !== 'STYLE')
  const nameOf = e => (e.textContent.match(/פסקה (\d+)\./) || [])[1]
  printed = {
    size: /size:([^;]*)/.exec(page.textContent)[1],
    pages: items.map(e =>
      e.matches('.print-nup')
        ? [...e.children].map(c => [
            nameOf(c),
            c.style.left,
            c.style.top,
            /scale\(([\d.]+)/.exec(c.firstChild.style.transform)[1].slice(0, 5)
          ])
        : nameOf(e) || e.textContent.slice(0, 40)
    )
  }
  window.dispatchEvent(new Event('afterprint'))
}
const until = async test => {
  for (let i = 0; i < 200 && !test(); i++) await w(50)
  return test()
}
const box = () => document.querySelector('.dlg.print-options')
const field = label =>
  [...box().querySelectorAll('.frm > label, .frm .chk-row > label')].find(l => l.textContent === label)
const control = label => document.getElementById(field(label).htmlFor) || field(label).nextElementSibling
const set = (label, value) => {
  const c = control(label),
    f = c.matches('input,select') ? c : c.querySelector('input,select')
  if (f.type === 'checkbox') f.click()
  else {
    f.value = value
    f.dispatchEvent(new Event(f.type === 'text' ? 'input' : 'change', { bubbles: true }))
  }
}
const status = () => box().querySelector('.po-status').textContent
const print = async change => {
  printed = null
  runCommand('print_options')
  await until(box)
  await until(() => !/מחשב/.test(status()))
  change()
  const s = status()
  ;[...box().querySelectorAll('.dlg-foot .btn')][0].click()
  await until(() => printed)
  return [s, printed]
}
const total = services.pageWrite.pages.length
o.total = total
o.all = await print(() => {})
o.some = await print(() => set('עמודים', '1,3-4'))
o.oddBack = await print(() => {
  set('אילו מהם', 'odd')
  set('מהעמוד האחרון לראשון')
})
o.four = await print(() => {
  set('עמודים', '1-4')
  set('עמודים על כל דף', '4')
  set('גודל הנייר', 'a4')
  set('עותקים', '2')
})
o.a3 = (
  await print(() => {
    set('עמודים', '2')
    set('גודל הנייר', 'a3')
  })
)[1]
runCommand('print_options')
await until(box)
o.fields = [...box().querySelectorAll('select')][0].options.length
set('עמודים', '99')
o.bad = [status(), box().querySelector('.dlg-foot .pri').disabled]
set('עמודים', '3')
o.drawing = [...box().querySelectorAll('.po-page')].map(x => x.textContent)
// תצוגה מקדימה של אותו סידור
set('עמודים', '1-3')
set('עמודים על כל דף', '2')
;[...box().querySelectorAll('.dlg-foot .btn')][1].click()
await until(() => document.querySelectorAll('.pp-sheet').length)
await w(200)
o.preview = [
  document.querySelector('.pp-info').textContent,
  document.querySelectorAll('.pp-sheet').length,
  document.querySelectorAll('.pp-sheet .print-cell').length
]
printed = null
document.querySelector('.pp-dlg .dlg-foot .pri').click()
await until(() => printed)
o.fromPreview = printed

// ---------- הבחירה ----------
{
  const { view } = docState
  let at = 0
  view.state.doc.forEach((n, off) => {
    if (n.textContent.startsWith('הקטע')) at = off + 1
  })
  view.dispatch(
    view.state.tr.setSelection(
      TextSelection.create(view.state.doc, at, at + view.state.doc.nodeAt(at - 1).content.size)
    )
  )
  o.selection = await print(() => set('מה להדפיס', 'selection'))
}

// ---------- דפי הכתיבה עצמם, ותצוגת העמודים ----------
docState.meta.settings.plPaginate = 'pages'
o.writing = await print(() => {
  set('עמודים', '2,1')
  set('עמודים על כל דף', '2')
})
docState.meta.settings.plPaginate = 'basic'
services.ui.setView('pages')
await until(() => services.pv.state.result && !services.pv.state.running)
await w(500)
o.book = await print(() => {
  set('עמודים', '1-2')
  set('עמודים על כל דף', '2')
  set('גודל הנייר', 'a4')
})
return o
