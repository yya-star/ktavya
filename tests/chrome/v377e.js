// מנוע השורות – שאר סוגי התוכן: רשימות, ציטוט, טבלאות, תמונות, תוכן עניינים ומפתח, דף שער, כותרות צד, הערות סוף,
// הזחת שורה שנייה, אות פותחת, סיום בצורת גביע, טאבים והפניות לעמודים
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, templateLayout } = await import('ky/src/doc/model.js')
const { schema } = await import('ky/src/doc/schema.js')
const { newId } = await import('ky/src/util.js')
const S = schema.nodes,
  o = {}
const host = css => {
  const e = document.createElement('div')
  e.style.cssText = css
  document.body.append(e)
  return e
}
const measure = host('position:absolute;left:-30000px;top:0'),
  out = host('position:absolute;left:0;top:0;z-index:99999;background:#888')
let seed = 5
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const voc = 'המחבר כותב במחברת קטע לדוגמה ובשוליים מצרף הערה קצרה המבהירה את סדר הדברים (73) בְּרֵאשִׁ֖ית Word וכן'.split(' ')
const words = n => Array.from({ length: n }, () => voc[(rnd() * voc.length) | 0]).join(' '),
  t = n => schema.text(words(n)),
  times = (n, f) => Array.from({ length: n }, (_, i) => f(i))
const note = (sys, n) => S.note.create({ id: newId('n'), sys }, t(n)),
  p = (n, attrs = {}, ...more) => S.paragraph.create({ id: newId(), ...attrs }, [t(n), ...more]),
  noted = (n, attrs, sys = 's1') => p(n, attrs, note(sys, 14), schema.text(' ' + words(20))),
  li = (...c) => S.list_item.create(null, c),
  head = (text, level = 1) => S.heading.create({ id: newId(), level }, schema.text(text)),
  doc = (...c) => S.doc.create(null, c.flat(Infinity))
const canvas = document.createElement('canvas')
canvas.width = 300
canvas.height = 200
canvas.getContext('2d').fillRect(0, 0, 300, 200)
const src = canvas.toDataURL(),
  image = attrs => S.image.create({ id: newId(), src, natW: 300, natH: 200, width: 40, ...attrs })
const metaOf = change => {
  const m = newDocMeta('בדיקה')
  m.layout = templateLayout('regular', m.systems)
  change?.(m)
  return m
}
const place = (m, sys, position, more = {}) => {
  const from = m.layout.sections.find(s => s.systems.includes(sys))
  Object.assign(from, { position }, more)
}
// כל הטקסט שבעמודים; שורת הכותרת שחוזרת בהמשך של טבלה לא נספרת
const plain = pages =>
  pages
    .flatMap(x => [...x.querySelectorAll('.flow-frame,.flow-margin')])
    .map(e => {
      const c = e.cloneNode(true)
      for (const h of c.querySelectorAll('.table-cont tr:first-child')) h.remove()
      return c.textContent.replace(/\s/g, '')
    })
    .join('')
// שום שורה לא חורגת מהרוחב שלה, והתוכן לא נכנס לאזור הביאורים ולא יוצא מהעמוד
const range = document.createRange()
const clean = pages =>
  pages.every(x => {
    if (x.matches('.blank-page,.title-pg')) return true
    const f = x.querySelector('.flow-frame').getBoundingClientRect(),
      n = x.querySelector('.flow-notesbox')?.getBoundingClientRect(),
      parts = [...x.querySelectorAll('.flow-bodybox .ln,.flow-bodybox tr,.flow-bodybox figure,.flow-floats figure')],
      low = Math.max(f.top, ...parts.map(e => e.getBoundingClientRect().bottom))
    return (
      low <= (n?.top ?? f.bottom) + 1 &&
      (!n || Math.abs(n.bottom - f.bottom) < 1.5) &&
      [...x.querySelectorAll('.ln')].every(l => {
        range.selectNodeContents(l)
        return range.getBoundingClientRect().width <= l.getBoundingClientRect().width + 1
      })
    )
  })
