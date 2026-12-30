// איכות העימוד במנוע השורות: (1) ברשת השורות טור קצר מקבל שורות ריקות שלמות בין פסקאות, והשורות נשארות זו מול זו;
// (2) פסקת "שמור יחד" שמשאירה חור גדול בטורים עוברת מטור לטור באותו עמוד; (3) רווח שמתחלק בגוף בלי שייראה עדיף על
// שורה בודדת של פסקה בראש העמוד; (4) המשך של ביאור באזור תחתון לא משאיר רווח ריק גדול מעל הביאורים;
// (5) שבירת שורות שמשווה את הרווחים בטורי הגוף (colLines): פחות שורות מתוחות מאוד, אותו טקסט, ובטור אחד אין שינוי.
// בכל התרחישים: אין שורה שנשברה בדפדפן, אין חפיפה ואין חריגה מהעמוד
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { example } = await import('ky/src/doc/examples.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0')
const was = { ...app.prefs }
Object.assign(app.prefs, {
  layoutEngine: 'lines',
  colGrid: 'on',
  colLines: 'on',
  bookFill: 'on',
  bookPair: 'on',
  noteGaps: 'on',
  bookSides: 'on',
  mbLook: 'on'
})
const VOC = (
  'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים אשר נאמרו בבית המדרש לפני ' +
  'התלמידים והנה כאשר יתבונן המעיין ימצא כי כן הוא וזה פשוט מאוד ואין צריך לפנים עיין שם היטב ותמצא נחת ועוד'
).split(' ')
/** חיבור אקראי קבוע: פסקאות, כותרות וביאורים באורכים שונים; keep – החלק של פסקאות "שמור יחד";
 * long – מעל הסף הזה ביאור ארוך מעמוד */
function randomDoc(seed, count, systems, keep = 0, long = 1) {
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const words = n => Array.from({ length: n }, () => VOC[Math.floor(rnd() * VOC.length)]).join(' ')
  let notes = 0
  const kids = []
  for (let i = 0; i < count; i++) {
    if (rnd() < 0.07) {
      kids.push(S.nodes.heading.create({ id: 'h' + i, level: 2 }, S.text('כותרת ' + words(2))))
      continue
    }
    const parts = [],
      chunks = 1 + Math.floor(rnd() * 4),
      size = 15 + Math.floor(rnd() * 130)
    for (let c = 0; c < chunks; c++) {
      parts.push(S.text(words(Math.ceil(size / chunks)) + ' '))
      if (rnd() >= 0.55) continue
      const q = rnd(),
        n =
          q < 0.6
            ? 4 + Math.floor(rnd() * 25)
            : q < 0.93
              ? 30 + Math.floor(rnd() * 90)
              : q < long
                ? 150 + Math.floor(rnd() * 250)
                : 700 + Math.floor(rnd() * 900),
        k = rnd()
      parts.push(
        S.nodes.note.create({ id: 'n' + notes++, sys: systems[Math.floor(k * k * systems.length)] }, S.text(words(n)))
      )
    }
    parts.push(S.text(words(3) + '.'))
    kids.push(S.nodes.paragraph.create(rnd() < keep ? { id: 'p' + i, keepTogether: true } : { id: 'p' + i }, parts))
  }
  return S.nodes.doc.create(null, kids)
}
const metaOf = (tpl, cols, page) => {
  const m = newDocMeta('בדיקה')
  m.layout = templateLayout(tpl, m.systems)
  m.settings.printLayout = false
  m.layout.body.columns = cols
  Object.assign(m.layout.page, page)
  return m
}
const run = async (doc, meta, prefs = {}) => {
  const before = { ...app.prefs },
    reuse = {}
  Object.assign(app.prefs, prefs)
  const r = await layoutDocument(doc, meta, measure, out, { reuse })
  Object.assign(app.prefs, before)
  return { pages: r.pages, engine: r.engine, sheets: reuse.lines.sheets, kept: reuse.lines }
}
const linesOf = root => [...root.querySelectorAll('.ln')].filter(e => !e.parentElement.closest('.ln'))
// הגוף לפי סדר הקריאה; הביאורים עוברים מעמוד לעמוד כשסופי העמודים משתנים, ולכן מהם רק האורך
const text = pages => {
  const of = sel =>
    pages
      .flatMap(p => [...p.querySelectorAll(sel)].flatMap(linesOf).map(l => l.textContent.replace(/\s/g, '')))
      .join('')
  return of('.flow-bodybox') + '|' + of('.flow-notesbox').length
}

