// @ts-check
// חלונית "מראי מקומות": הפסוקים, הדפים והסימנים שכתובים בחיבור ובהערות, לפי סדר הספרים. לחיצה עוברת למקום
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { TextScanner } from '../../editor/textops.js'
import { collectSources } from '../../shared/sourcerefs.js'
import { el } from '../../util.js'
import { toast } from '../dom.js'
import { goToRange } from './commentgo.js'

/** @param {import('prosemirror-model').Node} doc */
export function sourcesOf(doc) {
  // מה שנמחק במעקב אחר שינויים כבר אינו כתוב
  const first = s => s.posMap.find(p => p >= 0),
    segments = TextScanner.segments(doc, true)
      .filter(s => s.text.trim() && first(s) != null)
      .sort((a, b) => first(a) - first(b)),
    del = schema.marks.del
  return collectSources(segments.map(s => s.text))
    .map(book => ({
      ...book,
      places: book.places
        .map(({ place, at }) => ({
          place,
          at: at
            .map(x => ({ from: segments[x.text].posMap[x.from], to: segments[x.text].posMap[x.to - 1] + 1 }))
            .filter(x => !doc.rangeHasMark(x.from, x.to, del))
        }))
        .filter(p => p.at.length)
    }))
    .filter(book => book.places.length)
}

/** @param {HTMLElement} tools @param {HTMLElement} body */
export function renderSourceList(tools, body) {
  const books = sourcesOf(docState.view.state.doc),
    times = at => (at.length > 1 ? ` ×${at.length}` : '')
  tools.style.display = books.length ? '' : 'none'
  if (!books.length)
    return body.append(
      el(
        'div',
        { class: 'ol-empty' },
        'כאן יופיעו מראי המקומות שכתובים בחיבור במפורש, למשל "בראשית א, ב", "ברכות ב ע״א" או "או״ח סימן א". לחיצה עוברת אליהם.'
      )
    )
  tools.append(
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        onclick: () => {
          const text = books
            .map(b => [b.name, ...b.places.map(p => '\t' + p.place + times(p.at))].join('\n'))
            .join('\n')
          navigator.clipboard?.writeText(text).then(
            () => toast('הרשימה הועתקה'),
            () => toast('ההעתקה לא הצליחה')
          )
        }
      },
      'העתקת הרשימה'
    )
  )
  const place = ({ place, at }) => {
    let next = 0
    return el(
      'button',
      {
        type: 'button',
        class: 'src-place',
        title: at.length > 1 ? 'כל לחיצה עוברת למקום הבא' : 'מעבר למקום בחיבור',
        onmousedown: e => e.preventDefault(),
        onclick: () => {
          const { from, to } = at[next++ % at.length]
          // הרשימה מתעדכנת רגע אחרי הכתיבה
          if (to <= docState.view.state.doc.content.size) goToRange(from, to)
        }
      },
      place,
      at.length > 1 ? el('small', {}, times(at)) : null
    )
  }
  let kind = ''
  for (const b of books) {
    if (b.kind !== kind) body.append(el('div', { class: 'src-kind' }, (kind = b.kind)))
    body.append(el('div', { class: 'src-book' }, el('b', {}, b.name), el('div', {}, ...b.places.map(place))))
  }
}
