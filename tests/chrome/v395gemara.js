// "דף גמרא": פירושים בלי ציון, שורה אחרונה במרכז בסוף הרצף, שומר דף בגוף ובפירוש החיצוני בלבד, והבחירה בממשק
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const model = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { currentShape } = await import('ky/src/ui/shell/ribbon/shapetools.js')
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
const { prefs } = app,
  was = { ...prefs },
  host = css => {
    const e = document.createElement('div')
    e.style.cssText = css
    document.body.append(e)
    return e
  },
  measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#fff')
const VOC = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
const words = (n, k = 0) => Array.from({ length: n }, (_, i) => VOC[(i * 7 + n + k) % VOC.length]).join(' ')
const note = (sys, n, k) => S.nodes.note.create({ id: sys + k, sys }, S.text(words(3, k) + '. ' + words(n, k) + ':'))
const parts = []
for (let k = 0; k < 24; k++) {
  parts.push(S.text(words(38, k) + ' '), note('s1', 34, k), S.text(words(3, k) + ' '), note('s2', 60, k))
  if (k % 4 === 0)
    parts.push(S.text(words(2, k) + ' '), note('s3', 12, k), S.text(words(2, k) + ' '), note('s4', 14, k))
}
const doc = S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'p' }, parts)])
const o = {}
try {
  Object.assign(prefs, { layoutEngine: 'lines', linesSides: 'on', bookFill: 'on', noteGaps: 'on', bookSides: 'on' })
  const meta = model.newDocMeta('בדיקה'),
    marks = () => meta.systems.slice(0, 4).map(s => s.markFmt + '/' + s.labelFmt),
    before = marks()
  model.switchTemplate(meta, 'nehardea')
  meta.settings.printLayout = false
  o.marks = marks()
  const r = await layoutDocument(doc, meta, measure, out, {}),
    pages = r.pages
  o.engine = r.engine
  o.pages = pages.length > 2
  o.labels = ['s1', 's2'].map(
    s => pages.flatMap(p => [...p.querySelectorAll(`[data-nid^="${s}"] .sl`)]).filter(e => e.textContent.trim()).length
  )
  o.leads = pages.flatMap(p => [...p.querySelectorAll('.flow-wrap .lead')]).length > 0
  // שומר בכל עמוד חוץ מהאחרון, ולכל היותר שניים: של הגוף ושל הפירוש החיצוני
  o.catches = pages.map(p => p.querySelectorAll('.flow-catch').length)
  o.folio = pages.slice(0, 3).map(p => [...p.querySelectorAll('.phead .hfz')].map(e => e.textContent))
  o.sections = meta.layout.sections
    .filter(s => s.systems.length && s.position !== 'end')
    .map(s => [s.id, s.lastCenter, !!s.catchword])
  o.body = [meta.layout.body.lastCenter, meta.styles.para.seif.indent2]
  // הרווח שבין שורות הפתיחה לגוף, בשורות של הגוף
  const top = pages[0].querySelector('.flow-wrap > .flow-piece .ln').getBoundingClientRect(),
    crown = [...pages[0].querySelectorAll('.flow-crown .ln')].map(e => e.getBoundingClientRect().bottom)
  o.gap = Math.round(((top.top - Math.max(...crown)) / top.height) * 10) / 10
  // הטקסט במרכז הדף, בעמוד ימין ובעמוד שמאל
  o.centered = pages.slice(0, 2).map(p => {
    const page = p.getBoundingClientRect(),
      text = p.querySelector('.flow-wrap').getBoundingClientRect()
    return Math.abs(text.left - page.left - (page.right - text.right)) < 1
  })
  o.margins = [meta.layout.page.inner, meta.layout.page.outer]
  // פירוש אחד: ארבע שורות פתיחה לכל הרוחב, והפירוש בשני הצדדים. גוף קצר ופירוש ארוך: שורה ריקה אחת בין הגוף להמשך
  // שמתחתיו, גם כשבתוכה שומר הדף. שום מילה לא חסרה
  // (כל טור נפרד בדף, ולכן משווים את האותיות בלי הסדר)
  const letters = text => [...text.replace(/\s/g, '')].sort().join('')
  const laneText = (pp, s) =>
    pp
      .flatMap(p => [...p.querySelectorAll(`[data-nid^="${s}"]`)])
      .map(e => e.textContent)
      .join('')
  for (const [name, sizes, body] of [
    ['inner', { s1: 700 }, 300],
    ['outer', { s2: 700 }, 300],
    ['long inner', { s1: 1500 }, 200],
    ['long outer', { s2: 1500 }, 200],
    ['both long', { s1: 900, s2: 900 }, 200],
    ['short', { s1: 8 }, 200],
    ['three pages', { s1: 4000 }, 900]
  ]) {
    const notes = Object.entries(sizes).map(([s, n]) => note(s, n, 1)),
      text = S.nodes.paragraph.create({ id: 'p' }, [S.text(words(4) + ' '), ...notes, S.text(' ' + words(body))]),
      own = (await layoutDocument(S.nodes.doc.create(null, [text]), meta, measure, out, {})).pages,
      page = own[0],
      box = e => e.getBoundingClientRect(),
      lines = [...page.querySelectorAll('.flow-wrap > .flow-piece .ln')],
      end = Math.max(...lines.map(e => box(e).bottom)),
      under = page.querySelector('.flow-wide, .flow-pair'),
      crowns = [...page.querySelectorAll('.flow-crown .flow-lane')],
      wrap = page.querySelector('.flow-wrap')
    ;(o.single ||= {})[name] = {
      pages: own.length,
      crown: crowns.map(c => c.querySelectorAll('.ln').length),
      wide: crowns.length === 1 && Math.abs(box(crowns[0]).width - box(wrap).width) < 1,
      sides: page.querySelectorAll('.flow-side').length,
      below: under && Math.round(((box(under).top - end) / box(lines[0]).height) * 10) / 10,
      whole: Object.keys(sizes).map((s, i) => letters(laneText(own, s)) === letters(notes[i].textContent))
    }
  }
  // ב־Word: בלי כותרת 1 ראש העמוד הוא שם החיבור (STYLEREF היה מציג שם שגיאה), ובחזרה לרושם – {פרק} כמו שהיה
  const { exportDOCX } = await import('ky/src/io/export.js'),
    { readDocx } = await import('ky/src/io/docx.js'),
    { metaFromDocx } = await import('ky/src/io/fileops/open.js'),
    { wordHeads, hasChapter } = await import('ky/src/io/export/docxheads.js'),
    headed = S.nodes.doc.create(null, [S.nodes.heading.create({ id: 'h', level: 1 }, S.text('פרק')), doc.child(0)]),
    header = d =>
      wordHeads(meta, t => '<w:r><w:t>' + t + '</w:t></w:r>', [{}], hasChapter(d)).headParts[0][2].match(
        /STYLEREF|TITLE/g
      ),
    back = await readDocx(await exportDOCX(doc, meta, {}).blob.arrayBuffer())
  o.word = [header(doc), header(headed), metaFromDocx('חזרה', back).layout.page.hfZones.top.odd]
  o.shape = currentShape(meta)
  model.switchTemplate(meta, 'regular')
  o.back = [marks().join() === before.join(), meta.styles.para.seif.indent2]
  // צורת הדף: חיבור חדש – התבנית המלאה; חיבור שכבר עומד בפשוטה נשאר בה
  const old = model.newDocMeta('ישן')
  o.pick = [model.shapeTemplate('gemara'), model.shapeTemplate('gemara', old), model.shapeTemplate('sa', old)]
  model.switchTemplate(old, 'gemara')
  o.pick.push(model.shapeTemplate('gemara', old))
  model.switchTemplate(old, 'mb')
  o.pick.push(model.shapeTemplate('gemara', old))
  o.names = model.templateList().map(([k, t]) => k + ': ' + t.name)
} finally {
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
  measure.remove()
  if (!window.__keepPages) out.remove()
}
return o
