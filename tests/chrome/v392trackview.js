// מעקב אחר שינויים בתצוגה: כל הסימונים, ללא סימונים ומקור – בעורך, בעימוד ובהדפסה; מה שמוסתר לא תופס מקום.
// נוסח סופי בייצוא HTML, טקסט ו־Markdown, בספירה, בתוכן העניינים ובמספור הביאורים; החלונית.
const { app } = await import('ky/src/ctx.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { runCommand } = await import('ky/src/commands.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { exportHTML, exportText } = await import('ky/src/io/export.js')
const { changesIn } = await import('ky/src/editor/track/list.js')
const { events } = await import('ky/src/ctx/events.js')
const { services } = await import('ky/src/ctx/services.js')
const w = ms => new Promise(r => setTimeout(r, ms))
await app.file.newDoc('plain')
await w(500)
const v = app.view,
  out = {},
  n = S.nodes
const A = { author: 'ראובן', date: '2026-03-01T10:20:00Z' },
  B = { author: 'שמעון', date: '2026-03-02T08:00:00Z' }
const ins = (s, by = A) => S.text(s, [S.marks.ins.create(by)]),
  del = (s, by = A) => S.text(s, [S.marks.del.create(by)]),
  t = s => S.text(s)
const P = (tc, ...c) => n.paragraph.create({ tc }, c)
const note = (id, s, marks = []) => n.note.create({ id, sys: 's1' }, t(s), marks)
const long = 'מילים רבות שממלאות שורה אחר שורה בפסקה הזו. '.repeat(30)
v.dispatch(
  v.state.tr
    .replaceWith(0, v.state.doc.content.size, [
      n.toc.create(),
      n.heading.create({ level: 1 }, [t('כותרת '), del('ישנה'), ins('חדשה')]),
      n.heading.create({ level: 1, tc: { del: A } }, [del('כותרת שנמחקה')]),
      P(null, t('לפני '), del(long, B), t('אחרי')),
      P(null, t('אחד'), note('nA', 'ביאור שנמחק', [S.marks.del.create(A)]), t(' שניים'), note('nB', 'ביאור שנשאר')),
      P({ del: A }, t('מתחברת ')),
      P(null, t('לזו')),
      P({ del: A }, del('פסקה שנמחקה כולה')),
      P({ ins: B }, ins('פסקה שנוספה כולה', B)),
      P(null, t('סוף'))
    ])
    .setMeta('trackSettled', true)
)
await w(900)

const color = e => getComputedStyle(e).color
const measure = document.createElement('div')
measure.style.cssText = 'position:absolute;right:-9999px;top:0;width:900px'
document.body.append(measure)
const pages = async () => {
  const host = document.createElement('div')
  const r = await layoutDocument(v.state.doc, app.meta, measure, host)
  document.body.append(host)
  const texts = [...host.querySelectorAll('.page')].map(p => p.textContent).join('\n')
  const lines = host.querySelectorAll('.ln').length,
    marked = host.querySelectorAll('.ln .tc-ins, .ln .tc-del').length,
    bars = [...host.querySelectorAll('.ln')].filter(e => getComputedStyle(e, '::before').content === '""').length,
    toc = host.querySelector('.toc').textContent.replace(/\s+/g, ' ')
  host.remove()
  return {
    pages: r.pages.length,
    lines,
    marked,
    bars,
    has: ['ישנה', 'חדשה', 'מילים רבות', 'מתחברת לזו', 'פסקה שנמחקה', 'פסקה שנוספה', 'ביאור שנמחק'].filter(s =>
      texts.includes(s)
    ),
    toc
  }
}
const editor = () => {
  const ps = [...v.dom.querySelectorAll(':scope > p, :scope > h1')]
  const seen = e => e.getBoundingClientRect().height > 0
  return {
    shownDel: [...v.dom.querySelectorAll('.tc-del')].filter(seen).length,
    shownIns: [...v.dom.querySelectorAll('.tc-ins')].filter(seen).length,
    heights: ps.map(p => Math.round(p.getBoundingClientRect().height / 10)),
    bars: ps.filter(p => getComputedStyle(p, '::before').content !== 'none').length,
    marks: [...v.dom.querySelectorAll('.nref')].filter(seen).map(e => e.textContent.trim()[0])
  }
}
const mark = v.dom.querySelectorAll('.tc-ins')
out.look = {
  line: [
    getComputedStyle(mark[0]).textDecorationLine,
    getComputedStyle(v.dom.querySelector('.tc-del')).textDecorationLine
  ],
  twoColors: color(mark[0]) !== color(mark[mark.length - 1])
}
for (const mode of ['all', 'final', 'original']) {
  runCommand('track_view_' + mode)
  await w(700)
  out[mode] = { editor: editor(), pages: await pages() }
}
out.saved = app.prefs.trackView
// בתצוגת המקור הקלדה מחזירה את הסימונים
app.meta.settings.track = true
v.dispatch(v.state.tr.insertText('א', v.state.doc.content.size - 1))
await w(100)
out.typing = app.prefs.trackView
delete app.meta.settings.track

// ----- ייצוא וספירה -----
const html = exportHTML(v.state.doc, app.meta)
out.html = [/tc-|<del|<ins|נמחק/.test(html), html.includes('פסקה שנוספה כולה'), html.includes('מתחברת לזו')]
out.text = exportText(v.state.doc, app.meta, false).split('\n').filter(Boolean)
out.md = /נמחק|ישנה/.test(exportText(v.state.doc, app.meta, true))
await w(400)
out.words = document.querySelector('.st-words').textContent
runCommand('word_count')
await w(200)
out.count = [...document.querySelectorAll('.dlg td')].slice(0, 4).map(x => x.textContent)
document.querySelector('.dlg .dlg-foot button, .dlg button.btn')?.click()

// ----- הדפסה תמיד של הנוסח הסופי -----
runCommand('track_print_final')
const into = document.createElement('div')
document.body.append(into)
await services.pv.print({ into })
const printed = into.textContent
out.print = [
  app.prefs.trackPrint,
  /נמחק|מילים רבות/.test(printed),
  printed.includes('מתחברת לזו'),
  document.body.className.includes('tc-final')
]
runCommand('track_print_final')
into.replaceChildren()
await services.pv.print({ into })
out.printMarks = into.querySelectorAll('.tc-del').length > 0
into.remove()

// ----- החלונית -----
runCommand('changes_pane')
await w(300)
const rows = () => [...document.querySelectorAll('.chg-row')]
out.pane = {
  count: rows().length === changesIn(v.state.doc).length,
  first: rows()
    .slice(0, 3)
    .map(r => [r.querySelector('strong').textContent, r.querySelector('.chg-text').textContent]),
  badge: document.querySelector('.side-ic[data-pane=changes] .side-count')?.textContent === String(rows().length)
}
const total = rows().length
rows()[0].querySelector('.chg-text').click()
await w(100)
out.pane.selected = v.state.doc.textBetween(v.state.selection.from, v.state.selection.to)
rows()[0].querySelectorAll('.chg-actions button')[0].click()
rows()[0].querySelectorAll('.chg-actions button')[1].click()
await w(100)
out.pane.after = [total - rows().length, v.state.doc.child(1).textContent]
runCommand('undo')
runCommand('undo')
await w(700)
out.pane.undo = rows().length === total
return out
