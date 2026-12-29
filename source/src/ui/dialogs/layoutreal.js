// "תצוגה אמיתית" ביוצר התבניות: עימוד של טקסט במנוע של רושם לפי הטיוטה – בדיוק מה שיודפס.
// הטקסט – לדוגמה (פסקאות עם ביאור לכל מערכת שמופיעה בדף), או החיבור הפתוח.
import { el, clone, newId } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { schema } from '../../doc/schema.js'
import { setLook } from '../../doc/looks.js'
import { layoutDocument } from '../../layout/layout.js'

const BODY =
  'ועיקר הדברים כך הוא שכל העוסק בדבר צריך לדעת את טעמו ואת יסודו ואחר כך את פרטיו וכשהדברים מסודרים לפניו בסדר נכון אפשר לעיין בהם בנחת ולשוב אליהם בעת הצורך ולהבין את הקשר שבין הכלל ובין הפרטים'
const NOTE =
  'ביאור הדברים שכן מבואר בדברי הראשונים ויש להוסיף שגם בפרטים אלו ראוי להבחין בין עיקר הדין ובין אופן השימוש בו והכל לפי העניין'
const words = (text, n) => {
  const w = text.split(' ')
  return Array.from({ length: n }, (_, i) => w[i % w.length]).join(' ')
}

/** חיבור לדוגמה: כותרת ופסקאות, ובכל פסקה ביאור לכל מערכת שמשויכת למדור שמודפס */
export function sampleDoc(meta) {
  const shown = new Set(
    meta.layout.sections.filter(s => s.position !== 'hidden' && s.position !== 'end').flatMap(s => s.systems)
  )
  const systems = meta.systems.filter(s => !s.nestedOnly && shown.has(s.id))
  const blocks = [
    schema.nodes.heading.create({ id: newId(), level: 2, deco: 'lines', numbered: false }, schema.text('סימן א'))
  ]
  for (let i = 0; i < 14; i++) {
    const parts = [schema.text(words(BODY, 40 + (i % 3) * 12) + ' ')]
    for (const [k, s] of systems.entries()) {
      const len = s.role === 'side' ? 3 : s.role === 'source' ? 8 : 22 + ((i + k) % 4) * 8
      parts.push(schema.nodes.note.create({ id: newId('n'), sys: s.id }, schema.text(words(NOTE, len))))
      parts.push(schema.text(' ' + words(BODY.split(' ').reverse().join(' '), 8) + ' '))
    }
    blocks.push(schema.nodes.paragraph.create({ id: newId() }, parts))
  }
  return schema.nodes.doc.create(null, blocks)
}

const SPREAD = 2,
  ROOM = 14000 // כמה מהחיבור (באותיות) מוסרים למנוע בפעם הראשונה; אם העמודים לא התמלאו – פי שניים

/** רכיב התצוגה: update(draft) מעמד מחדש (בהשהיה קצרה); מציג שני עמודים זה מול זה עם מעבר בין העמודים.
 * בחיבור הפתוח מעמדים קודם רק את העמודים שמוצגים, ושאר החיבור מחושב אחריהם ברקע; שינוי נוסף מפסיק אותו */