const run = (engine, d, m) => {
  app.prefs.layoutEngine = engine
  return layoutDocument(d, m, measure, out, {})
}
/** שני המנועים על אותו חיבור; view – מה עוד לבדוק בעמודים של המנוע החדש. רשימה ארוכה מעמוד המנוע הקודם לא מעמד */
const both = async (name, d, m, view) => {
  const a = await run('book', d, m).catch(() => null),
    before = a && [a.pages.length, plain(a.pages).length]
  const b = await run('lines', d, m)
  o[name] = {
    engine: b.engine === 'lines' && !b.fallback,
    pages: before && Math.abs(before[0] - b.pages.length) <= 1,
    text: before && before[1] === plain(b.pages).length,
    clean: clean(b.pages),
    issues: b.issues.length,
    ...view?.(b.pages)
  }
}
const all = (pages, sel) => pages.flatMap(x => [...x.querySelectorAll(sel)])

const nested = S.bullet_list.create({ id: newId() }, [li(p(12)), li(p(30))]),
  short = S.ordered_list.create({ id: newId(), kind: 'decimal' }, [li(p(20), nested), li(p(40)), li(noted(20))]),
  long = S.ordered_list.create({ id: newId(), kind: 'hebrew' }, [
    ...times(6, i => li(p(40), ...(i === 1 ? [nested] : []))),
    li(p(900)),
    li(noted(20))
  ])
await both(
  'list',
  doc(
    times(6, () => noted(40)),
    long,
    S.blockquote.create({ id: newId() }, [p(90), p(30)])
  ),
  metaOf(),
  pages => ({
    labels: all(pages, 'li[data-label]')
      .map(e => e.dataset.label)
      .join(' '),
    // פסקה של רשימה ממשיכה בעמוד הבא, בלי לחזור על התווית
    cut: all(pages, '.flow-piece:not([data-from="0"]) li').some(e => !e.dataset.label),
    quote: all(pages, 'blockquote .ln').length > 5
  })
)

const cell = (head, ...c) =>
    (head ? S.table_header : S.table_cell).create(null, S.paragraph.create({ id: newId() }, c)),
  table = S.table.create(
    null,
    times(40, i =>
      S.table_row.create(
        null,
        times(3, k => cell(!i, t(3 + ((i + k) % 9)), ...(i % 6 === 2 && !k ? [note('s1', 9)] : [])))
      )
    )
  )
await both('table', doc(noted(40), table, noted(30)), metaOf(), pages => ({
  parts: all(pages, 'table').length > 1,
  heads: all(pages, 'table').every(e => e.querySelector('tr').firstElementChild.tagName === 'TH'),
  starts: pages.every(x =>
    [...x.querySelectorAll('table .nmark')].every(k =>
      x.querySelector('.flow-notesbox [data-flow-id="' + k.dataset.nid + '"]')
    )
  )
}))

await both(
  'images',
  doc(
    times(2, () => noted(40)),
    image({ caption: 'כיתוב' }),
    noted(50),
    image({ anchor: 'top' }),
    times(3, () => noted(50)),
    image({ anchor: 'bottom' }),
    image({ wrap: 'around' }),
    noted(70),
    times(3, () => noted(50))
  ),
  metaOf(),
  pages => ({
    top: all(pages, '.flow-floats.top figure').length,
    bottom: all(pages, '.flow-floats.bottom figure').length,
    around: all(pages, '.has-float').every(e => {
      const f = e.querySelector('figure').getBoundingClientRect(),
        r = e.querySelector('.ln')
      range.selectNodeContents(r)
      return range.getBoundingClientRect().right <= f.left + 1 && e.getBoundingClientRect().bottom >= f.bottom - 1
    })
  })
)

const target = noted(20),
  parts = doc(
    S.title_page.create({ id: newId() }, [p(3)]),
    S.toc.create({ id: newId() }),
    times(8, i => [
      head('פרק ' + (i + 1)),
      S.paragraph.create({ id: newId() }, [
        t(30),
        S.index_entry.create({ term: 'ערך ' + i }),
        schema.text(' '),
        S.xref.create({ to: target.attrs.id, show: 'page' }),
        schema.text(' ' + words(60))
      ])
    ]),
    target,
    S.index_block.create({ id: newId(), cols: 2 })
  )
