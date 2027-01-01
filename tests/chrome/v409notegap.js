// הרווח בין טורי ההערות זהה לרווח שבגוף כשמספר הטורים שווה; כיבוי הסנכרון; וחיבור שנשמר לפניו
const { app } = await import('ky/src/ctx.js')
const { docState } = await import('ky/src/ctx/doc.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { layoutDocument: chosen } = await import('ky/src/layout/choose.js')
const model = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { SECTION_ATTRS } = await import('ky/src/doc/sections.js')
const { columnsDialog } = await import('ky/src/ui/dialogs/columns.js')
const F = await import('ky/src/io/fileops.js')
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
const { prefs } = app,
  was = { ...prefs },
  MM = 96 / 25.4,
  wait = ms => new Promise(r => setTimeout(r, ms)),
  host = css => {
    const e = document.createElement('div')
    e.style.cssText = css
    document.body.append(e)
    return e
  },
  measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#fff')
const VOC = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const words = n => Array.from({ length: n }, (_, i) => VOC[(i * 7 + n) % VOC.length]).join(' ')
const para = k =>
  S.nodes.paragraph.create({ id: 'p' + k }, [
    S.text(words(60) + ' '),
    S.nodes.note.create({ id: 'n' + k, sys: 's1' }, S.text(words(50))),
    S.text(' ' + words(40))
  ])
const section = a => S.nodes.section_break.create({ ...SECTION_ATTRS, id: 'sb', ...a })
const doc = S.nodes.doc.create(null, [0, 1, 2].map(para))
const metaOf = ({ cols = 2, notes = 2, gap = 9, print = false, settings = {} } = {}) => {
  const m = model.newDocMeta('בדיקה')
  model.switchTemplate(m, 'regular')
  m.layout.body.columns = cols
  m.layout.body.colGap = gap
  model.setBottomColumns(m, notes, true)
  Object.assign(m.settings, { printLayout: print, noteCols: notes, ...(print && { plPaginate: 'basic' }), ...settings })
  for (const [k, v] of Object.entries(m.settings)) if (v === undefined) delete m.settings[k]
  return m
}
// הרווח שנראה בעמוד, במ״מ: בין הקצוות של שני הטורים הראשונים
const between = row => {
  const [a, b] = [...row.children].map(e => e.getBoundingClientRect())
  return Math.round(((Math.max(a.left, b.left) - Math.min(a.right, b.right)) / MM) * 10) / 10
}
const gapsOf = pages =>
  pages.map(p => {
    const row = p.querySelector('.flow-ncols')
    return row ? between(row) : null
  })
const uniq = list => [...new Set(list.filter(x => x != null))]
const book = async (m, d = doc) => {
  const r = await chosen(d, m, measure, out, {})
  return { engine: r.engine || 'book', gaps: uniq(gapsOf([...out.querySelectorAll('.page')])) }
}
const o = {}
try {
  for (const engine of ['lines', 'book']) {
    Object.assign(prefs, { layoutEngine: engine })
    o[engine] = {
      basic: await book(metaOf({ print: true })),
      regular: await book(metaOf()),
      otherCount: await book(metaOf({ notes: 3 })),
      off: await book(metaOf({ settings: { noteGapSync: false } })),
      own: await book(metaOf({ settings: { noteGapSync: false, noteColGap: 12 } })),
      old: await book(metaOf({ settings: { noteGapSync: undefined } }))
    }
    // לכל מקטע שמתחיל בעמוד חדש – הרווח שלו
    const two = S.nodes.doc.create(null, [para(0), section({ cols: 2, colGap: 15 }), para(1)])
    o[engine].sections = await book(metaOf(), two)
    // מקטע רציף על כל החיבור
    const flows = S.nodes.doc.create(null, [section({ start: 'continuous', cols: 2, colGap: 13 }), para(0), para(1)])
    o[engine].continuous = await book(metaOf({ cols: 1 }), flows)
  }
  Object.assign(prefs, { layoutEngine: 'lines' })
  // דפי הכתיבה, וההודעה בחיבור ישן
  const open = async m => {
    F.addTab(F.makeTab(doc, m))
    app.ui.setView('write')
    await wait(1200)
  }
  const pageGap = () => {
    const e = document.querySelector('.pw-notes>.pw-sys[data-sys="s1"]')
    return e && Math.round((parseFloat(getComputedStyle(e).columnGap) / MM) * 10) / 10
  }
  const bar = () => [...document.querySelectorAll('.alert-bar .ab-row')].find(e => /טורי ההערות/.test(e.textContent))
  await open(metaOf({ print: true }))
  o.print = [pageGap(), !!bar()]
  await open(metaOf({ print: true, gap: 4, notes: 1, settings: { noteGapSync: undefined } }))
  o.quiet = !!bar()
  // חיבור ישן שרק מקטע אחד שלו משתנה: ההודעה מופיעה, וההחזרה נותנת את העמודים שהיו. מקטע שהרווח שלו כמו קודם – בלי הודעה
  const { syncMoves } = await import('ky/src/doc/notecolgap.js'),
    { colsFor } = await import('ky/src/doc/sections.js'),
    long = S.nodes.paragraph.create({ id: 'long' }, [
      S.text(words(300) + ' '),
      S.nodes.note.create({ id: 'nlong', sys: 's1' }, S.text(words(700)))
    ]),
    inSections = async (cols, gap, first = [para(0), para(1)]) => {
      const d = S.nodes.doc.create(null, [...first, section({ cols: 2, colGap: gap }), para(2)]),
        old = { cols, gap: 4, settings: { noteGapSync: undefined } },
        r = await book(metaOf(old), d),
        pages = out.querySelectorAll('.page').length,
        basic = metaOf({ ...old, print: true })
      return {
        notice: [
          syncMoves(d, metaOf(old), { print: false, basic: false, colsOf: colsFor }),
          syncMoves(d, basic, { print: true, basic: true, colsOf: colsFor })
        ],
        gaps: [r.gaps, (await book(basic, d)).gaps],
        pages: [
          pages,
          (await book(metaOf({ ...old, settings: { noteGapSync: false } }), d), out.querySelectorAll('.page').length)
        ]
      }
    }
  o.oneSection = {
    two: await inSections(2, 15),
    single: await inSections(1, 15),
    same: await inSections(1, 4),
    carried: await inSections(1, 15, [long]),
    carriedSame: await inSections(1, 4, [long])
  }
  await open(metaOf({ print: true, settings: { noteGapSync: undefined } }))
  o.notice = [pageGap(), [...bar().querySelectorAll('.btn')].map(b => b.textContent)]
  bar().querySelector('.btn').click()
  await wait(1200)
  o.restored = [pageGap(), !!bar(), docState.meta.settings.noteGapSync, docState.meta.settings.noteColGap ?? null]
  // חלון הטורים: אותו פקד בטורי הגוף ובסוגי ההערות, ורק "אישור" כותב לחיבור
  columnsDialog('doc')
  const boxes = () => [...document.querySelectorAll('.dlg .gap-sync')],
    checks = () => boxes().map(b => b.querySelector('input[type=checkbox]').checked)
  o.dialog = [checks()]
  boxes()[0].querySelector('input[type=checkbox]').click()
  o.dialog.push(checks(), docState.meta.settings.noteGapSync)
  const press = () => [...document.querySelectorAll('.dlg .btn.pri')].at(-1).click()
  press()
  await wait(1200)
  o.dialog.push(docState.meta.settings.noteGapSync, pageGap())
  columnsDialog('notes')
  boxes()[1].querySelector('input[type=checkbox]').click()
  const own = boxes()[1].querySelector('input[type=number]')
  o.starts = own.value
  own.value = '11'
  own.dispatchEvent(new Event('change'))
  press()
  await wait(1200)
  o.chosen = [docState.meta.settings.noteGapSync, docState.meta.settings.noteColGap, pageGap()]
} finally {
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
  measure.remove()
  out.remove()
}
return o
