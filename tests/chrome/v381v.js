// פריסת הטקסט לגובה העמוד (layout.body.vAlign) ופתיחת פרק נמוך: מיקומים שנמדדים בעמוד, וכל הטקסט פעם אחת
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { newId, MM } = await import('ky/src/util.js')
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#888')
const { prefs } = app,
  was = { ...prefs },
  o = {}
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
await new Promise(r => setTimeout(r, 300))

let count = 0
const text = n => S.text(Array.from({ length: n }, () => 'מילה' + ++count).join(' ') + ' ')
const para = (...c) => S.nodes.paragraph.create({ id: newId() }, c)
const note = n => S.nodes.note.create({ id: newId('n'), sys: 's1' }, text(n))
const head = (level, name, attrs = {}) => S.nodes.heading.create({ id: newId(), level, ...attrs }, S.text(name))
const brk = () => S.nodes.page_break.create()
const make = notes => {
  count = 0
  return S.nodes.doc.create(null, [
    head(1, 'ראשון'),
    ...Array.from({ length: 16 }, (_, i) => para(text(40 + ((i * 17) % 50)), ...(notes && i % 2 ? [note(20)] : []))),
    head(1, 'באמצע'),
    para(text(30)),
    brk(),
    head(1, 'פותח'),
    para(text(60))
  ])
}
const metaOf = (body = {}, chapter = null) => {
  const meta = newDocMeta('בדיקה')
  meta.layout = templateLayout('regular', meta.systems)
  Object.assign(meta.layout.body, body)
  if (chapter) meta.layout.chapterStart = chapter
  return meta
}
const range = document.createRange()
const run = async (doc, meta) => {
  const r = await layoutDocument(doc, meta, measure, out, { reuse: {} })
  const pages = r.pages.map(pg => {
    const frame = pg.querySelector('.flow-frame').getBoundingClientRect(),
      body = pg.querySelector('.flow-bodybox'),
      notes = pg.querySelector('.flow-notesbox')?.getBoundingClientRect()
    range.selectNodeContents(body)
    const rects = [...range.getClientRects()].filter(q => q.width > 1 && q.height > 1),
      top = Math.min(...rects.map(q => q.top)),
      bottom = Math.max(...rects.map(q => q.bottom))
    return {
      above: top - frame.top,
      below: (notes ? notes.top : frame.bottom) - bottom,
      over: Math.max(bottom, notes?.bottom || 0) - frame.bottom,
      text: body.textContent
    }
  })
  const words = [
    ...pages
      .map(p => p.text)
      .join(' ')
      .matchAll(/מילה(\d+)/g)
  ].map(m => +m[1])
  return { r, pages, once: new Set(words).size === words.length, words: words.length }
}
const near = (a, b, d) => Math.abs(a - b) <= d

try {
  Object.assign(prefs, { layoutEngine: 'lines', bookFill: 'on' })
  for (const notes of [false, true]) {
    const doc = make(notes),
      plain = await run(doc, metaOf()),
      got = (o[notes ? 'notes' : 'plain'] = { pages: plain.pages.length })
    for (const vAlign of ['top', 'center', 'bottom', 'justify']) {
      const x = await run(doc, metaOf({ vAlign })),
        full = x.pages[0],
        last = x.pages.at(-1)
      got[vAlign] = {
        engine: x.r.engine,
        words: x.words === plain.words && x.once,
        fits: x.pages.every(p => p.over < 3), // תיבת האותיות גדולה מעט מהשורה
        // בעמוד מלא ובעמוד קצר: מה שמעל הטקסט ומה שמתחתיו
        last: near(last.above, last.below, 14) ? 'middle' : last.above > last.below ? 'low' : 'high',
        full: near(full.below, plain.pages[0].below, 1) ? 'same' : full.below < 12 ? 'filled' : 'open'
      }
    }
    // כל הרווח בין הפסקאות, או כולו בין השורות: העמוד מתמלא בשני המקרים, והשורות זזות רק בשני
    const gapIn = async part => {
      await run(doc, metaOf({ vAlign: 'justify', ...part }))
      const lines = [...out.querySelectorAll('.page')[0].querySelectorAll('.flow-piece p')]
        .find(p => p.querySelectorAll('.ln').length > 2)
        .querySelectorAll('.ln')
      return lines[1].getBoundingClientRect().top - lines[0].getBoundingClientRect().top
    }
    const paras = await gapIn({ vLines: 0, vParas: 100 }),
      lines = await gapIn({ vLines: 100, vParas: 0 })
    got.parts = lines >= paras
  }

  // פתיחה נמוכה, בשני המנועים: הראשונה וזו שאחרי מעבר עמוד – כן; כותרת באמצע העמוד – לא
  for (const engine of ['lines', 'book']) {
    prefs.layoutEngine = engine
    const doc = make(false),
      at = async meta => {
        await run(doc, meta)
        return Object.fromEntries(
          ['ראשון', 'באמצע', 'פותח'].map(name => {
            const h = [...out.querySelectorAll('h1')].find(x => x.textContent.includes(name)),
              prev = h.closest('.flow-piece').previousElementSibling,
              edge = prev ? prev.getBoundingClientRect().bottom : h.closest('.flow-frame').getBoundingClientRect().top
            return [name, h.getBoundingClientRect().top - edge]
          })
        )
      }
    const base = await at(metaOf()),
      low = await at(metaOf({}, { mode: 'none', level: 1, drop: 40 }))
    const own = metaOf({}, { mode: 'none', level: 1, drop: 40 })
    own.styles.heading[1].dropTop = 60
    const styled = await at(own)
    o['drop-' + engine] = {
      first: near(low['ראשון'], 40 * MM, 1.5),
      opens: near(low['פותח'], 40 * MM, 1.5),
      middle: near(low['באמצע'], base['באמצע'], 4),
      style: near(styled['ראשון'], 60 * MM, 1.5)
    }
  }
} finally {
  Object.assign(prefs, was)
  measure.remove()
  out.remove()
}
return o
