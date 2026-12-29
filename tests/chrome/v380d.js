// גמרא ושולחן ערוך במנוע השורות (layout/lines/around.js): כל התוכן פעם אחת, בלי חפיפה בין הגוף לפירושים, ביאור מתחיל
// בעמוד של הציון, עימוד חוזר כמו עימוד מהתחלה, ומתי החיבור עובר למנוע הקודם
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { PREF_DEFAULTS, checkPrefs } = await import('ky/src/io/storage.js')
const { newId } = await import('ky/src/util.js')
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#888')
const { prefs } = app,
  was = { ...prefs }
const o = { default: PREF_DEFAULTS.linesSides, badValue: checkPrefs({ linesSides: 'x' }).prefs.linesSides }
// גופן שההודעה על הטעינה שלו מגיעה באמצע העימוד מאפס את הרוחבים שנמדדו
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
await new Promise(r => setTimeout(r, 300))

let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים (73) בְּרֵאשִׁ֖ית Word 12-34'.split(
  ' '
)
let count = 0
const words = n =>
  Array.from({ length: Math.ceil(n) }, () => voc[(rnd() * voc.length) | 0] + (rnd() < 0.1 ? '־' + ++count : '')).join(
    ' '
  )
const note = (sys, n) => S.nodes.note.create({ id: newId('n'), sys }, S.text(words(n)))
const para = (attrs, ...c) => S.nodes.paragraph.create({ id: newId(), ...attrs }, c)
const make = (n, long) => {
  const parts = []
  for (let i = 0; i < n; i++) {
    if (i % 8 === 0) parts.push(S.nodes.heading.create({ id: newId(), level: 2 }, S.text('פרק ' + (i + 1))))
    if (i % 11 === 4) parts.push(para({}))
    const c = []
    for (let k = 0; k < 1 + (i % 4); k++) {
      c.push(S.text(words(6 + rnd() * 40) + ' '))
      if (rnd() < 0.75) c.push(note('s1', 6 + rnd() * rnd() * long))
      if (rnd() < 0.6) c.push(note('s2', 5 + rnd() * rnd() * long))
      if (rnd() < 0.3) c.push(note('s3', 3 + rnd() * 6))
      if (rnd() < 0.2) c.push(note('s6', 2))
      c.push(S.text(' ' + words(4) + ' '))
    }
    parts.push(
      para(
        { dropcap: i % 6 === 2 ? 2 : null, firstIndent: i % 4 ? null : 1.5, keepTogether: i % 9 === 5 || null },
        ...c
      )
    )
  }
  return S.nodes.doc.create(null, parts)
}
const metaOf = tpl => {
  const meta = newDocMeta('בדיקה')
  meta.layout = templateLayout(tpl, meta.systems)
  return meta
}
const run = (d, meta, reuse = {}) => layoutDocument(d, meta, measure, out, { reuse })
const ledger = r => JSON.stringify(r.ledger)