/** מה שלא אמור לקרות בשום עמוד: שורה שהדפדפן שבר, שורות זו על זו, ותוכן מחוץ לשטח העמוד */
function faults(pages) {
  let wrapped = 0,
    overlap = 0,
    outside = 0
  for (const page of pages) {
    const frame = page.querySelector('.flow-frame')?.getBoundingClientRect()
    if (!frame) continue
    const holders = new Map()
    for (const e of linesOf(page)) {
      const box = e.getBoundingClientRect()
      if (e.scrollHeight > e.clientHeight * 1.6 + 2) wrapped++
      const margin = e.closest('[class*=margin],.flow-catch')
      if (!margin && (box.bottom > frame.bottom + 1 || box.top < frame.top - 1)) outside++
      const holder =
        e.closest('.ln-col,.flow-lane,.flow-side-text,.margin-group,.margin-stack') ||
        e.closest('.flow-bodybox') ||
        page
      holders.set(holder, [...(holders.get(holder) || []), box])
    }
    for (const list of holders.values())
      for (let i = 1; i < list.length; i++)
        if (
          list[i].top < list[i - 1].bottom - 0.6 &&
          Math.min(list[i].right, list[i - 1].right) - Math.max(list[i].left, list[i - 1].left) > 2
        )
          overlap++
  }
  return wrapped + overlap + outside
}
/** טורי הגוף: כמה מהשורות לא עומדות מול שורה בטור הראשון, ובכמה רצפים (שלא בסוף הגוף) טור קצר מהאחרים ביותר מ־most שורות */
function columns(pages, sheets, most) {
  let off = 0,
    all = 0,
    holes = 0
  pages.forEach((page, i) => {
    for (const run of page.querySelectorAll('.flow-run.ln-cols')) {
      const cols = [...run.children].map(c => linesOf(c).map(e => e.getBoundingClientRect())).filter(c => c.length)
      if (cols.length < 2) continue
      const tops = cols[0].map(b => b.top),
        ends = cols.map(c => c.at(-1).bottom)
      for (const b of cols.slice(1).flat()) {
        if (b.top > tops.at(-1) + 1) continue
        all++
        if (Math.min(...tops.map(t => Math.abs(t - b.top))) > 1) off++
      }
      if (!sheets[i].data.short && Math.max(...ends) - Math.min(...ends) > most * cols[0][0].height) holes++
    }
  })
  return { off: off / (all || 1), holes }
}
/** עמודים מלאים: כמה מתחילים בשורה בודדת של פסקה, והרווח הריק הגדול ביותר בין הגוף לביאורים */
function fill(pages, sheets) {
  let widows = 0,
    gap = 0
  pages.forEach((page, i) => {
    const first = page.querySelector('.flow-bodybox > .flow-piece')
    if (first && +first.dataset.from > 0 && linesOf(first).length === 1) widows++
    if (sheets[i].data.short || sheets[i].data.blank) return
    const body = linesOf(page.querySelector('.flow-bodybox') || page).map(e => e.getBoundingClientRect().bottom),
      notes = page.querySelector('.flow-notesbox'),
      tops = notes ? linesOf(notes).map(e => e.getBoundingClientRect().top) : []
    if (body.length && tops.length) gap = Math.max(gap, Math.min(...tops) - Math.max(...body))
  })
  return { widows, gap }
}
/** שורות מיושרות של הגוף: בכמה מהן הרווח גדל ליותר מפי ארבעה, וכמה שורות בלי רווחים באמצע פסקה */
function stretch(kept) {
  let wide = 0,
    lone = 0,
    count = 0
  for (const it of kept.last.items) {
    if (it.brk || it.solid || it.rows || !it.seg || !it.lines || it.style?.align !== 'justify') continue
    const m = kept.measures.get(it.band)?.m,
      space = it.seg.find(g => g.sp)?.sp
    if (!m || !space) continue
    it.lines.forEach((l, i) => {
      if (l.last) return
      const gaps = (it.text.slice(l.a, l.z).trim().match(/ /g) || []).length
      if (!gaps) return void lone++
      count++
      if ((m.width - it.style.sides - (i ? 0 : it.style.indent) - l.w) / gaps / space > 3) wide++
    })
  }
  return { wide, lone, count }
}

