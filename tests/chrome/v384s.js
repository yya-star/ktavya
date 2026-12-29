// כיווץ רווחים (spaceShrink) במנוע השורות: עוד מילה נכנסת בשורה מיושרת, גם בביאורים ברצף, בלי לחרוג מהטור,
// בלי רווח קטן מ־80% ובלי לאבד טקסט, ועימוד חוזר כמו עימוד מהתחלה
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { PREF_DEFAULTS, checkPrefs } = await import('ky/src/io/storage.js')
const div = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = div('position:absolute;left:-30000px;top:0'),
  out = div('position:absolute;left:0;top:0;z-index:99999;background:#888')
const { prefs } = app,
  was = { ...prefs }
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
await new Promise(r => setTimeout(r, 300))
let seed = 5,
  ids = 0
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc =
  'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר־הדברים (73) בְּרֵאשִׁ֖ית Word 12-34 א\u00a0ב'.split(
    ' '
  )
const words = n => Array.from({ length: Math.ceil(n) }, () => voc[(rnd() * voc.length) | 0]).join(' ')
const id = () => 'f' + ++ids
const looks = [[], ['strong'], [], ['spaced'], []]
const text = (n, i = 0) =>
  S.text(
    words(n) + ' ',
    looks[i % 5].filter(m => S.marks[m]).map(m => S.marks[m].create())
  )
const doc = S.nodes.doc.create(
  null,
  Array.from({ length: 60 }, (_, i) => {
    const c = []
    for (let k = 0; k < 2 + (i % 4); k++) {
      c.push(text(5 + rnd() * 30, i + k))
      if (rnd() < 0.5)
        c.push(S.nodes.note.create({ id: id(), sys: ['s1', 's2', 's4'][(rnd() * 3) | 0] }, text(8 + rnd() * 50)))
    }
    return i % 12
      ? S.nodes.paragraph.create(
          { id: id(), dropcap: i % 10 === 3 ? 2 : null, track: { 4: 20, 5: -15 }[i % 11] ?? null },
          c
        )
      : S.nodes.heading.create({ id: id(), level: 2 }, S.text('פרק ' + i))
  })
)
const metaOf = (tpl, change) => {
  const meta = newDocMeta('ב')
  meta.layout = templateLayout(tpl, meta.systems)
  change?.(meta)
  return meta
}
const run = (mode, meta, reuse = {}, d = doc) => {
  Object.assign(prefs, { layoutEngine: 'lines', spaceShrink: mode })
  out.replaceChildren() // הסגנונות של העמודים הקודמים היו גוברים על אלה של המדידה
  return layoutDocument(d, meta, measure, out, { reuse })
}
const html = r => r.pages.map(p => p.outerHTML).join('')
const range = document.createRange(),
  ctx = document.createElement('canvas').getContext('2d')
const check = r => {
  const got = { lines: 0, squeezed: 0, wide: 0, tight: 0, run: 0, loose: 0 }
  for (const ln of r.pages.flatMap(p => [...p.querySelectorAll('.ln')])) {
    const run = ln.classList.contains('run')
    if (run && ln.querySelector('.runin > [style*="word-spacing"]')) got.run++
    got.lines++
    const box = ln.getBoundingClientRect(),
      cs = getComputedStyle(ln)
    range.selectNodeContents(ln)
    const ink = [...range.getClientRects()].filter(b => b.width)
    if (ink.some(b => b.left < box.left - 0.5 || b.right > box.right + 0.5)) got.wide++
    const base = run ? 0 : parseFloat(getComputedStyle(ln.parentElement).wordSpacing) || 0
    let sum = 0,
      count = 0
    const walk = document.createTreeWalker(ln, 4)
    for (let n; (n = walk.nextNode());) {
      const ps = getComputedStyle(n.parentElement)
      ctx.font = `${ps.fontStyle} ${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily}`
      const full = ctx.measureText(' ').width + (parseFloat(ps.letterSpacing) || 0) + base
      for (let i = 0; i < n.data.length; i++) {
        if (n.data[i] !== ' ') continue
        range.setStart(n, i)
        range.setEnd(n, i + 1)
        const w = range.getBoundingClientRect().width
        if (!w) continue
        if (w < full * 0.8 - 0.05) got.tight++
        sum += w / full
        count++
      }
    }
    if (ln.style.wordSpacing) got.squeezed++
    if (count > 1 && cs.textAlignLast === 'justify' && sum / count > 2) got.loose++
  }
  return got
}
const o = {
  off: PREF_DEFAULTS.spaceShrink,
  badValue: checkPrefs({ spaceShrink: 'x' }).prefs.spaceShrink
}
const solo = m => m.layout.sections.forEach(s => (s.runIn = false)),
  cases = {
    regular: metaOf('regular', solo),
    cols: metaOf('regular', m => (solo(m), (m.layout.body.columns = 2))),
    second: metaOf('regular', m => (solo(m), (m.styles.para.body.indent2 = true))),
    right: metaOf('regular', m => (solo(m), (m.styles.para.body.align = 'right'))),
    mb: metaOf('mb'),
    sa: metaOf('sa'),
    gemara: metaOf('gemara')
  }
for (const [name, meta] of Object.entries(cases)) {
  const a = await run('off', meta),
    before = check(a),
    ledger = JSON.stringify(a.ledger.map(e => e.id ?? e)).length
  const reuse = {},
    b = await run('on', meta, reuse),
    after = check(b),
    clean = html(b)
  // שינוי בפסקה אחת וחזרה ממנו, באותו זיכרון
  const edited = doc.copy(doc.content.replaceChild(0, S.nodes.paragraph.create({ id: 'x' }, S.text(words(70)))))
  await run('on', meta, reuse, edited)
  const back = html(await run('on', meta, reuse))
  o[name] = {
    engine: [a.engine, b.engine],
    offSqueezed: before.squeezed,
    squeezed: after.squeezed > 0,
    // בתבניות עם זוג או טורי צד ביאורים עוברים בין רוחב מלא לחצי, ולכן מספר השורות יכול גם לעלות
    ...(meta.layout.template === 'regular' && {
      fewerLines: after.lines <= before.lines,
      // כשהגוף מיושר לימין נספרים רק הביאורים, ושורה אחת שעברה מקום כבר משנה את הספירה
      ...(name !== 'right' && { looser: after.loose > before.loose })
    }),
    wide: [before.wide, after.wide],
    tight: after.tight,
    run: [before.run, after.run > 0],
    issues: b.issues.length - a.issues.length,
    kept: ledger > 0 && back === clean
  }
  if (window.V) o[name].raw = [before, after]
}
for (const k of ['layoutEngine', 'spaceShrink']) k in was ? (prefs[k] = was[k]) : delete prefs[k]
measure.remove()
out.remove()
return o
