// השוואת מסמכים ושילוב תיקונים דרך החלונות: מסמך חדש עם שינויים במעקב, קבלה ודחייה, ביטול, שמירה, Word הלוך וחזור, קובץ
// Word בתור מקור, שני מתקנים, סינון לפי מתקן, הפניות והערות מגיה, והאפשרויות. הבדלי עיצוב – בסיכום בלבד
const { docState } = await import('ky/src/ctx/doc.js')
const { runCommand } = await import('ky/src/commands.js')
const { schema: X } = await import('ky/src/doc/schema.js')
const M = await import('ky/src/doc/model.js')
const F = await import('ky/src/io/fileops.js')
const ST = await import('ky/src/io/storage.js')
const PL = await import('ky/src/ui/pages/printlayout.js')
const { exportDOCX } = await import('ky/src/io/export.js')
const { readDocx } = await import('ky/src/io/docx.js')
const { changesIn } = await import('ky/src/editor/track/list.js')
const { resolvedDoc, hasChanges } = await import('ky/src/editor/track/resolve.js')
const { mergeCopies } = await import('ky/src/editor/compare/index.js')
const { newId } = await import('ky/src/util.js')
const w = ms => new Promise(r => setTimeout(r, ms))
const until = async test => {
  for (let i = 0; i < 100 && !test(); i++) await w(50)
  return test()
}
const o = {}
const t = (s, ...marks) => X.text(s, marks)
const parts = list => list.map(x => (typeof x === 'string' ? t(x) : x))
const P = (...c) => X.nodes.paragraph.create({ id: newId() }, parts(c))
const H = (s, level) => X.nodes.heading.create({ id: newId(), level }, t(s))
const N = s => X.nodes.note.create({ id: newId('n'), sys: 's4' }, t(s))
const L = (...c) =>
  X.nodes.ordered_list.create(
    { id: newId() },
    c.map(s => X.nodes.list_item.create(null, P(s)))
  )
const T = (...rows) =>
  X.nodes.table.create(
    null,
    rows.map(r =>
      X.nodes.table_row.create(
        null,
        r.map(c => X.nodes.table_cell.create(null, P(c)))
      )
    )
  )
const line = kind => X.nodes.divider.create({ id: newId(), kind })
const doc = (...c) => X.nodes.doc.create(null, c)
const metaOf = title => PL.applyNewDocLayout(M.newDocMeta(title))
const open = (d, title, change) => {
  const meta = metaOf(title)
  change?.(meta)
  return F.addTab(F.makeTab(d, meta))
}
const bold = X.marks.bold.create()

const original = doc(
  H('הלכות ברכות', 1),
  P('כל הנהנה מן העולם הזה בלא ברכה', N('ברכות לה ע״א'), ' הרי הוא כאילו מעל בהקדש.'),
  P('פסקה שתימחק לגמרי מן המסמך.'),
  P('חייב אדם לברך על הטובה. וכן על הרעה מברך בשמחה ובטוב לבב.'),
  L('ברכת הנהנין', 'ברכת המצוות', 'ברכת ההודאה'),
  line('line'),
  T(['ברכה', 'זמן'], ['שהחיינו', 'במועד'], ['הגומל', 'בציבור']),
  H('סוף דבר', 2),
  P('סוף הדברים.')
)
const revised = doc(
  H('הלכות ברכות', 1),
  P('כל הנהנה מן העולם הזה בלי ברכה', N('ברכות לה ע״ב'), ' הרי הוא ', t('כאילו', bold), ' מעל בהקדש.'),
  P('חייב אדם לברך על הטובה.'),
  P('וכן על הרעה מברך בשמחה ובטוב לבב.'),
  P('פסקה חדשה שנוספה כאן.'),
  L('ברכת הנהנין', 'ברכת הריח', 'ברכת המצוות', 'ברכת ההודאה'),
  line('ornament'),
  T(['ברכה', 'זמן'], ['שהחיינו', 'במועד'], ['החמה', 'פעם בכ״ח שנים'], ['הגומל', 'בציבור']),
  H('סוף דבר', 3),
  P('סוף הדברים.')
)
// מבנה וטקסט, בלי מזהים
const shape = node => {
  if (node.isText) return node.text
  const inner = node.children.map(shape).join('')
  if (node.isInline) return '[' + inner + ']'
  const name = node.type.name + (node.attrs.level || (node.type.name === 'divider' ? ':' + node.attrs.kind : ''))
  return '<' + name + (inner ? ' ' + inner : '') + '>'
}
const now = () => docState.view.state.doc
const brief = d => changesIn(d).map(c => (c.kind === 'ins' ? '+' : '-') + (c.author || '?') + ' ' + c.text)
const $ = s => document.querySelector(s)
const button = text => [...document.querySelectorAll('.dlg .btn')].find(b => b.textContent === text)
const choose = (n, title) => {
  const select = document.querySelectorAll('.cmp-doc')[n]
  select.value = [...select.options].find(x => x.text === title).value
  select.dispatchEvent(new Event('change'))
}
const write = (input, value) => {
  input.value = value
  input.dispatchEvent(new Event('change'))
}
const summary = () =>
  [...document.querySelectorAll('.cmp-summary tr, .cmp-summary summary, .cmp-summary p')].map(x => x.textContent)