const o = {}
// (1) הדוגמה "ספר בשלושה טורים": כל השורות זו מול זו, והטורים נגמרים יחד
{
  const e = example('columns'),
    r = await run(e.doc, e.meta),
    c = columns(r.pages, r.sheets, 0.5)
  o.grid = {
    engine: r.engine,
    facing: c.off < 0.02,
    together: c.holes === 0,
    faults: faults(r.pages),
    ...(window.SEEDS ? { off: c.off } : {})
  }
}
// (2) "שמור יחד" בשלושה טורים: אין טור שקצר מהאחרים ביותר משלוש שורות
{
  const meta = metaOf('regular', 3),
    doc = randomDoc(2, 140, ['s1', 's2', 's3'], 0.05),
    r = await run(doc, meta),
    c = columns(r.pages, r.sheets, 3)
  o.keep = { holes: c.holes, faults: faults(r.pages) }
}
// (3) הדוגמה "חיבור ארוך": אין עמוד שמתחיל בשורה בודדת של פסקה, ואין רווח ריק גדול
{
  const e = example('large'),
    r = await run(e.doc, e.meta),
    f = fill(r.pages, r.sheets)
  o.widows = { none: f.widows === 0, full: f.gap < 60, faults: faults(r.pages) }
}
// (4) משנה ברורה עם ביאורים ארוכים מעמוד: אין רווח של יותר משתי שורות בין הגוף לביאורים
{
  const { meta } = example('mb-left'),
    list = []
  for (const seed of window.SEEDS || [1]) {
    const r = await run(randomDoc(seed, 140, ['s1', 's2', 's3', 's4'], 0, 0.985), meta),
      f = fill(r.pages, r.sheets)
    list.push({
      gap: f.gap < 45,
      faults: faults(r.pages),
      ...(window.SEEDS ? { seed, px: Math.round(f.gap), pages: r.pages.length } : {})
    })
  }
  o.lower = window.SEEDS ? list : list[0]
}
// (5) שבירת שורות שמשווה את הרווחים: בשלושה טורים פחות שורות מתוחות מאוד, אין שורה של מילה אחת באמצע פסקה שלא
// הייתה גם קודם, והטקסט אותו דבר; בטור אחד – אותם עמודים בדיוק
{
  const doc = randomDoc(4, 140, ['s1', 's2', 's3']),
    meta = metaOf('regular', 3),
    off = await run(doc, meta, { colLines: 'off' }),
    plain = text(off.pages),
    old = stretch(off.kept),
    on = await run(doc, meta),
    now = stretch(on.kept)
  const one = metaOf('regular', 1),
    html = pages => pages.map(p => p.querySelector('.flow-frame').innerHTML).join('|')
  o.even = {
    fewer: now.wide < old.wide * 0.75,
    lone: now.lone <= old.lone,
    text: text(on.pages) === plain,
    faults: faults(on.pages),
    oneColumn: html((await run(doc, one, { colLines: 'off' })).pages) === html((await run(doc, one)).pages),
    ...(window.SEEDS ? { old, now } : {})
  }
}
Object.assign(app.prefs, was)
measure.remove()
out.remove()
return o
