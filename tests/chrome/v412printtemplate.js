// בחירת תבנית בחלונית ההדפסה (ui/pages/templatepages.js): מסמך Word וחיבור מודפסים לפי תבנית קיימת שנבחרה להדפסה הזאת,
// והמסמך, התבנית של החיבור וההדפסה הרגילה נשארים כמו שהיו
const { docState } = await import('ky/src/ctx/doc.js')
const { services } = await import('ky/src/ctx/services.js')
const { runCommand } = await import('ky/src/commands.js')
const F = await import('ky/src/io/fileops.js')
const M = await import('ky/src/doc/model.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const ML = await import('ky/src/doc/mylayout.js')
const LS = await import('ky/src/io/layoutstore.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const until = async test => {
  for (let i = 0; i < 400 && !test(); i++) await w(50)
  return test()
}
const o = {}
let printed = null
window.print = () => {
  const root = document.getElementById('print-root'),
    items = [...root.children].filter(e => e.tagName !== 'STYLE'),
    p = root.querySelector('.pv p')
  printed = {
    pages: items.length,
    text: items
      .map(e => e.textContent)
      .join(' ')
      .replace(/\s+/g, ' '),
    own: items.every(e => e.hasAttribute('data-measure-id') || e.querySelector('[data-measure-id]')),
    size: p && getComputedStyle(p).fontSize,
    last: p && getComputedStyle(p).textAlignLast
  }
  window.dispatchEvent(new Event('afterprint'))
}
const box = () => document.querySelector('.dlg.print-options')
const choice = root => root.querySelector('.print-template')
const status = () => box().querySelector('.po-status').textContent
const choose = (select, key) => {
  select.value = key
  select.dispatchEvent(new Event('change'))
}
const open = async key => {
  runCommand('print_options')
  await until(box)
  if (key) choose(choice(box()), key)
  await until(() => !/מחשב/.test(status()))
}
const button = (root, i) => [...root.querySelectorAll('.dlg-foot .btn')][i]
// במסמך יש ציור ותיבה, ולכן לפני ההדפסה נשאלת שאלה (printask.js)
const unseen = () => [...document.querySelectorAll('.dlg')].find(d => d.getAttribute('aria-label') === 'לפני ההדפסה')
const print = async key => {
  printed = null
  await open(key)
  const s = status()
  button(box(), 0).click()
  await until(() => printed || unseen())
  if (unseen()) button(unseen(), 0).click()
  await until(() => printed)
  return { status: s, ...printed }
}
const names = () => [...choice(box()).options].map(x => x.textContent)
const short = ({ text, status, ...rest }) => ({
  ...rest,
  counted: +(/ (\d+) דפים/.exec(status)?.[1] || 1) === rest.pages
})
// כל המילים של המסמך, גם של ההערות, נמצאות בדפים
const lost = (doc, text) => {
  const all = new Set()
  doc.descendants(n => {
    if (n.isText) for (const x of n.text.match(/[א-ת]{4,}/g) || []) all.add(x)
  })
  return [...all].filter(x => !text.includes(x))
}

// ---------- מסמך Word ----------
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
await F.openFile(new File([b64(window.FIXW['notes4.docx'])], 'notes4.docx'))
await w(1200)
const bytes = async () => {
  const { bytes } = await writeWordDocx(docState.view.state.doc, docState.meta, docState.tab.wordPkg),
    read = zipParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
    all = []
  for (const name of read.names()) all.push(name, [...(await read(name, true))].join())
  return all.join('|')
}
const meta0 = JSON.stringify(docState.meta),
  file0 = await bytes(),
  dirty0 = docState.tab.dirty
await open()
o.wordList = names()
o.wordNow = choice(box()).value
button(box(), 2).click()
const usual = await print()
o.word = { usual: [usual.pages > 1, usual.own] }
for (const key of ['__basic', 'mb', 'friedman', 'nehardea', 'parallel']) {
  const r = await print(key)
  o.word[key] = { ...short(r), lost: lost(docState.view.state.doc, r.text), lacks: /לא יודפס במלואו/.test(r.status) }
}
const again = await print()
o.wordSame = {
  usual: again.text === usual.text && again.pages === usual.pages,
  meta: JSON.stringify(docState.meta) === meta0,
  file: (await bytes()) === file0,
  dirty: docState.tab.dirty === dirty0
}

// ---------- חיבור ----------
const T = 'והנה בגמרא מבואר שהדין כך הוא, ואף שיש מקום לומר אחרת, מכל מקום העיקר כדברי הראשונים. '
const body = Array.from({ length: 24 }, (_, i) =>
  S.nodes.paragraph.create({ id: newId() }, [
    S.text('פסקה ' + (i + 1) + '. ' + T.repeat(4)),
    S.nodes.note.create({ id: newId(), sys: 's' + (1 + (i % 3)) }, S.text('הערה ' + (i + 1) + ' ' + T))
  ])
)
F.addTab(F.makeTab(S.nodes.doc.create(null, body), PL.applyNewDocLayout(M.newDocMeta('הדפסה'))))
await w(1200)
services.ui.setView('split')
await until(() => services.pv.state.laidDoc === docState.view.state.doc && !services.pv.state.running)
await w(500)
// ההדפסה הרגילה של המסמך הקודם משאירה את העיצוב שלה בדף עד ההדפסה הבאה
document.getElementById('print-root').replaceChildren()
const before = JSON.stringify(docState.meta),
  pane = () => {
    const p = services.pv.wrap.querySelector('.pv p'),
      c = getComputedStyle(p)
    return [c.fontSize, c.fontFamily, c.lineHeight].join()
  },
  pane0 = pane()
await open()
o.bookNow = choice(box()).value
button(box(), 2).click()
const basic = await print(),
  temp = await print('mb')
o.book = { basic: short(basic), mb: short(temp), paneKept: pane() === pane0 }
const pages = await print('__print')
o.book.writing = [pages.pages === services.pageWrite.pages.length, pages.own]
o.bookSame = JSON.stringify(docState.meta) === before
// תבנית אישית
const rec = ML.layoutToRecord({ ...docState.meta, layout: M.readyLayout('mb', docState.meta.systems) }, 'שלי לבדיקה')
LS.saveMyLayout(rec)
const mine = await print('u:' + rec.id)
o.mine = { ...short(mine), listed: true }
// התצוגה המקדימה: אותה בחירה, והחלפה בתוכה
await open('mb')
button(box(), 1).click()
const preview = () => document.querySelector('.pp-dlg')
const shown = () => preview()?.querySelectorAll('.pp-sheet').length
await until(shown)
o.preview = { key: choice(preview()).value, same: shown() === temp.pages }
const old = preview()
choose(choice(old), '__basic')
await until(() => preview() !== old && shown())
o.preview.back = [choice(preview()).value, shown() === basic.pages]
const last = preview()
choose(choice(last), 'nehardea')
await until(() => preview() !== last && shown())
printed = null
const n = shown()
preview().querySelector('.dlg-foot .pri').click()
await until(() => printed)
o.preview.printed = [printed.pages === n, printed.own]
// מה שמודפס לפי התבנית כאן הוא מה שמודפס אחרי שהחיבור עצמו עובר לתבנית
services.ui.setTemplate('mb')
await w(600)
await until(() => services.pv.state.result && !services.pv.state.running)
const real = await print()
o.asSwitched = [real.pages === temp.pages, real.text === temp.text, real.size === temp.size]
return o
