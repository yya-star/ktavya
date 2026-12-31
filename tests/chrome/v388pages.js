// דף עם פירושים שלכל אחד מהם הגדרות משלו: רוחב, רווח, שורות פתיחה, שם, מדורי שוליים, זוג בתחתית ושומרי דף.
// בכל תרחיש: כל התוכן נמצא פעם אחת, בלי חפיפה ובתוך הדף; המידות של התבניות המוכנות; ושמירה, פתיחה וחזרה
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const model = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const mine = await import('ky/src/doc/mylayout.js')
const { lookOf } = await import('ky/src/doc/looks.js')
const { missingInLayout } = await import('ky/src/doc/pagefields.js')
const { importLayoutsText, deleteMyLayout, myLayouts } = await import('ky/src/io/layoutstore.js')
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
  out = host('position:absolute;left:0;top:0;z-index:99999')
const VOC = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים'.split(' ')
// סימן של אות אחת, כדי שמילה לא תהיה רחבה מהשוליים ותתחלק בין עמודים
const MARK = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnop'
const words = (n, mark) =>
  Array.from({ length: n }, (_, i) => VOC[(i * 7 + n) % VOC.length] + ' ' + mark + (i + 1) + '.')
const SYS = ['s1', 's2', 's3', 's4', 's6']
function docOf(size, notes) {
  const text = words(size, 'z'),
    parts = []
  let k = 0
  for (const [i, [s, at, n]] of notes.map((x, i) => [i, x]).sort((a, b) => a[1][1] - b[1][1])) {
    if (at > k) parts.push(S.text(text.slice(k, at).join(' ') + ' '))
    k = at
    parts.push(S.nodes.note.create({ id: 'n' + i, sys: SYS[s] }, S.text(words(n, MARK[i]).join(' '))))
  }
  parts.push(S.text(' ' + text.slice(k).join(' ')))
  return S.nodes.doc.create(null, [S.nodes.paragraph.create({ id: 'p' }, parts)])
}
const DOCS = {
  both: [
    600,
    [
      [0, 5, 400],
      [1, 9, 500],
      [2, 14, 25],
      [3, 20, 60],
      [4, 30, 60],
      [2, 400, 20]
    ]
  ],
  first: [250, [[0, 5, 600]]],
  second: [250, [[1, 5, 600]]],
  short: [
    500,
    [
      [0, 5, 30],
      [1, 9, 500]
    ]
  ],
  margins: [
    400,
    [
      [0, 5, 200],
      [1, 9, 200],
      [2, 12, 220],
      [3, 14, 200],
      [4, 20, 200]
    ]
  ],
  many: [900, Array.from({ length: 36 }, (_, i) => [i % 5, 5 + i * 24, 8 + ((i * 37) % 60)])]
}
// מה לא בסדר בעמודים; ריק כשהכול תקין
function faults(r, [size, notes]) {
  const bad = [],
    texts = r.pages.map(p => {
      const c = p.cloneNode(true)
      c.querySelectorAll('.flow-catch').forEach(e => e.remove())
      return c.textContent
    }),
    whole = texts.join(' ')
  const count = (mark, n) => {
    const seen = new Map()
    for (const m of whole.matchAll(new RegExp('(?<![A-Za-z])' + mark + '(\\d+)\\.', 'g')))
      seen.set(+m[1], (seen.get(+m[1]) || 0) + 1)
    for (let i = 1; i <= n; i++) if (seen.get(i) !== 1) bad.push(mark + i + ':' + (seen.get(i) || 0))
  }
  count('z', size)
  notes.forEach((x, i) => count(MARK[i], x[2]))
  r.pages.forEach((page, k) => {
    const P = page.getBoundingClientRect(),
      walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT),
      boxes = []
    for (let t; (t = walk.nextNode());) {
      if (!t.data.trim()) continue
      const range = new Range()
      range.selectNodeContents(t)
      for (const b of range.getClientRects()) {
        if (b.width < 6) continue
        if (b.bottom > P.bottom + 1 || b.left < P.left - 1 || b.right > P.right + 1) bad.push('outside ' + k)
        boxes.push([b.left, b.top + b.height * 0.3, b.right, b.bottom - b.height * 0.3])
      }
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]]
        if (Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 3 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1)
          bad.push('overlap ' + k)
      }
  })
  return [...new Set(bad)].slice(0, 5)
}
// הקצוות של האותיות בשורות הראשונות של הגוף
function inkOf(lines) {
  const box = { left: Infinity, right: -Infinity }
  for (const line of [...lines].slice(1, 9)) {
    const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
    for (let t; (t = walk.nextNode());) {
      if (!t.data.trim()) continue
      const range = new Range()
      range.selectNodeContents(t)
      const b = range.getBoundingClientRect()
      box.left = Math.min(box.left, b.left)
      box.right = Math.max(box.right, b.right)
    }
  }
  return box.right > box.left ? box : null
}
// רוחב הפירושים, הרווח והגוף באחוזים מרוחב הטקסט, ומספר שורות הפתיחה – בעמוד הראשון
function sizes(page) {
  const box = page.querySelector('.flow-wrap').getBoundingClientRect(),
    pct = v => Math.round((v / box.width) * 1000) / 10,
    text = k => page.querySelector(`.flow-wrap .${k} .flow-side-text`)?.getBoundingClientRect(),
    [a, b] = [text('side-a'), text('side-b')],
    body = inkOf(page.querySelectorAll('.flow-wrap > .flow-piece .ln')),
    crown = [...page.querySelectorAll('.flow-crown .flow-lane')].map(e => e.querySelectorAll('.ln').length)
  return {
    side: [a && pct(a.width), b && pct(b.width)],
    gap: [a && body && pct(a.left - body.right), b && body && pct(body.left - b.right)],
    crown,
    names: [...page.querySelectorAll('.flow-heads .flow-side-title')].map(e => e.textContent)
  }
}
const make = async (meta, name) => {
  const r = await layoutDocument(docOf(...DOCS[name]), meta, measure, out, {})
  return { r, bad: faults(r, DOCS[name]) }
}
const o = {}
try {
  Object.assign(prefs, { layoutEngine: 'lines', linesSides: 'on', bookFill: 'on', noteGaps: 'on', bookSides: 'on' })
  for (const tpl of ['nehardea', 'friedman'])
    for (const name of Object.keys(DOCS)) {
      const meta = model.newDocMeta('בדיקה')
      model.switchTemplate(meta, tpl)
      const { r, bad } = await make(meta, name),
        side = [...r.pages[0].querySelectorAll('.flow-margin')].map(
          e => e.dataset.side + e.querySelectorAll('.margin-stack').length
        )
      o[tpl + ' ' + name] = {
        engine: r.engine,
        pages: r.pages.length,
        bad,
        catch: out.querySelectorAll('.flow-catch').length,
        side
      }
      if (name === 'both')
        Object.assign(o[tpl + ' ' + name], sizes(r.pages[0]), {
          // המספר עומד לבדו, או באחד מאזורי הכותרת
          label: r.pages
            .slice(0, 3)
            .map(p =>
              [...p.querySelectorAll('.pnum, .phead .hfz')].map(e => e.textContent).find(t => /^.{1,4}[.:]?$/.test(t))
            )
        })
    }
  // כל פירוש לפי ההגדרות שלו, גם בעמוד שמאל וגם באות גדולה
  for (const [tpl, size] of [
    ['gemara', 12],
    ['sa', 15]
  ]) {
    const meta = model.newDocMeta('בדיקה')
    model.switchTemplate(meta, tpl)
    meta.styles.para.body.size = size
    Object.assign(meta.layout.body, { gapUnit: 'pct', crownAfter: 1 })
    const [one, two] = ['x1', 'x2'].map(id => meta.layout.sections.find(s => s.id === id))
    Object.assign(one, { sideW: 0.2, sideGap: 2, crown: 3, titleAt: 'text', sideLine: false })
    Object.assign(two, { sideW: 0.32, sideGap: 4, crown: 6, catchword: true, leadSize: 150, lead: 'words', leadN: 1 })
    for (const name of ['both', 'first', 'second', 'many']) {
      const { r, bad } = await make(meta, name)
      o['own ' + tpl + ' ' + name] = {
        pages: r.pages.length,
        bad,
        ...(name === 'both' ? { one: sizes(r.pages[0]), next: sizes(r.pages[1]) } : {})
      }
    }
  }
  // עימוד חוזר אחרי שינוי בתוכן זהה לעימוד מההתחלה
  const flat = r => r.pages.map(p => p.innerHTML).join('#')
  for (const tpl of ['nehardea', 'friedman']) {
    const meta = model.newDocMeta('בדיקה')
    model.switchTemplate(meta, tpl)
    const reuse = {},
      [size, notes] = DOCS.many,
      changed = notes.map((x, i) => (i === 9 ? [x[0], x[1], x[2] + 70] : x)),
      again = docOf(size, changed)
    await layoutDocument(docOf(size, notes), meta, measure, out, { reuse })
    const second = flat(await layoutDocument(again, meta, measure, out, { reuse }))
    o['again ' + tpl] = second === flat(await layoutDocument(again, meta, measure, out, {}))
    prefs.layoutEngine = 'book'
    const old = await make(meta, 'both')
    o['previous engine ' + tpl] = [old.r.engine || 'book', old.r.pages.length > 1, old.bad.filter(x => x[0] !== 'o')]
    prefs.layoutEngine = 'lines'
  }
  // ביאור ארוך בשוליים ברוחב שונה בכל עמוד
  const long = model.newDocMeta('בדיקה')
  model.switchTemplate(long, 'gemara')
  o.longMargin = (await make(long, 'margins')).bad
} finally {
  for (const k of Object.keys(prefs)) if (!(k in was)) delete prefs[k]
  Object.assign(prefs, was)
  measure.remove()
  out.remove()
}