const start = async (id, body) => {
  runCommand(id)
  await until(() => $('.cmp-dlg'))
  await body()
  $('.cmp-dlg .pri').click()
}

open(original, 'מקור')
open(revised, 'מתוקן')
await w(300)
runCommand('ribbon_show')
{
  const before = docState.tabs.length
  await start('compare_docs', async () => {
    o.fields = [...document.querySelectorAll('.cmp-dlg label.l')].map(l => l.textContent)
    o.start = [...document.querySelectorAll('.cmp-doc')].map(s => s.selectedOptions[0].text)
    // החלפה בין המסמכים, ובחזרה
    button('החלפה בין המסמכים').click()
    o.swapped = [...document.querySelectorAll('.cmp-doc')].map(s => s.selectedOptions[0].text)
    button('החלפה בין המסמכים').click()
    write($('.cmp-dlg input[type=text]'), 'כהן')
  })
  await until(() => $('.cmp-summary'))
  o.summary = summary()
  button('סגירה').click()
  await w(300)
  const { doc: d } = docState.view.state
  o.tab = [docState.tabs.length - before, docState.meta.title, docState.tab.dirty, !!docState.meta.settings.track]
  o.changes = brief(d)
  o.sides = [
    shape(resolvedDoc(d, false)) === shape(original),
    shape(resolvedDoc(d, true)) === shape(revised),
    d.check() === undefined
  ]
  o.pane = [!!$('.chg-row'), document.querySelectorAll('.chg-row').length]
  const del = $('.ProseMirror del.tc-del'),
    ins = $('.ProseMirror ins.tc-ins')
  o.look = [getComputedStyle(del).textDecorationLine, getComputedStyle(ins).textDecorationLine]

  // שמירה ופתיחה
  const file = ST.parseFile(JSON.stringify(ST.serializeTab(docState.tab, docState.view.state)))
  o.saved = [JSON.stringify(file.doc.toJSON()) === JSON.stringify(d.toJSON()), file.warnings.length]
  // Word: השינויים נשארים שינויים
  const word = async x =>
    (await readDocx(await exportDOCX(x, docState.meta, { modes: { s4: 'footnote' } }).blob.arrayBuffer())).doc
  const back = await word(d)
  const plain = x => x.textBetween(0, x.content.size, '|', '*')
  const [was, is] = [await word(original), await word(resolvedDoc(d))]
  o.docx = [
    hasChanges(back),
    plain(resolvedDoc(back, false)) === plain(was),
    plain(resolvedDoc(back)) === plain(is),
    brief(back)
  ]

  // קבלה ודחייה מהסרגל, וביטול
  runCommand('change_accept_all')
  o.accepted = [shape(now()) === shape(revised), hasChanges(now())]
  runCommand('undo')
  o.undone = brief(now()).length === o.changes.length
  runCommand('change_reject_all')
  o.rejected = shape(now()) === shape(original)
  runCommand('undo')
  // שינוי אחד: הפסקה שנמחקה נדחית
  const { settleChange } = await import('ky/src/editor/track/review.js')
  settleChange(
    changesIn(now()).find(c => c.text.startsWith('פסקה שתימחק')),
    false
  )
  runCommand('change_accept_all')
  o.oneRejected = now().children.map(n => n.textContent.slice(0, 12))
}