export function realPreview() {
  let pages = [], // כל העמודים, אחרי שחושבו
    draw = null,
    at = 0,
    seq = 0,
    timer = null,
    own = false,
    last = null,
    lastLook = null,
    reuse = {},
    job = Promise.resolve(),
    ended = false // העמודים שמוצגים הם האחרונים
  const starts = new Map() // עמוד ימני → איפה הוא מתחיל בחיבור
  const frame = el('div', { class: 'lw-real-frame' })
  const status = el('span', { class: 'lw-real-status', role: 'status' })
  const prev = el('button', { type: 'button', class: 'btn sm', 'aria-label': 'לעמודים הקודמים' }, '‹')
  const next = el('button', { type: 'button', class: 'btn sm', 'aria-label': 'לעמודים הבאים' }, '›')
  prev.onclick = () => go(at - SPREAD)
  next.onclick = () => go(at + SPREAD)
  const docLen = docState.view?.state.doc.textContent.length || 0
  const source = el(
    'select',
    {
      'aria-label': 'איזה טקסט',
      onchange: () => {
        own = source.value === 'own'
        at = 0
        starts.clear()
        if (last) update(last, 0, lastLook)
      }
    },
    el('option', { value: 'sample' }, 'טקסט לדוגמה'),
    el('option', { value: 'own', disabled: docLen < 200 }, 'החיבור הפתוח')
  )
  const measure = el('div', { class: 'trial-measure', 'aria-hidden': 'true' })
  document.body.append(measure)
  const box = el('div', { class: 'lw-real' }, el('div', { class: 'lw-real-bar' }, source, next, status, prev), frame)

  function show(pair, style) {
    if (!pair.length) return
    if (style) {
      frame.querySelector('style')?.remove()
      frame.prepend(style.cloneNode(true))
    }
    const w = parseFloat(pair[0].style.width) || 600,
      h = parseFloat(pair[0].style.height) || 800
    const scale = Math.min(0.5, (frame.clientWidth - 16) / (2 * w + 12)) || 0.3
    const row = el('div', { class: 'lw-real-row' }, ...pair.map(p => p.cloneNode(true)))
    row.style.transform = 'scale(' + scale + ')'
    frame.querySelectorAll('.lw-real-row').forEach(r => r.remove())
    frame.append(row)
    frame.style.height = Math.ceil(h * scale) + 12 + 'px'
    const all = pages.length ? ' מתוך ' + pages.length : ended ? '' : ' · שאר החיבור מחושב…'
    status.textContent = 'עמודים ' + (at + 1) + (pair[1] ? '–' + (at + 2) : '') + all
    prev.disabled = at === 0
    next.disabled = pages.length ? at + SPREAD >= pages.length : !starts.has(at + SPREAD)
  }
  function go(i) {
    // לפני שכל החיבור חושב: מעמדים את העמודים שעוברים אליהם
    if (!pages.length) {
      if (i < 0 || (i && !starts.has(i))) return
      at = i
      return update(last, 0, lastLook)
    }
    // בזוגות, השדרה באמצע: העמוד האי־זוגי משמאל (השדרה שלו מימין) והזוגי מימין
    at = Math.max(0, Math.min(i - (i % 2), pages.length - 1 - ((pages.length - 1) % 2)))
    for (const k of [at, at + 1]) draw?.(k)
    show([pages[at], pages[at + 1]].filter(Boolean))
  }

  // הקטע של החיבור שמספיק לעמודים שמוצגים, מתחילת העמודים שלפניהם
  function rangeFor(doc, room) {
    const start = starts.get(at) || null,
      before = starts.get(at - SPREAD)
    let from = start?.top || 0,
      size = 0
    for (let i = from - 1; before && i >= before.top && size + doc.child(i).nodeSize < room / 2; i--) {
      size += doc.child(i).nodeSize
      from = i
    }
    let to = start?.top || 0
    for (size = 0; to < doc.childCount && size < room; to++) size += doc.child(to).nodeSize
    return { from, to, start, number: at, count: SPREAD }
  }
  async function shown(doc, meta, root, stale) {
    for (let room = ROOM; ; room *= 2) {
      const out = el('div'),
        range = rangeFor(doc, room),
        r = await layoutDocument(doc, meta, root, out, { stale, reuse, range, until: at + SPREAD })
      if (stale()) return
      // המנוע הקודם מעמד מההתחלה ועד העמודים שמוצגים
      if (!r.window) return show([r.els[at], r.els[at + 1]].filter(Boolean), out.querySelector('style'))
      if (r.window.short) continue
      for (const k of [...starts.keys()]) if (k > at) starts.delete(k)
      if (r.window.next) starts.set(at + SPREAD, r.window.next)
      ended = r.window.last
      return show(r.els, r.style)
    }
  }
  async function whole(doc, meta, root, stale) {
    const out = el('div'),
      start = starts.get(at),
      r = await layoutDocument(doc, meta, root, out, { stale, reuse, lazy: () => false })
    if (stale()) return
    pages = r.els
    draw = r.draw
    const now = start && r.pageOf?.(start.id, start.off)
    if (now != null && now !== false) at = now + (start.skip || 0)
    starts.clear()
    frame.querySelector('style')?.remove()
    const style = r.style || out.querySelector('style')
    if (style) frame.prepend(style.cloneNode(true))
    go(at)
    if (r.startOf) for (const k of [at - SPREAD, at]) if (k > 0) starts.set(k, r.startOf(k))
  }

  // look – המראה של הטיוטה (doc/looks.js); null – כמו בחיבור
  function update(draft, delay = 350, look = null) {
    last = draft
    lastLook = look
    clearTimeout(timer)
    const n = ++seq,
      stale = () => n !== seq || !box.isConnected
    status.textContent = 'מעמד…'
    timer = setTimeout(() => {
      // עימוד שהתיישן נפסק בהפסקה הקרובה שלו, ורק אז מתחיל הבא: שניהם מודדים באותו שטח
      job = job.then(async () => {
        if (stale()) return
        const meta = clone(docState.meta)
        meta.layout = clone(draft)
        delete meta.settings?.printLayout
        if (look) setLook(meta, look)
        const doc = own ? docState.view.state.doc : sampleDoc(meta),
          root = el('div'),
          old = [...measure.children]
        measure.append(root)
        pages = []
        draw = null
        ended = false
        try {
          if (own && (!at || starts.has(at))) await shown(doc, meta, root, stale)
          if (stale()) return
          await whole(doc, meta, root, stale)
          for (const e of old) e.remove()
        } catch (e) {
          if (n === seq && !e.stale) status.textContent = 'העימוד נכשל: ' + e.message
        }
      })
    }, delay)
  }
  const dispose = () => {
    seq++
    clearTimeout(timer)
    measure.remove()
  }
  return { el: box, update, dispose }
}