// שמירה ופתיחה: כל השדות חוזרים, ושדה שאין ברושם מוזכר בשמו
for (const tpl of ['nehardea', 'friedman']) {
  const meta = model.newDocMeta('א'),
    before = JSON.stringify(lookOf(meta)),
    page = JSON.stringify(meta.layout.page)
  model.switchTemplate(meta, tpl)
  const file = JSON.stringify(mine.layoutToRecord(meta, 'שלי', '', lookOf(meta))),
    rec = mine.checkRecord(JSON.parse(file)),
    [added] = importLayoutsText(file),
    bare = L => JSON.stringify(L.sections.map(s => ({ ...s, systems: 0, roles: 0 })))
  o['saved ' + tpl] = [bare(rec.layout) === bare(JSON.parse(file).layout), rec.layout.page.firstDaf, added?.missing]
  for (const r of myLayouts()) if (r.name === 'שלי') deleteMyLayout(r.id)
  model.switchTemplate(meta, 'regular')
  o['back ' + tpl] = [JSON.stringify(lookOf(meta)) === before, JSON.stringify(meta.layout.page) === page]
}
o.builtin = model.templateList().flatMap(([k]) => missingInLayout(model.readyLayout(k, model.newDocMeta('א').systems)))
const odd = model.readyLayout('gemara', model.newDocMeta('א').systems)
odd.sections[0].initial = 200
odd.body.flowMode = 'x'
o.foreign = missingInLayout(odd).length
return o