// שילוב: שני עותקים שנערכו במעקב, והמקור נלקח מהם
const copyOf = (author, edit) => {
  open(original, 'עותק של ' + author, meta => (meta.settings.track = true))
  docState.meta.settings.track = true
  return import('ky/src/ctx/prefs.js').then(({ userPrefs }) => {
    userPrefs.prefs.authorName = author
    edit()
    delete docState.meta.settings.track
    userPrefs.prefs.authorName = ''
  })
}
const find = text => {
  let at = -1
  now().descendants((n, pos) => {
    if (at < 0 && n.isText && n.text.includes(text)) at = pos + n.text.indexOf(text)
  })
  return at
}
const change = (text, by) => {
  const at = find(text),
    { tr } = docState.view.state
  docState.view.dispatch(by ? tr.insertText(by, at, at + text.length) : tr.delete(at, at + text.length))
}
await copyOf('לוי', () => {
  change('בהקדש', 'בקדשים')
  change('פסקה שתימחק לגמרי מן המסמך.')
})
await copyOf('כהן', () => {
  change('מן העולם', 'מהעולם')
  change('בהקדש', 'בקדשים')
  change('שהחיינו', 'שהחיינו וקיימנו')
})
{
  await start('combine_docs', async () => {
    choose(0, 'לפי השינויים שנרשמו בעותקים')
    choose(1, 'עותק של לוי')
    choose(2, 'עותק של כהן')
    button('הוספת עותק').click()
    o.copies = document.querySelectorAll('.cmp-doc').length
  })
  await until(() => $('.cmp-summary'))
  o.combineSummary = summary()
  button('סגירה').click()
  await w(300)
  o.combined = [docState.meta.title, brief(now())]
  o.combineBack = shape(resolvedDoc(now(), false)) === shape(original)

  // סינון לפי מתקן בחלונית, וקבלת כל השינויים שלו
  const filter = [...document.querySelectorAll('.chg-author select')].at(-1)
  o.authors = [...filter.options].map(x => x.text)
  filter.value = [...filter.options].find(x => x.text === 'כהן').value
  filter.dispatchEvent(new Event('change'))
  o.filtered = [...document.querySelectorAll('.chg-row strong')].map(x => x.textContent)
  ;[...document.querySelectorAll('.btn')].find(b => b.textContent === 'הכול ▾').click()
  o.menu = [...document.querySelectorAll('.menu button, .menu .mi')].map(x => x.textContent.trim()).slice(0, 2)
  ;[...document.querySelectorAll('.menu *')].find(x => x.textContent.trim() === 'קבלת כל השינויים של כהן').click()
  await w(300)
  o.left = brief(now())
  runCommand('undo')
}

// מקור מקובץ Word, בלי מזהים משותפים
{
  const blob = exportDOCX(original, metaOf('מקור'), { modes: { s4: 'footnote' } }).blob
  docState.tabs.find(tab => tab.meta.title === 'מתוקן') &&
    F.switchTab(docState.tabs.find(tab => tab.meta.title === 'מתוקן'))
  await start('compare_docs', async () => {
    const make = document.createElement.bind(document)
    document.createElement = (tag, ...rest) => {
      const e = make(tag, ...rest)
      if (tag === 'input')
        e.click = () => {
          const data = new DataTransfer()
          data.items.add(new File([blob], 'מקור.docx'))
          e.files = data.files
          e.dispatchEvent(new Event('change'))
        }
      return e
    }
    button('קובץ…').click()
    document.createElement = make
    await until(() => document.querySelector('.cmp-doc').selectedOptions[0].text === 'מקור.docx')
  })
  await until(() => $('.cmp-summary'))
  button('סגירה').click()
  await w(300)
  o.fromDocx = brief(now())
}