await both('refs', parts, metaOf(), pages => ({
  title: pages[0].classList.contains('title-pg'),
  toc: all(pages, '.tocp').every(e => e.textContent && e.textContent !== '000'),
  xref: new Set(all(pages, '.xref').map(e => e.textContent)).size,
  index: all(pages, '.ix-term').length,
  columns: all(pages, '.ln-cols')[0]?.children.length
}))

const sided = times(12, i => p(40, {}, note('s1', 12), t(20), note('s2', 2 + (i % 4) * 5), t(12)))
await both(
  'side',
  doc(sided),
  metaOf(m => place(m, 's2', 'margin')),
  pages => ({
    notes: all(pages, '.flow-margin .side-note').length,
    // מול השורה של הציון, ובלי חפיפה
    near: pages.every(x =>
      [...x.querySelectorAll('.flow-margin .margin-group')].every(g => {
        const box = g.firstElementChild.getBoundingClientRect(),
          mark = x.querySelector('.nmark[data-nid="' + g.querySelector('[data-nid]').dataset.nid + '"]')
        return Math.abs(mark.closest('.ln').getBoundingClientRect().top - box.top) < 60
      })
    )
  })
)
// יותר כותרות צד ממה שנכנס בעמוד: ממשיכות בעמוד הבא
const many = await run(
  'lines',
  doc(times(3, () => S.paragraph.create({ id: newId() }, times(9, () => [t(4), note('s2', 25)]).flat()))),
  metaOf(m => place(m, 's2', 'margin'))
)
o.sideMany = many.pages.length > 1 && !many.fallback && all(many.pages, '.side-note').length >= 27
await both(
  'end',
  doc(sided),
  metaOf(m => place(m, 's2', 'end')),
  pages => ({ notes: all(pages, '.flow-end').length >= 12 })
)
await both(
  'inline',
  doc(sided),
  metaOf(m => place(m, 's2', 'inline')),
  pages => ({ notes: new Set(all(pages, '.inl-note').map(e => e.dataset.nid)).size })
)

const shaped = (n, attrs) => times(n, () => noted(45, attrs))
await both(
  'shapes',
  doc(
    shaped(3, { indent2: true }),
    shaped(2, { dropcap: true }),
    shaped(3, { ending: 'goblet' }),
    S.paragraph.create({ id: newId(), tabs: '120:end:dot' }, schema.text('ערך\t25')),
    shaped(3)
  ),
  metaOf(m => place(m, 's1', 'bottom', { indent2: true })),
  pages => ({
    // השורה השנייה מתחילה מתחת למילה השנייה של הראשונה
    second: all(pages, '.flow-piece:not(.runin)')
      .filter(e => e.querySelectorAll('.ln').length > 1 && e.querySelectorAll('.ln')[1].style.paddingInlineStart)
      .slice(0, 3)
      .every(e => {
        const [a, b] = e.querySelectorAll('.ln'),
          n = a.firstChild,
          at = n.data?.indexOf(' ') + 1
        if (!at) return true
        range.setStart(n, at)
        range.setEnd(n, at + 1)
        const x = range.getBoundingClientRect().right
        range.selectNodeContents(b)
        return Math.abs(range.getBoundingClientRect().right - x) < 1.5
      }),
    seconds: all(pages, '.ln:nth-child(2)[style*="padding"]').length,
    caps: all(pages, '.ln-cap').length,
    tab: all(pages, '.tabch.last')[0]?.getBoundingClientRect().width > 100
  })
)

await both(
  'columns',
  doc(sided, short, table, image({ anchor: 'top' }), shaped(4, { indent2: true })),
  metaOf(m => (m.layout.body.columns = 2))
)
await both('mb', doc(sided, short, image({ anchor: 'bottom' }), table, shaped(2)), newDocMeta('בדיקה'))
app.prefs.layoutEngine = 'book'
measure.remove()
out.remove()
return o
