// @ts-check
// החלון "סגנון ← הערות": לכל סגנון בוחרים אם הוא נשאר בטקסט או לאיזה סוג הערה הוא עובר, ורואים איפה כל הערה תעמוד
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { addNoteType } from '../../doc/notetypes.js'
import { planOf, styledBlocks, styledToNotes, stylesIn } from '../../editor/notes/styled.js'
import { el } from '../../util.js'
import { dialog, toast } from '../dom.js'
import { noteTypes } from './convertnotes.js'

const SHOWN = 60, // שורות לבדיקה; יותר מזה לא קוראים בחלון
  NEW = '+' // סוג חדש בשם הסגנון
const JOIN = [
  ['each', 'כל פסקה היא הערה'],
  ['own', 'פסקה בלי סימן ובלי דיבור המתחיל ממשיכה את הקודמת'],
  ['run', 'פסקאות רצופות הן הערה אחת']
]
const clean = text => text.replace(/\ufffc/g, '').replace(/\s+/g, ' ')

export function styledNotesDialog() {
  const found = styledBlocks(),
    styles = stylesIn(found)
  if (styles.length < 2) return toast('כל החיבור באותו סגנון. נותנים קודם סגנון משלו לפסקאות או למילים של הפירוש')
  const systems = noteTypes(),
    /** @type {Map<string, string>} */
    types = new Map(),
    status = el('div', { role: 'status' }),
    lists = el('div'),
    drop = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', onchange: () => refresh() })),
    dropRow = el('label', { class: 'chk' }, drop, 'להשאיר בטקסט את מה שלא נמצא לו מקום'),
    join = /** @type {HTMLSelectElement} */ (el('select', { 'aria-label': 'פסקאות רצופות', onchange: () => refresh() }))
  for (const [value, name] of JOIN) join.append(el('option', { value }, name))

  const used = new Set()
  const typeOf = name => {
    const own = systems.find(s => s.name === name) || systems.find(s => !used.has(s.id)) || systems[0]
    used.add(own.id)
    return own.id
  }
  const rows = styles.map(({ key, name, paras, spans, sample, likely }) => {
    const select = /** @type {HTMLSelectElement} */ (
      el('select', { 'aria-label': 'מה נעשה עם הסגנון ' + name }, el('option', { value: '' }, 'נשאר בטקסט'))
    )
    for (const s of systems) select.append(el('option', { value: s.id }, s.name))
    if (!docState.meta.word) select.append(el('option', { value: NEW }, 'סוג חדש בשם הזה'))
    if (likely) types.set(key, (select.value = typeOf(name)))
    select.onchange = () => {
      if (select.value) types.set(key, select.value)
      else types.delete(key)
      refresh()
    }
    const count = [paras && `${paras} פסקאות`, spans && `${spans} קטעים בשורה`]
      .filter(Boolean)
      .map(text => el('span', { class: 'hint' }, text))
    return el(
      'div',
      { class: 'typed-row styled-row' },
      el('b', { translate: 'no' }, name),
      ...count,
      el('span', { class: 'q', translate: 'no' }, clean(sample)),
      select
    )
  })

  const row = (x, why) =>
      el(
        'div',
        { class: 'typed-row' },
        el('span', { class: 'q', translate: 'no' }, clean(found.blocks[x.index].text.slice(0, 90))),
        el('span', { class: 'hint' }, why)
      ),
    part = (title, list, why) =>
      list.length
        ? [
            el('b', {}, title),
            el('div', { class: 'typed-rows' }, ...list.slice(0, SHOWN).map(x => row(x, why))),
            ...(list.length > SHOWN ? [el('div', { class: 'hint' }, `ועוד ${list.length - SHOWN}`)] : [])
          ]
        : []
  /** @type {any} */
  let go = null
  /** @type {any} */
  let plan = null
  function refresh() {
    const all = planOf(found, types, join.value),
      of = how => all.notes.filter(x => x.how === how),
      lost = of('end'),
      inline = all.inline.filter(x => !x.bad)
    plan = drop.checked ? { ...all, notes: all.notes.filter(x => x.how !== 'end') } : all
    const n = plan.notes.length + inline.length,
      counts = [
        [of('sign').length, 'במקום הסימן שבטקסט'],
        [of('words').length, 'אחרי הדיבור המתחיל'],
        [inline.length, 'במקום המילים עצמן'],
        [drop.checked ? 0 : lost.length, 'בסוף הפסקה']
      ]
        .filter(([k]) => k)
        .map(([k, text]) => `${k} ${text}`)
    // כל חלק לבדו, כדי שהתרגום ימצא אותו
    status.replaceChildren(
      ...(n ? [`${n} הערות`, ...counts] : ['בחרו סוג הערה לסגנון שהוא פירוש']).flatMap((text, i) => [
        i ? ' · ' : '',
        el('span', {}, text)
      ])
    )
    lists.replaceChildren(
      ...part(
        drop.checked ? 'יישארו בטקסט' : 'לא נמצא להן מקום, ולכן יעמדו בסוף הפסקה',
        lost,
        'הסימן או הדיבור לא נמצאו בטקסט'
      ),
      ...part(
        'כדאי לבדוק',
        of('sign').filter(x => x.unsure),
        'יש בטקסט עוד סימן כזה'
      ),
      ...part(
        'יישארו כמו שהם',
        [...all.left.map(index => ({ index })), ...all.inline.filter(x => x.bad)],
        'יש בתוכן הערה או תמונה, או שאין טקסט לפניהן'
      )
    )
    dropRow.hidden = !lost.length
    if (go) go.disabled = !n
  }
  refresh()
  dialog({
    title: 'סגנון ← הערות',
    body: el(
      'div',
      { class: 'brackets-dlg typed-dlg styled-dlg' },
      el(
        'p',
        { class: 'hint' },
        'פירוש שכתוב בתוך החיבור בסגנון משלו יוצא מהטקסט ונכנס להערות. הציון עומד במקום הסימן, כמו (א), או אחרי המילה שהפירוש פותח בה.'
      ),
      el('div', { class: 'typed-rows' }, ...rows),
      el('label', { class: 'br-row' }, el('span', { class: 'l' }, 'פסקאות רצופות'), join),
      status,
      dropRow,
      lists
    ),
    buttons: [
      {
        label: 'המרה',
        cls: 'pri',
        click: close => {
          const fresh = [...types].filter(([, sys]) => sys === NEW)
          for (const [key] of fresh)
            types.set(key, addNoteType(docState.meta, 'bottom', styles.find(s => s.key === key)?.name || '').id)
          if (fresh.length) editorHooks.metaChanged({ keepEditors: true })
          const n = styledToNotes(found, plan, types)
          close()
          toast(n ? `${n} הערות נכנסו למקומן (Ctrl+Z מבטל)` : 'החיבור השתנה. צריך לפתוח את החלון שוב')
        }
      },
      { label: 'ביטול' }
    ]
  })
  go = document.querySelector('.dlg-back:last-of-type .dlg-foot .pri')
  if (go) go.disabled = !types.size
}
