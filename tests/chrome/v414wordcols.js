// מסמך Word בטורים נראה כמו ב־Word: טור מתמלא עד סוף העמוד ורק אז הטקסט ממשיך בטור הבא, איזון רק לפני מעבר מקטע רציף,
// "מעבר טור", מקטע בעמוד חדש, והערות השוליים בתחתית הטור של הציון. אחרי הקלדה החלוקה זהה לחישוב מלא, ההדפסה כמו המסך,
// והקובץ נשמר כמו שהיה. וגם: הפס הצהוב במסמך Word ובחיבור ‎.ktav – הסרה, "אל תציג שוב" והמרה
const { app } = await import('ky/src/ctx.js')
const F = await import('ky/src/io/fileops.js')
const { events } = await import('ky/src/ctx/events.js')
const { services } = await import('ky/src/ctx/services.js')
const { writeWordDocx } = await import('ky/src/word/wordmode.js')
const { zipParts } = await import('ky/src/io/docx/parts.js')
const { serializeTab } = await import('ky/src/io/storage.js')
const { sheetContext, buildSheets } = await import('ky/src/ui/pages/printsheet.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const src = Uint8Array.from(atob(window.FIXW['columns.docx']), c => c.charCodeAt(0))
await F.openFile(new File([src], 'columns.docx'))
await document.fonts.ready
await wait(1500)
const pw = services.pageWrite
const out = { errors: [] }
// המילה הראשונה של הפסקה, והמקום של כל שורה: עמוד.טור
const place = (root, pages) => {
  const all = {}
  for (const p of root.querySelectorAll('p[data-bid]')) {
    if (p.closest('.pw-w')) continue
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.parentElement.closest('.pw-w, .nref') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
    })
    const r = document.createRange()
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      r.selectNodeContents(n)
      for (const b of r.getClientRects()) {
        if (b.width < 2) continue
        const page = pages.findIndex(g => b.top < g.bottom && b.bottom > g.top),
          g = pages[page]
        if (!g) continue
        const col = (b.left + b.right) / 2 > (g.left + g.right) / 2 ? 1 : 2,
          c = (all[page + 1 + '.' + col] ||= { top: Infinity, bottom: 0, words: [] })
        c.top = Math.min(c.top, b.top - g.top)
        c.bottom = Math.max(c.bottom, b.bottom - g.top)
      }
      const word = /(ראשון|שני|שלישי|רביעי|ביניים|אחרימעבר|סוף\S+?)\d*(?= )/.exec(n.textContent)
      if (word) {
        r.setStart(n, word.index)
        r.setEnd(n, word.index + 2)
        const b = r.getBoundingClientRect(),
          page = pages.findIndex(g => b.top < g.bottom && b.bottom > g.top),
          g = pages[page]
        all[page + 1 + '.' + (b.left > (g.left + g.right) / 2 ? 1 : 2)].words.push(word[0])
      }
    }
  }
  return all
}
const box = (top, bottom, r) => ({ top, bottom, left: r.left, right: r.right })
const screen = () => {
  const r = app.view.dom.getBoundingClientRect()
  return pw.pages.map((p, k) => box(pw.pageTop(k), pw.pageEls.get(p.uid).foot.getBoundingClientRect().bottom, r))
}
const cuts = () =>
  JSON.stringify(
    pw.pages.map(p => [
      p.brk?.pos,
      (p.colBreaks || []).map(b => b.pos),
      p.notes.map(n => [n.id, n.band, n.col, n.from, n.count])
    ])
  )
const over = () => {
  const H = (app.meta.layout.page.h * 96) / 25.4
  return pw.pages.filter((p, k) => Math.abs((screen()[k].bottom - screen()[k].top) / pw.ratio() - H) > 1).length
}
const at = place(app.view.dom, screen())
out.words = Object.fromEntries(Object.entries(at).map(([k, c]) => [k, c.words]))
const full = (pw.geom().top + pw.geom().contentH) * pw.ratio()
out.fill = {
  // העמוד הראשון ממשיך לשני, ולכן שני הטורים שלו מלאים עד ההערות; באחרון – כל טור כמה שיש בו
  first: full - at['1.1'].bottom < 130 && full - at['1.2'].bottom < 130,
  overflow: over()
}
out.notes = [...document.querySelectorAll('.pw-ncols')].map(e =>
  [...e.children].map(c => [...c.querySelectorAll('.pw-lab')].map(l => l.textContent))
)

// הקלדה בכמה מקומות: החלוקה אחרי חישוב חלקי זהה לחישוב של כל המסמך
const type = async (word, text) => {
  let pos = 0
  app.view.state.doc.descendants((n, p) => {
    if (n.isText && n.text.includes(word)) pos = p + n.text.indexOf(word) + word.length
  })
  app.view.dispatch(app.view.state.tr.insertText(text, pos))
  const done = events.once('pagewrite', 5000)
  pw.paginate()
  await done
  await wait(120)
  const part = cuts(),
    kept = pw.lastInfo.reused
  pw.paginate(true)
  await wait(120)
  return { same: part === cuts(), kept: kept > 0, overflow: over() }
}
out.typed = []
for (const [w, t] of [
  ['שלישי1', ' מלה ועוד מלה'],
  ['ראשון9', ' ארבע מלים נוספות כאן'.repeat(4)],
  ['ראשון2', ' אבג'.repeat(40)],
  ['שני3', ' דהו'.repeat(30)]
])
  out.typed.push(await type(w, t))

