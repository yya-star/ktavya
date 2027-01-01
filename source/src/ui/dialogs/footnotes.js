// @ts-check
// חלון "הערות שוליים והערות סוף", כמו ב־Word. הוא משנה את אותן הגדרות של סוגי ההערות שבחלון ההגדרות הגדול.
import { convertNotes, movedText, setNoteMark, systemByRole } from '../../commands/notenumbers.js'
import { runCommand } from '../../commands/keys.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { placeOf, RESETS, setPlace, setStart } from '../../doc/notenumbers.js'
import { WORD_FORMATS } from '../../io/export/docxnoteprops.js'
import { noteSettings, setNoteSettings } from '../../word/wordmode/noteSettings.js'
import { allNotes, findNote } from '../../editor/notes.js'
import { el, formatNumber, MARK_FORMATS } from '../../util.js'
import { confirmDlg, dialog, toast } from '../dom.js'
import { num, row, sel } from './controls.js'

const SIGNS = ['*', '†', '‡', '§', '✡', '°']
/** שדה לסימן, עם הסימנים הנפוצים לידו @param {string} value @param {(v: string) => void} on */
function signField(value, on) {
  const input = el('input', { type: 'text', value, maxlength: 10, 'aria-label': 'סימן', style: { width: '64px' } })
  input.oninput = () => on(input.value.trim())
  const pick = sign =>
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        title: 'הסימן ' + sign,
        onclick: () => {
          input.value = sign
          on(sign)
        }
      },
      sign
    )
  return el('span', { class: 'note-signs' }, input, ...SIGNS.map(pick))
}

// במסמך Word: מה שיש ב־Word עצמו
const WORD_PLACES = {
  foot: [
    ['pageBottom', 'בתחתית העמוד'],
    ['beneathText', 'מתחת לטקסט']
  ],
  end: [
    ['docEnd', 'בסוף המסמך'],
    ['sectEnd', 'בסוף כל מקטע']
  ]
}
const WORD_RESETS = [
  ['continuous', 'רציף בכל המסמך'],
  ['eachSect', 'מתחיל מחדש בכל מקטע'],
  ['eachPage', 'מתחיל מחדש בכל עמוד']
]
/** @param {string} kind @param {string} now */
function places(kind, now) {
  if (!docState.meta.word) {
    if (kind === 'end') return null
    const list = [
      ['bottom', 'בתחתית העמוד'],
      ['end', 'אחרי הטקסט, בסוף החיבור']
    ]
    return list.some(([id]) => id === now) ? list : [...list, [now, 'כמו שנקבע בהגדרות העימוד']]
  }
  const list = WORD_PLACES[kind]
  return list.some(([id]) => id === now) ? list : [...list, [now, 'כמו שנקבע בקובץ']]
}
/** ב־Word הערות סיום אינן מתחילות מחדש בכל עמוד @param {string} kind @param {string} now */
const resets = (kind, now) =>
  docState.meta.word ? WORD_RESETS.filter(([id]) => kind === 'foot' || id !== 'eachPage' || id === now) : RESETS
/** @param {'foot' | 'end'} kind */
function settingsOf(kind) {
  const { meta } = docState
  if (meta.word) {
    const { fmt, start, restart, pos } = noteSettings(meta, kind)
    return { fmt, start, reset: restart, place: pos }
  }
  const s = systemByRole(kind)
  return { fmt: s.markFmt, start: s.start || 1, reset: s.reset || 'none', place: placeOf(meta, s.id) }
}

