// רווחים מיותרים וטורים ישרים: חיבור בשני טורים שהפסקאות שלו בגדלים שונים ויש בו הערות ארוכות. בפריסת הדפסה, בעימוד
// בסיסי, בספר קלאסי ובמשנה ברורה: עד שתי שורות ריקות מעל ההערות ובין פסקאות, וסוף הטורים באותו גובה. ובהקלדה בפסקה
// שנחתכת בין עמודים – השורה האחרונה בעמוד נשארת מלאה
const { app } = await import('ky/src/ctx.js')
const { services } = await import('ky/src/ctx/services.js')
const { newDocMeta } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { addTab, makeTab } = await import('ky/src/io/fileops.js')
const { applyNewDocLayout } = await import('ky/src/ui/pages/printlayout.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const WORDS = 'אחד שנים שלשה ארבעה חמשה ששה שבעה שמונה תשעה עשרה מאה אלף'.split(' ')
let seed = 29
const rnd = (a, b) => a + ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % (b - a + 1))
const text = n => Array.from({ length: n }, () => WORDS[rnd(0, WORDS.length - 1)]).join(' ')
const LINE = 24 // פיקסלים: שורה של הגוף

const paragraph = (i, size, pieces = 4) => {
  const marks = size ? [S.marks.size.create({ pt: size })] : [],
    kids = []
  for (let k = 0; k < pieces; k++) {
    kids.push(S.text(text(rnd(15, 50)) + ' ', marks))
    const body = S.nodes.note.contentMatch.defaultType.create(null, S.text(text(rnd(5, 60))))
    if (k < pieces - 1) kids.push(S.nodes.note.create({ id: `n${i}-${k}`, sys: 's1' }, body))
  }
  return S.nodes.paragraph.create({ id: 'p' + i }, kids)
}
const mixed = S.nodes.doc.create(
  null,
  [null, 11, 10.5, null, 15, null, 11, 11, null, 10.5, null, 15, null, null].map((size, i) => paragraph(i, size))
)
// פסקה קצרה ואחריה ארוכות בגודל אחר: בטור הראשון יש רק מקום אחד לרווח
const long = S.nodes.doc.create(
  null,
  [
    [null, 3],
    [11, 14],
    [10.5, 14],
    [null, 14]
  ].map(([size, pieces], i) => paragraph(i, size, pieces))
)
const open = async (doc = mixed) => {
  const meta = applyNewDocLayout(newDocMeta('ספר'))
  meta.layout.body.columns = 2
  addTab(makeTab(doc, meta))
  await wait(300)
}
const texts = root => {
  const out = [],
    range = document.createRange(),
    walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement.closest('.pw-w')) continue
    range.selectNodeContents(node)
    out.push(...[...range.getClientRects()].filter(r => r.width > 2))
  }
  return out
}
const bottoms = (rects, middle) =>
  [1, -1].map(side => Math.max(...rects.filter(r => (r.left + r.right) / 2 > middle === side > 0).map(r => r.bottom)))
const o = {}

// ---------- מנוע הספר ----------
for (const [name, tpl, doc] of [
  ['basic', '__basic', mixed],
  ['classic', 'classic', mixed],
  ['mb', 'mb', mixed],
  ['classicLong', 'classic', long],
  ['mbLong', 'mb', long]
]) {
  await open(doc)
  app.ui.setTemplate(tpl)
  await wait(1500)
  const pages = [...document.querySelectorAll('article.page')],
    zoom = pages[0].getBoundingClientRect().height / pages[0].offsetHeight
  const all = pages.map(page => {
    const body = page.querySelector('.flow-bodybox'),
      notes = page.querySelector('.flow-notesbox'),
      runs = [...page.querySelectorAll('.ln-cols')].map(run => {
        const box = run.getBoundingClientRect(),
          [a, b] = bottoms(texts(run), (box.left + box.right) / 2)
        return Math.abs(a - b) / zoom
      }),
      low = Math.max(...texts(body).map(r => r.bottom))
    return {
      above: notes ? (notes.getBoundingClientRect().top - low) / zoom / LINE : 0,
      columns: Math.max(...runs),
      before: Math.max(...[...body.querySelectorAll('.blk')].map(e => parseFloat(e.style.marginTop) || 0)) / LINE
    }
  })
  const inner = all.slice(0, -1) // בעמוד האחרון החיבור נגמר
  o[name] = {
    pages: pages.length > 2,
    above: inner.every(p => p.above <= 2),
    before: all.every(p => p.before <= 1.5),
    columns: all.every(p => p.columns < 4)
  }
}

// ---------- פריסת הדפסה ----------
await open()
app.ui.setTemplate('__print')
await wait(2500)
const pw = services.pageWrite,
  pm = app.view.dom
const columns = () => {
  const box = pm.getBoundingClientRect(),
    rects = texts(pm)
  let top = box.top
  return [...pm.querySelectorAll('.pw-w')].map(e => {
    const cut = e.getBoundingClientRect(),
      here = rects.filter(r => (r.top + r.bottom) / 2 > top && (r.top + r.bottom) / 2 < cut.top + 4),
      [a, b] = bottoms(here, (box.left + box.right) / 2)
    top = cut.bottom - 4
    return Math.abs(a - b)
  })
}
o.print = {
  pages: pw.pages.length > 2,
  above: pw.pages.slice(0, -1).every(p => p.fill / LINE <= 2),
  // בפריסת הדפסה ההפרש יכול להישאר כשאין בטור פסקה שמתחילה בו; לא יותר משורה
  columns: columns().every(d => d <= LINE + 2),
  straight: columns().filter(d => d < 4).length >= pw.pages.length - 1
}

// ---------- הקלדה בפסקה שנחתכת ----------
// כמה תווים בשורה האחרונה שלפני כל גבול, ביחס לשאר השורות של הפסקה
const lastLines = () =>
  [...pm.querySelectorAll('.pw-cspc')].map(cut => {
    const lines = [],
      range = document.createRange(),
      walker = document.createTreeWalker(cut.closest('[data-bid]'), NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement.closest('.pw-w')) continue
      if (cut.compareDocumentPosition(node) & 4) break
      for (let i = 0; i < node.length; i++) {
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const r = range.getClientRects()[0],
          last = lines.at(-1)
        if (!r?.width) continue
        if (last && Math.abs(last.y - r.bottom) < 8) last.n++
        else lines.push({ y: r.bottom, n: 1 })
      }
    }
    const rest = lines.slice(0, -1)
    return rest.length ? lines.at(-1).n / (rest.reduce((a, l) => a + l.n, 0) / rest.length) : 1
  })
const cutAt = pw.pages.find(p => p.brk?.kind === 'inline').brk.pos,
  from = app.view.state.doc.resolve(cutAt).start()
app.view.dispatch(app.view.state.tr.insertText('אחד שנים שלשה ', from))
o.typing = { broken: Math.min(...lastLines()) < 0.7 }
await wait(330)
o.typing.full = lastLines().every(x => x > 0.7)
return o