// ההדפסה: אותן פסקאות באותם טורים
const now = place(app.view.dom, screen())
const host = document.createElement('div')
host.style.cssText = 'position:absolute;top:0;left:0;visibility:hidden'
document.body.append(host)
const shells = buildSheets(sheetContext(pw), [...pw.pages.keys()], host)
const sheets = place(
  host,
  shells.map(s => {
    const r = s.getBoundingClientRect(),
      f = s.querySelector('.ProseMirror, .pw-print-cols').getBoundingClientRect()
    return box(r.top, r.bottom, f)
  })
)
const wordsOf = o => JSON.stringify(Object.entries(o).map(([k, c]) => [k, c.words]))
out.print = { same: wordsOf(now) === wordsOf(sheets), pages: shells.length === pw.pages.length }
if (!out.print.same) out.print.diff = [wordsOf(now), wordsOf(sheets)]
host.remove()

// הקובץ: רק הפסקאות שהוקלד בהן משתנות, והמקטעים נשארים
const xml = async bytes =>
  new TextDecoder().decode(
    await zipParts(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))('word/document.xml', true)
  )
const saved = await writeWordDocx(app.view.state.doc, app.meta, app.tab.wordPkg),
  sects = x => x.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g).join('')
out.file = { rewritten: saved.report.rewritten, sections: sects(await xml(saved.bytes)) === sects(await xml(src)) }

// הערות ארוכות ומקטעים רצופים: אף עמוד לא גולש, הערה לא עולה על טקסט ולא נחתכת, ועריכה באמצע לא משנה את החלוקה המלאה
const hard = Uint8Array.from(atob(window.FIXW['columns-notes.docx']), c => c.charCodeAt(0))
await F.openFile(new File([hard], 'columns-notes.docx'))
await wait(1200)
const covered = () => {
  const boxes = [...document.querySelectorAll('.pw-ncol > :first-child')].map(e => e.getBoundingClientRect())
  let hits = 0
  for (const p of app.view.dom.querySelectorAll('p[data-bid]')) {
    if (p.closest('.pw-w')) continue
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, {
        acceptNode: n => (n.parentElement.closest('.pw-w') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
      }),
      r = document.createRange()
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      r.selectNodeContents(n)
      for (const b of r.getClientRects()) {
        const mid = (b.left + b.right) / 2
        // רווח בסוף שורה יוצא מהטור
        if (
          b.width > 6 &&
          boxes.some(z => mid > z.left && mid < z.right && b.bottom - 5 > z.top && b.top + 5 < z.bottom)
        )
          hits++
      }
    }
  }
  return hits
}
const cutNotes = () => {
  const next = new Map()
  let bad = 0
  for (const n of pw.pages.flatMap(p => p.notes)) {
    if ((n.from || 0) !== (next.get(n.id) || 0)) bad++
    next.set(n.id, n.count == null ? 'end' : (n.from || 0) + n.count)
  }
  return bad + [...next.values()].filter(v => v !== 'end').length
}
const look = () => ({ pages: pw.pages.length, overflow: over(), covered: covered(), cut: cutNotes() })
out.hard = { open: look(), blank: pw.pages.filter(p => p.brk?.blank).length, edits: [] }
const paras = () => {
  const list = []
  app.view.state.doc.forEach((n, p) => n.content.size > 20 && list.push([p, n.content.size]))
  return list
}
for (const [k, add] of [
  [2, 60],
  [5, 0],
  [9, 40],
  [1, 0],
  [14, 25]
]) {
  const [p, size] = paras()[k],
    tr = app.view.state.tr
  app.view.dispatch(add ? tr.insertText(' אבגד הוז'.repeat(add), p + 2) : tr.delete(p + 1, p + Math.min(size, 200)))
  pw.paginate()
  await wait(250)
  const part = cuts(),
    seen = look()
  pw.paginate(true)
  await wait(250)
  out.hard.edits.push({ same: part === cuts(), ...seen })
}

// הפסים
const bar = () => {
  const e = document.querySelector('.word-bar')
  return e.offsetHeight
    ? [
        e.querySelector('.wb-msg').textContent.slice(0, 40),
        ...[...e.querySelectorAll('button')].filter(b => b.offsetWidth).map(b => b.textContent || b.title)
      ]
    : null
}
const press = c => document.querySelector('.word-bar ' + c).click()
out.bars = { word: bar() }
press('.wb-close')
out.bars.closed = bar()
app.prefs.wordBar = true
await F.openFile(new File([src], 'again.docx'))
await wait(600)
out.bars.nextFile = !!bar()
press('.wb-never')
out.bars.never = [bar(), app.prefs.wordBar]
let tab = app.tabs.find(t => !t.meta.word)
if (!tab) {
  await F.newDoc()
  tab = app.tab
}
const text = JSON.stringify(serializeTab(tab, tab === app.tab ? app.view.state : undefined))
await F.openFile(new File([text], 'sample.ktav'))
await wait(600)
out.bars.ktav = bar()
press('.wb-never')
out.bars.ktavNever = [bar(), app.prefs.ktavBar]
app.prefs.wordBar = app.prefs.ktavBar = true
out.errors = app.errors.map(e => String(e.message || e))
return out