export function footnotesDialog() {
  const kinds = /** @type {const} */ (['foot', 'end']).filter(systemByRole),
    names = { foot: 'הערות שוליים', end: 'הערות סוף' }
  if (!kinds.length) return toast('בחיבור אין הערות שוליים או הערות סוף.')
  const open = docState.activeInner?.node.attrs.sys,
    { word } = docState.meta,
    draft = Object.fromEntries(kinds.map(k => [k, settingsOf(k)]))
  let kind = kinds.find(k => systemByRole(k).id === open) || kinds[0],
    sign = ''
  const form = el('div', { class: 'frm' }),
    sample = el('output', { class: 'cap-sample' })
  const drawSample = () => {
    const s = systemByRole(kind),
      { fmt, start } = draft[kind]
    sample.textContent = [0, 1, 2].map(i => formatNumber(fmt, start + i, s.prefix, s.suffix)).join('   ')
  }
  function draw() {
    const d = draft[kind],
      where = places(kind, d.place),
      formats = Object.entries(MARK_FORMATS).filter(([k]) => !word || k === d.fmt || WORD_FORMATS.includes(k))
    form.replaceChildren(
      ...row('מיקום', where ? sel(where, d.place, v => (d.place = v)) : el('span', {}, 'אחרי הטקסט, בסוף החיבור')),
      ...row(
        'צורת המספר',
        sel(
          formats.map(([k, f]) => [k, f.name]),
          d.fmt,
          v => {
            d.fmt = v
            drawSample()
          }
        )
      ),
      ...row(
        'מתחילים מ־',
        num(
          d.start,
          v => {
            d.start = Math.max(1, Math.round(v || 1))
            drawSample()
          },
          1,
          1,
          9999
        )
      ),
      ...row(
        'מספור',
        sel(resets(kind, d.reset), d.reset, v => (d.reset = v))
      ),
      ...row('תצוגה', sample),
      ...row(
        'סימן משלה',
        signField(sign, v => (sign = v))
      ),
      el(
        'div',
        { class: 'hint', style: { gridColumn: '1 / -1' } },
        'הסימן המיוחד הוא רק להערה שמוסיפים עכשיו. שאר ההגדרות חלות על כל ההערות מהסוג הזה.' +
          (word ? ' התחלה מחדש בכל עמוד ומקום ההערות נראים ב"עמודי Word" וב־Word.' : '')
      )
    )
    drawSample()
  }
  const tabs = el(
    'div',
    { class: 'note-kinds', role: 'radiogroup', 'aria-label': 'סוג ההערות' },
    ...kinds.map(k =>
      el(
        'label',
        {},
        el('input', {
          type: 'radio',
          name: 'ky-note-kind',
          value: k,
          checked: k === kind ? true : null,
          onchange: () => {
            kind = k
            draw()
          }
        }),
        ' ' + names[k]
      )
    )
  )
  function apply() {
    for (const k of kinds) {
      const s = systemByRole(k),
        d = draft[k]
      if (word) {
        setNoteSettings(docState.meta, k, { fmt: d.fmt, start: d.start, restart: d.reset, pos: d.place })
        continue
      }
      if (s.markFmt !== d.fmt) s.markFmt = s.labelFmt = d.fmt
      setStart(s, d.start)
      s.reset = d.reset
      if (k === 'foot') setPlace(docState.meta, s, d.place)
    }
    editorHooks.metaChanged()
  }
  const convert = async () => {
    const other = kinds.find(k => k !== kind)
    if (!other) return
    const from = systemByRole(kind),
      to = systemByRole(other),
      count = allNotes(docState.view.state.doc).filter(n => n.sys === from.id).length
    if (!count) return toast(`אין בחיבור ${from.name}.`)
    if (
      await confirmDlg(
        'המרת הערות',
        count === 1
          ? `ההערה מהסוג "${from.name}" תהפוך ל"${to.name}".`
          : `כל ${count} ההערות מהסוג "${from.name}" יהפכו ל"${to.name}".`,
        'המרה'
      )
    )
      toast(movedText(convertNotes(from.id, to.id), to.name))
  }
  draw()
  dialog({
    title: 'הערות שוליים והערות סוף',
    size: 'small ref-dialog foot-dialog',
    body: el(
      'div',
      {},
      tabs,
      form,
      kinds.length > 1 && !word
        ? el('button', { type: 'button', class: 'btn sm', onclick: convert }, 'המרת כל ההערות לסוג השני…')
        : null
    ),
    buttons: [
      {
        label: 'הוספת הערה',
        cls: 'pri',
        click: () => {
          apply()
          // אחרי שהחלון נסגר והמיקוד חזר לטקסט
          setTimeout(() => addNote(systemByRole(kind).id, sign), 20)
        }
      },
      { label: 'החלה', click: apply },
      { label: 'ביטול' }
    ]
  })
}

function addNote(sysId, sign) {
  const ids = () => allNotes(docState.view.state.doc).map(n => n.id),
    before = new Set(ids())
  if (!docState.activeInner) docState.view.focus()
  runCommand('note:' + sysId)
  const id = sign && ids().find(x => !before.has(x))
  if (id) setNoteMark(id, sign)
}

/** @param {string} id */
export function noteMarkDialog(id) {
  const now = findNote(docState.view.state.doc, id)?.node.attrs.mark || ''
  let sign = now
  dialog({
    title: 'סימן משלה להערה',
    size: 'small ref-dialog',
    body: el(
      'div',
      {},
      el(
        'div',
        { class: 'frm' },
        ...row(
          'סימן',
          signField(now, v => (sign = v))
        )
      ),
      el('div', { class: 'hint' }, 'הסימן בא במקום המספר, וההערה לא נספרת. שדה ריק מחזיר את המספר.')
    ),
    buttons: [{ label: 'אישור', cls: 'pri', click: () => void setNoteMark(id, sign) }, { label: 'ביטול' }]
  })
}
