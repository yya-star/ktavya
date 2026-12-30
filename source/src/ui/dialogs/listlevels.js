// @ts-check
// הגדרת רשימה מרובת רמות: לכל רמה מספור או תבליט, מה שלפניו ואחריו, המקום והיישור
import { el } from '../../util.js'
import { MULTILEVEL, joinText, splitText } from '../../doc/listformat.js'
import { applyFormat, currentList } from '../../commands.js'
import { listSample } from '../listpreview.js'
import { dialog } from '../dom.js'
import { chk, num, row, sel, txt } from './controls.js'
import { FMT_OPTIONS, JC, SUFF, frame, fromCm, live, lookFields, toCm } from './listfields.js'

/** @typedef {import('../../doc/listformat.js').ListLevel & { ind: { start: number, hang: number } }} Level */

export function levelsDialog() {
  const list = currentList()
  /** @type {Level[]} */
  let levels = copy(list?.ruled ? list.levels : MULTILEVEL[0].levels),
    at = list?.ruled ? list.level : 0
  /** לפני המספר, אחריו, והאם לכלול את הרמות שמעליו @type {{ pre: string, post: string, up: boolean, exact: boolean }[]} */
  let parts = levels.map(splitText)
  const began = levels[0].start ?? 1

  const fields = el('div', { class: 'll-fields' }),
    names = el('div', { class: 'll-levels', role: 'group', 'aria-label': 'רמות' }),
    preview = live(() => listSample(levels, Math.max(2, at)))
  const redraw = () => {
    // מספר שמורכב מהרמות שמעליו תלוי גם בהן. תבנית מיוחדת שלא שונתה נשארת כמו שהיא
    levels.forEach((spec, l) => {
      if (spec.fmt !== 'bullet' && parts[l].exact) spec.text = joinText(parts[l], l, levels)
    })
    preview.draw()
  }
  const draw = () => {
    names.replaceChildren(
      ...levels.map((_, l) =>
        el(
          'button',
          {
            type: 'button',
            class: 'lg-link',
            'aria-pressed': String(l === at),
            onclick: () => {
              at = l
              draw()
              names.querySelectorAll('button')[l].focus()
            }
          },
          'רמה ' + (l + 1)
        )
      )
    )
    fields.replaceChildren(...levelFields(levels[at], parts[at], at, redraw, draw))
    redraw()
  }
  const preset = sel(
    [['', 'הרשימה הנוכחית'], ...MULTILEVEL.map(m => [m.id, m.name])],
    list?.ruled ? '' : MULTILEVEL[0].id,
    id => {
      levels = copy(MULTILEVEL.find(m => m.id === id)?.levels || list?.levels || MULTILEVEL[0].levels)
      parts = levels.map(splitText)
      draw()
    }
  )
  if (!list?.ruled) preset.options[0].remove()
  draw()
  dialog({
    title: 'הגדרת רשימה מרובת רמות',
    size: 'office-tools list-levels',
    body: el(
      'div',
      {},
      frame(row('להתחיל מהתבנית', preset)),
      el('div', { class: 'll-body' }, names, fields),
      preview.place
    ),
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: () => {
          // התחלה שלא שונתה לא נכתבת: רשימה שממשיכה את קודמתה נשארת כזאת
          const start = levels[0].start ?? 1
          applyFormat({ levels: levels.map(clean), ...(start === began ? {} : { start }) }, { toggle: false })
        }
      },
      { label: 'ביטול' }
    ]
  })
}
/** @param {any[]} levels @returns {Level[]} */
const copy = levels => levels.map((spec, l) => ({ ...spec, ind: { start: 360 * (l + 1), hang: 360, ...spec.ind } }))
// ההתחלה של הרמה הראשונה היא של הרשימה עצמה, ולא של התבנית
const clean = (spec, l) => (l ? spec : { ...spec, start: undefined })

/** השדות של רמה אחת @param {Level} spec @param {{ pre: string, post: string, up: boolean, exact: boolean }} part @param {number} l
 * @param {() => void} changed @param {() => void} rebuild כשהשדות עצמם מתחלפים @returns {any[]} */
function levelFields(spec, part, l, changed, rebuild) {
  const bullet = spec.fmt === 'bullet'
  const text = (value, set, max = 20) => {
    const input = txt(value, () => {}, { maxlength: max })
    input.addEventListener('input', () => {
      set(input.value)
      changed()
    })
    return input
  }
  const number = (value, set, step = 0.1, max = 17) => {
    const input = num(value, () => {}, step, 0, max)
    input.addEventListener('input', () => {
      if (input.value === '' || !input.validity.valid) return
      set(+input.value)
      changed()
    })
    return input
  }
  const pick = (options, value, set) =>
    sel(options, value, v => {
      set(v)
      changed()
    })
  const kind = sel([...FMT_OPTIONS, ['bullet', 'תבליט']], spec.fmt, v => {
    const was = spec.fmt
    spec.fmt = v
    if (v === 'bullet') spec.text = '•'
    else if (was === 'bullet') Object.assign(part, { pre: '', post: '.', up: false, exact: true })
    rebuild()
  })
  const set = key => v => {
    part[key] = v
    part.exact = true
  }
  return [
    frame(
      row('סוג המספור', kind),
      bullet
        ? row(
            'התבליט',
            text(spec.text, v => (spec.text = v.trim() || '•'), 6)
          )
        : [
            ...row('לפני המספר', text(part.pre, set('pre'))),
            ...row('אחרי המספר', text(part.post, set('post'))),
            ...row(
              'להתחיל מ־',
              number(spec.start ?? 1, v => (spec.start = v), 1, 9999)
            ),
            ...(l
              ? row(
                  'מספרי הרמות שמעל',
                  chk(
                    part.up,
                    on => {
                      Object.assign(part, { up: on, exact: true })
                      changed()
                    },
                    'לכלול אותם, כמו 1.1'
                  )
                )
              : [])
          ],
      row(
        'מיקום המספר (ס״מ)',
        number(toCm(spec.ind.start - spec.ind.hang), v => (spec.ind.hang = spec.ind.start - fromCm(v)))
      ),
      row(
        'מיקום הטקסט (ס״מ)',
        number(toCm(spec.ind.start), v => {
          const place = spec.ind.start - spec.ind.hang
          spec.ind = { start: fromCm(v), hang: fromCm(v) - place }
        })
      ),
      row(
        'בין המספר לטקסט',
        pick(SUFF, spec.suff || 'tab', v => (spec.suff = v))
      ),
      row(
        'יישור המספר',
        pick(JC, spec.jc || '', v => (spec.jc = v || undefined))
      ),
      lookFields(spec, changed)
    )
  ]
}