const range = document.createRange()
const check = r => {
  const start = new Map(),
    mark = new Map(),
    got = { overlap: 0, below: 0, wide: 0, away: 0, widths: 0, apart: 0, close: 0 }
  r.pages.forEach((pg, i) => {
    const frame = pg.querySelector('.flow-frame').getBoundingClientRect(),
      zones = [...pg.querySelectorAll('.flow-side, .flow-crown, .flow-pair, .flow-wide, .flow-notesbox')].map(e =>
        e.getBoundingClientRect()
      ),
      seen = new Set()
    for (const p of pg.querySelectorAll('.flow-piece')) {
      if (!start.has(p.dataset.flowId)) start.set(p.dataset.flowId, i)
      for (const m of p.querySelectorAll('.nmark[data-nid]')) mark.set(m.dataset.nid, i)
      if (p.getBoundingClientRect().bottom > frame.bottom + 1.5 && !p.closest('.flow-margin')) got.below++
    }
    for (const ln of pg.querySelectorAll('.flow-wrap > .flow-piece :is(.ln, h2, table, img)')) {
      range.selectNodeContents(ln)
      seen.add(getComputedStyle(ln).paddingInlineStart + getComputedStyle(ln).paddingInlineEnd)
      const hit = q =>
        zones.some(
          z => q.left < z.right - 1 && q.right > z.left + 1 && q.top + 4 < z.bottom - 4 && q.bottom - 4 > z.top + 4
        )
      const boxes = ln.matches('table, img') ? [ln.getBoundingClientRect()] : range.getClientRects()
      if ([...boxes].some(q => q.width > 1 && hit(q))) got.overlap++
    }
    // ההמשך הרחב צמוד לטור הצר של אותו פירוש, ומתחת לגוף נשאר מרווח
    const wrap = pg.querySelector('.flow-wrap'),
      band = wrap?.nextElementSibling
    if (band?.matches('.flow-wide, .flow-pair')) {
      const top = band.getBoundingClientRect().top,
        on = new Set([...pg.querySelectorAll(':is(.flow-wide, .flow-pair) .flow-piece')].map(e => e.dataset.flowId))
      for (const side of wrap.querySelectorAll(':scope > .flow-side')) {
        const last = [...side.querySelectorAll('.flow-piece')].at(-1),
          line = [...side.querySelectorAll('.ln')].at(-1)
        if (on.has(last?.dataset.flowId) && Math.abs(top - line.getBoundingClientRect().bottom) > 2) got.apart++
      }
      const body = [...wrap.querySelectorAll(':scope > .flow-piece')].at(-1)?.getBoundingClientRect().bottom
      if (top - body < 8) got.close++
    }
    for (const ln of pg.querySelectorAll('.ln')) if (ln.scrollWidth > ln.clientWidth + 1.5) got.wide++
    got.widths = Math.max(got.widths, seen.size)
  })
  for (const [id, page] of mark) if (start.has(id) && start.get(id) !== page) got.away++
  got.widths = got.widths > 1 // הגוף מתרחב כשפירוש נגמר
  return got
}