// מסמך Word פתוח במצב תאימות, עם עריכה שעוד לא נשמרה, מול חיבור
{
  const { openWord } = await import('ky/src/io/fileops/open.js')
  const { blob } = exportDOCX(original, metaOf('מקור'), { modes: { s4: 'footnote' } })
  await openWord(new File([blob], 'בוורד.docx'))
  await w(300)
  change('בלא', 'בלי')
  await start('compare_docs', async () => choose(0, 'מקור'))
  await until(() => $('.cmp-summary'))
  button('סגירה').click()
  await w(300)
  o.fromWord = [brief(now()), !!docState.meta.word, docState.meta.title]
}

// אפשרויות, הפניות, הערות מגיה ועיצוב
{
  const by = (d, meta = metaOf('ב')) => [{ source: { doc: d, meta }, author: 'כהן' }]
  const compare = (a, b, how) => mergeCopies({ doc: a, meta: metaOf('א') }, by(b), how).then(r => brief(r.doc))
  const [a, b] = [doc(P('שָׁלוֹם  לכולם ABC')), doc(P('שלום לכולם abc'))]
  o.options = [
    await compare(a, b),
    await compare(a, b, { options: { ignoreNikud: true, ignoreSpace: true, ignoreCase: true } }),
    await compare(doc(P('שלומות')), doc(P('שלומית')), { options: { letters: true } }),
    await compare(doc(P('שלומות')), doc(P('שלומית')))
  ]
  // הפניה לבלוק מתאים ממשיכה להצביע עליו, והערת מגיה של המתוקן עוברת איתו
  const goal = H('יעד', 1),
    goal2 = H('יעד', 1)
  const xref = to => X.nodes.xref.create({ to, show: 'text', cache: 'יעד' })
  const note = X.marks.comment.create({ id: 'c1' })
  const meta = metaOf('ב')
  meta.settings.comments = [{ id: 'c1', author: 'כהן', text: 'לבדוק', replies: [] }]
  const pair = [
    doc(goal, P('ראו ', xref(goal.attrs.id), ' שם')),
    doc(goal2, P('ראו ', xref(goal2.attrs.id), ' ', t('שם', note), ' וגם'))
  ]
  for (const look of [0, -1]) {
    const r = await mergeCopies({ doc: pair[0], meta: metaOf('א') }, by(pair[1], meta), { look })
    const refs = []
    r.doc.descendants(n => void (n.type.name === 'xref' && refs.push(n.attrs.to === r.doc.firstChild.attrs.id)))
    let commented = ''
    r.doc.descendants(n => void (n.marks.some(m => m.type.name === 'comment') && (commented += n.text)))
    ;(o.links ||= []).push([brief(r.doc), refs, commented, r.meta.settings.comments.length])
  }
  const styled = doc(P('פסקה אחת'), X.nodes.paragraph.create({ align: 'center' }, t('פסקה שנייה', bold)))
  const r = await mergeCopies({ doc: doc(P('פסקה אחת'), P('פסקה שנייה')), meta: metaOf('א') }, by(styled))
  o.restyled = [hasChanges(r.doc), r.restyled.map(x => [x.kind, x.text, x.attrs])]
}
// מה שמחובר למקומות במסמך: סימניות של שני הצדדים, הערות מגיה שהוסרו או שנקראו מ־Word במזהים אחרים, ושדה של מספר עמוד
{
  const source = (d, settings = {}) => {
    const meta = metaOf('א')
    Object.assign(meta.settings, settings)
    return { doc: d, meta }
  }
  const { commentRanges } = await import('ky/src/doc/comments.js')
  const both = (a, b) => Promise.all([0, -1].map(look => mergeCopies(a, [{ source: b, author: 'כהן' }], { look })))
  const pages = ['פסקה ראשונה כאן', 'פסקה שנייה כאן']
  const [one, two] = [pages.map(x => P(x)), pages.map(x => P(x, ' וגם'))]
  const marked = await both(
    source(doc(...one), { bookmarks: [{ id: 'm1', target: one[0].attrs.id, name: 'סימן א' }] }),
    source(doc(...two), { bookmarks: [{ id: 'm2', target: two[1].attrs.id, name: 'סימן ב' }] })
  )
  o.bookmarks = marked.map(r => {
    const ids = r.doc.children.map(n => n.attrs.id)
    return r.meta.settings.bookmarks.map(b => b.name + ' ' + ids.indexOf(b.target))
  })
  const about = id => t('שנים', X.marks.comment.create({ id }))
  const remark = (id, text, reply) => ({
    comments: [
      {
        id,
        author: 'רב',
        date: '2026-01-01T10:00:00Z',
        text,
        replies: [{ id: reply, author: 'לוי', date: '', text: 'כן' }]
      }
    ]
  })
  const count = r => [
    r.meta.settings.comments.length,
    r.meta.settings.comments[0]?.replies.length,
    commentRanges(r.doc).size
  ]
  const old = source(doc(P('אחד ', about('c1'), ' שלוש')), remark('c1', 'לבדוק', 'r1'))
  o.comments = [
    await both(old, source(doc(P('אחד ', about('c7'), ' ארבע')), remark('c7', 'לבדוק', 'r7'))),
    await both(old, source(doc(P('אחד שנים ארבע')), { comments: [] }))
  ].map(list => list.map(count))
  const field = to => X.nodes.xref.create({ to: '@page:' + to, show: 'page' })
  const [goal, goal2] = [P('יעד'), P('יעד')]
  o.pageField = (
    await both(
      source(doc(goal, P('עמוד ', field(goal.attrs.id)))),
      source(doc(goal2, P('עמוד ', field(goal2.attrs.id))))
    )
  ).map(r => brief(r.doc))
}
// מסמך שסומן כסופי: התוצאה אינה סופית, ואפשר לקבל בה שינויים
{
  open(doc(P('נוסח ישן')), 'טיוטה')
  open(doc(P('נוסח חדש')), 'סופי', meta => (meta.settings.final = true))
  await start('compare_docs', async () => choose(0, 'טיוטה'))
  await until(() => $('.cmp-summary'))
  button('סגירה').click()
  await w(200)
  runCommand('change_accept_all')
  o.fromFinal = [!!docState.meta.settings.final, hasChanges(now()), now().textContent]
}
// מסמכים זהים: סיכום בלי מסמך חדש
{
  open(original, 'זהה')
  const count = docState.tabs.length
  await start('compare_docs', async () => choose(0, 'מקור'))
  await until(() => $('.cmp-summary'))
  o.same = [summary()[0], docState.tabs.length - count]
  button('סגירה').click()
}
// מסמך של כמאתיים עמודים: כמה שניות לכל היותר, והתוכנה מגיבה בזמן ההשוואה
{
  let seed = 3
  const rnd = max => Math.floor(((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * max)
  const words = () => Array.from({ length: 50 }, () => 'מילה' + rnd(3000))
  const list = Array.from({ length: 1500 }, words)
  const edited = list.map((x, i) => (i % 3 ? x : x.toSpliced(rnd(50), 1, 'חדש'))).filter((_, i) => i % 50 !== 7)
  const make = texts => doc(...texts.map(x => P(x.join(' '))))
  const started = performance.now()
  const r = await mergeCopies({ doc: make(list), meta: metaOf('א') }, [
    { source: { doc: make(edited), meta: metaOf('ב') }, author: 'כהן' }
  ])
  const quick = performance.now() - started < 10000
  // במחשב מהיר ההשוואה כולה נגמרת בהפסקות ספורות. כאן השעון קופץ בכל קריאה, ולכן יש הפסקה אחרי כל פסקה
  let beats = 0,
    jump = 0
  const real = performance.now.bind(performance),
    beat = setInterval(() => beats++, 5)
  performance.now = () => real() + (jump += 30)
  try {
    await mergeCopies({ doc: make(list.slice(0, 100)), meta: metaOf('א') }, [
      { source: { doc: make(edited.slice(0, 98)), meta: metaOf('ב') }, author: 'כהן' }
    ])
  } finally {
    delete performance.now
    clearInterval(beat)
  }
  o.big = [quick, beats > 1, changesIn(r.doc).length]
}
// בלי בחירה: החלון נשאר פתוח
await start('compare_docs', async () => (document.querySelector('.cmp-doc').value = ''))
await w(100)
o.missing = !!$('.cmp-dlg')
button('ביטול').click()
return o
