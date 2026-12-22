// "תצוגה אמיתית" ביוצר התבניות: עימוד של טקסט במנוע של רושם לפי הטיוטה – בדיוק מה שיודפס.
// הטקסט – לדוגמה (פסקאות עם ביאור לכל מערכת שמופיעה בדף), או החיבור הפתוח.
import { el, clone, newId } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { schema } from '../../doc/schema.js'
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

/** רכיב התצוגה: update(draft) מעמד מחדש (בהשהיה קצרה); מציג שני עמודים זה מול זה עם מעבר בין העמודים */
export function realPreview() {
  let pages = [],
    at = 0,
    seq = 0,
    timer = null,
    own = false,
    last = null
  const frame = el('div', { class: 'lw-real-frame' })
  const status = el('span', { class: 'lw-real-status', role: 'status' })
  const prev = el('button', { type: 'button', class: 'btn sm', onclick: () => go(at - 2) }, '‹')
  const next = el('button', { type: 'button', class: 'btn sm', onclick: () => go(at + 2) }, '›')
  const docLen = docState.view?.state.doc.textContent.length || 0
  const source = el(
    'select',
    {
      'aria-label': 'איזה טקסט',
      onchange: () => {
        own = source.value === 'own'
        if (last) update(last, 0)
      }
    },
    el('option', { value: 'sample' }, 'טקסט לדוגמה'),
    el('option', { value: 'own', disabled: docLen < 200 }, 'החיבור הפתוח')
  )
  const measure = el('div', { class: 'trial-measure', 'aria-hidden': 'true' })
  document.body.append(measure)
  const box = el('div', { class: 'lw-real' }, el('div', { class: 'lw-real-bar' }, source, next, status, prev), frame)

  function go(i) {
    if (!pages.length) return
    // בזוגות, השדרה באמצע: העמוד האי־זוגי משמאל (השדרה שלו מימין) והזוגי מימין
    at = Math.max(0, Math.min(i - (i % 2), pages.length - 1 - ((pages.length - 1) % 2)))
    const pair = [pages[at], pages[at + 1]].filter(Boolean)
    const w = parseFloat(pages[0].style.width) || 600,
      h = parseFloat(pages[0].style.height) || 800
    const scale = Math.min(0.5, (frame.clientWidth - 16) / (2 * w + 12)) || 0.3
    const row = el('div', { class: 'lw-real-row' }, ...pair.map(p => p.cloneNode(true)))
    row.style.transform = 'scale(' + scale + ')'
    frame.querySelectorAll('.lw-real-row').forEach(r => r.remove())
    frame.append(row)
    frame.style.height = Math.ceil(h * scale) + 12 + 'px'
    status.textContent = 'עמודים ' + (at + 1) + (pages[at + 1] ? '–' + (at + 2) : '') + ' מתוך ' + pages.length
    prev.disabled = at === 0
    next.disabled = at + 2 >= pages.length
  }

  function update(draft, delay = 350) {
    last = draft
    clearTimeout(timer)
    const n = ++seq
    status.textContent = 'מעמד…'
    timer = setTimeout(async () => {
      const meta = clone(docState.meta)
      meta.layout = clone(draft)
      delete meta.settings?.printLayout
      const doc = own ? docState.view.state.doc : sampleDoc(meta)
      const local = el('div'),
        out = el('div')
      measure.append(local)
      try {
        const r = await layoutDocument(doc, meta, local, out)
        if (n !== seq || !box.isConnected) return
        frame.querySelector('style')?.remove()
        const style = out.querySelector('style')
        if (style) frame.prepend(style)
        pages = r.els
        go(at)
      } catch (e) {
        if (n === seq) status.textContent = 'העימוד נכשל: ' + e.message
      } finally {
        local.remove()
      }
    }, delay)
  }
  const dispose = () => measure.remove()
  return { el: box, update, dispose }
}