try {
  prefs.layoutEngine = 'lines'
  prefs.bookFill = prefs.noteGaps = prefs.bookSides = 'on'
  const short = make(24, 90)
  prefs.linesSides = 'off'
  const off = await run(short, metaOf('gemara'))
  o.off = { engine: off.engine || 'book', why: off.fallback }

  prefs.linesSides = 'on'
  for (const tpl of ['gemara', 'sa'])
    for (const [name, doc] of Object.entries({ short, long: make(16, 700) })) {
      const meta = metaOf(tpl),
        reuse = {},
        r = await run(doc, meta, reuse)
      const got = (o[tpl + '-' + name] = {
        engine: r.engine,
        fallback: r.fallback,
        issues: r.issues.length,
        ...check(r)
      })
      got.crown = !!out.querySelector('.flow-crown')
      got.titles = !!out.querySelector('.flow-side-title')
      got.margin = !!out.querySelector('.flow-margin .flow-piece')
      // מילים שנוספו באמצע: כמו עימוד מהתחלה
      let pos = 1
      for (let i = 0; i < doc.childCount >> 1; i++) pos += doc.child(i).nodeSize
      const added = para({}, S.text('מילים שנוספו עכשיו ')),
        next = doc.replace(
          pos - 1,
          pos - 1,
          new (await import('prosemirror-model')).Slice(S.nodes.doc.create(null, [added]).content, 0, 0)
        ),
        again = await run(next, meta, reuse)
      got.reused = again.timing.reused > 0
      got.again = ledger(again) === ledger(await run(next, meta))
    }

  // מה שעומד בין הפירושים או בעמוד שלהם: טבלה עם ציונים, תוכן עניינים, מפתח, תמונות, והערה בתוך פירוש
  const canvas = document.createElement('canvas')
  canvas.width = 300
  canvas.height = 200
  const src = canvas.toDataURL(),
    cell = (...c) => S.nodes.table_cell.create(null, para({}, ...c)),
    row = i =>
      S.nodes.table_row.create(null, [
        cell(S.text(words(9)), ...(i % 3 ? [] : [note(i % 2 ? 's1' : 's2', 12)])),
        cell(S.text(words(3)))
      ]),
    table = () =>
      S.nodes.table.create(
        { id: newId() },
        Array.from({ length: 9 }, (_, i) => row(i))
      ),
    image = attrs => S.nodes.image.create({ id: newId(), src, width: 20, ...attrs }),
    nested = () =>
      S.nodes.note.create({ id: newId('n'), sys: rnd() < 0.5 ? 's1' : 's2' }, [
        S.text(words(60) + ' '),
        note('s3', 14),
        S.text(' ' + words(20))
      ]),
    entry = term => S.nodes.index_entry.create({ term }),
    around = align => image({ wrap: 'around', anchor: 'para', align })
  const kinds = {
    table: d => d.flatMap((n, i) => (i % 5 === 2 ? [table(), n] : [n])),
    toc: d => [S.nodes.toc.create({ id: newId() }), ...d],
    index: d => [
      ...d,
      para({}, S.text(words(9)), entry('אות'), S.text(words(3)), entry('בית')),
      S.nodes.index_block.create({ id: newId() })
    ],
    picture: d => d.flatMap((n, i) => (i % 6 === 3 ? [image({ anchor: i % 12 === 3 ? 'top' : 'bottom' }), n] : [n])),
    wrapped: d => {
      const texts = d.filter(n => n.type.name === 'paragraph' && n.content.size > 300)
      return d.flatMap(n =>
        texts.indexOf(n) % 4 === 1 ? [around(texts.indexOf(n) % 8 === 1 ? 'right' : 'left'), n] : [n]
      )
    },
    nested: d =>
      d.flatMap((n, i) => (i % 3 === 1 ? [n, para({}, S.text(words(30) + ' '), nested(), S.text(words(5)))] : [n]))
  }
  o.kinds = {}
  for (const [name, change] of Object.entries(kinds)) {
    const r = await run(S.nodes.doc.create(null, change(short.children)), metaOf('gemara')),
      { overlap, below, wide, away } = check(r)
    o.kinds[name] = [r.engine || 'book', r.fallback || '', r.issues.length, overlap, below, wide, away].join(' ')
  }
  // שתי הערות של אותו פירוש על מילה אחת, והראשונה ארוכה מעמוד: אין עמוד כמעט ריק, והשנייה מתחילה כשהראשונה נגמרת
  const crowded = S.nodes.doc.create(null, [
      para({}, S.text(words(130))),
      para({}, S.text(words(22)), note('s2', 1100), note('s1', 320), note('s2', 260), S.text(' ' + words(60))),
      ...Array.from({ length: 4 }, () => para({}, S.text(words(110))))
    ]),
    full = await run(crowded, metaOf('gemara'))
  o.crowded = {
    away: check(full).away,
    short: full.pages.slice(0, -1).filter(pg => {
      const frame = pg.querySelector('.flow-frame').getBoundingClientRect(),
        low = Math.max(...[...pg.querySelectorAll('.flow-piece')].map(e => e.getBoundingClientRect().bottom))
      return low < frame.top + frame.height * 0.75
    }).length
  }
  const goblet = S.nodes.doc.create(null, [
      ...short.children.slice(0, 4),
      para({ ending: 'goblet' }, S.text(words(90)))
    ]),
    r = await run(goblet, metaOf('gemara'))
  o.goblet = { engine: r.engine || 'book', why: r.fallback }
} finally {
  Object.assign(prefs, was)
  if (!('linesSides' in was)) delete prefs.linesSides
  measure.remove()
  out.remove()
}
return o
