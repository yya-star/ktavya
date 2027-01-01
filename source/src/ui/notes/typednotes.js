// @ts-check
// החלון "סימנים ורשימה ← הערות": מראה מה הותאם, מה כדאי לבדוק ומה נשאר כמו שהוא, ורק אז מחליף
import { docState } from '../../ctx/doc.js'
import { shownSystems } from '../../doc/notetypes.js'
import { typedNotes, typedToNotes } from '../../editor/notes/typed.js'
import { el } from '../../util.js'
import { WORD_SYSTEMS } from '../../word/wordmode.js'
import { dialog, toast } from '../dom.js'

const SHOWN = 3, // דוגמאות של מה שהותאם
  AROUND = 30 // תווים מכל צד של הסימן

export function typedNotesDialog() {
  const found = typedNotes()
  if (!found?.pairs.length) return toast('לא נמצאה רשימה של הערות שמתאימה לסימנים בטקסט, כמו (א) או [1]')
  const { blocks, items, marks, pairs, blocked } = found,
    types = shownSystems(docState.meta).filter(s => !docState.meta.word || WORD_SYSTEMS.has(s.id)),
    type = /** @type {HTMLSelectElement} */ (el('select', { 'aria-label': 'סוג ההערה' })),
    /** @type {Set<any>} */
    skipped = new Set(),
    status = el('div', { role: 'status' })
  for (const s of types) type.append(el('option', { value: s.id }, s.name))

  const clean = text => text.replace(/\ufffc/g, '').replace(/\s+/g, ' '),
    content = item => clean(blocks[item.index].text.slice(item.from, item.from + 90)),
    // הסימן מודגש, כי לידו יכול לעמוד עוד סימן כזה
    place = ({ sign, index, from, to }) => {
      const { text } = blocks[index]
      return [
        clean(text.slice(Math.max(0, from - AROUND), from)),
        el('b', {}, sign),
        clean(text.slice(to, to + AROUND))
      ]
    },
    row = (sign, text, more) =>
      el('div', { class: 'typed-row' }, el('b', {}, sign), el('span', { class: 'q' }, ...[text].flat()), more),
    why = text => el('span', { class: 'hint' }, text),
    part = (title, rows) => (rows.length ? [el('b', {}, title), el('div', { class: 'typed-rows' }, ...rows)] : [])

  const used = new Set([...pairs, ...blocked].flatMap(p => [p.item, p.mark])),
    left = [
      ...blocked.map(p => row(p.item.sign, content(p.item), why('בהערה יש הערה פנימית'))),
      ...items.filter(x => !used.has(x)).map(x => row(x.sign, content(x), why('הערה בלי סימן בטקסט'))),
      ...marks.filter(x => !used.has(x)).map(x => row(x.sign, place(x), why('סימן בלי הערה ברשימה')))
    ]
  // כשיש כמה סימנים כאלה, המקום שנבחר מוצג, ואפשר לוותר עליו
  const unsure = pairs
    .filter(p => p.unsure)
    .map(p => {
      const box = el('input', { type: 'checkbox', checked: true, 'aria-label': 'להפוך להערה: ' + p.mark.sign })
      box.addEventListener('change', () => {
        if (/** @type {HTMLInputElement} */ (box).checked) skipped.delete(p)
        else skipped.add(p)
        refresh()
      })
      return el(
        'label',
        { class: 'typed-row' },
        box,
        el('b', {}, p.mark.sign),
        el('span', { class: 'q' }, ...place(p.mark))
      )
    })
  const chosen = () => pairs.filter(p => !skipped.has(p))
  /** @type {any} */
  let go = null
  const refresh = () => {
    status.textContent = `${chosen().length} הערות יעברו למקום הסימן שלהן. לדוגמה:`
    if (go) go.disabled = !chosen().length
  }
  refresh()
  dialog({
    title: 'סימנים ורשימה ← הערות',
    body: el(
      'div',
      { class: 'brackets-dlg typed-dlg' },
      el(
        'p',
        { class: 'hint' },
        'סימנים כמו (א) בטקסט הופכים להערות, והפסקאות של הרשימה עוברות לתוכן. מה שלא הותאם נשאר כמו שהוא.'
      ),
      el('label', { class: 'br-row' }, el('span', { class: 'l' }, 'סוג ההערה'), type),
      status,
      el('div', { class: 'typed-rows' }, ...pairs.slice(0, SHOWN).map(p => row(p.mark.sign, content(p.item)))),
      ...part('כדאי לבדוק', unsure),
      ...part('יישארו כמו שהם', left)
    ),
    buttons: [
      {
        label: 'המרה',
        cls: 'pri',
        click: close => {
          const n = typedToNotes(found, chosen(), type.value)
          close()
          toast(n ? `${n} סימנים הפכו להערות (Ctrl+Z מבטל)` : 'החיבור השתנה. צריך לפתוח את החלון שוב')
        }
      },
      { label: 'ביטול' }
    ]
  })
  go = document.querySelector('.dlg-back:last-of-type .dlg-foot .pri')
}
