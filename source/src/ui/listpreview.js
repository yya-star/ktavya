// @ts-check
// דוגמאות של רשימות לגלריות ולחלונות: שורות קצרות עם תווית, או רשימה אמיתית כמו שהיא נראית בחיבור
import { DOMSerializer } from 'prosemirror-model'
import { schema } from '../doc/schema.js'
import { cleanLevels, labelText } from '../doc/listformat.js'
import { dressItem, flips, listLabels } from '../doc/listlabels.js'
import { el } from '../util.js'

/** @typedef {import('../doc/listformat.js').ListLevel} ListLevel */

/** שורות של תווית וקו במקום הטקסט. rows – הרמה של כל שורה @param {ListLevel[]} levels @param {number[]} rows */
export function listThumb(levels, rows) {
  /** @type {(number | undefined)[]} */
  const counts = []
  return el(
    'span',
    { class: 'list-thumb', 'aria-hidden': 'true' },
    ...rows.map(l => {
      counts[l] = (counts[l] || 0) + 1
      counts.length = l + 1
      return el(
        'span',
        { class: 'lt-row', style: '--lt-level:' + l },
        el('b', { dir: 'rtl', class: flips(levels[l]) ? 'flip' : null }, labelText(levels, l, counts)),
        el('i', {})
      )
    })
  )
}

const { doc, paragraph, list_item: item, ordered_list: list } = schema.nodes
const line = text => paragraph.create(null, schema.text(text))

/** רשימה אמיתית: רמה בתוך רמה, עד depth. count – כמה פריטים ברמה האחרונה
 * @param {ListLevel[]} levels @param {number} depth @param {{ count?: number }} [opts] */
export function listSample(levels, depth, { count = 2 } = {}) {
  // עותק: השדות של החלון משנים את הרשימה עצמה
  const looks = cleanLevels([...levels])
  const build = l => {
    const last = l === depth,
      items = Array.from({ length: last ? count : 1 }, (_, i) =>
        item.create(null, [
          line(i ? 'פריט נוסף' : 'טקסט לדוגמה שממשיך לשורה הבאה, כדי לראות איפה היא מתחילה'),
          ...(last ? [] : [build(l + 1)])
        ])
      )
    return list.create({ levels: l ? null : looks, order: l ? 1 : (looks[0].start ?? 1) }, items)
  }
  const sample = doc.create(null, build(0)),
    box = el('div', { class: 'ky-doc list-sample', dir: 'rtl' }),
    items = listLabels(sample)
  box.append(DOMSerializer.fromSchema(schema).serializeFragment(sample.content))
  box.querySelectorAll('li').forEach((li, i) => dressItem(li, items[i]))
  return box
}
