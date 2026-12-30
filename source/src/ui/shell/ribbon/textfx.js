// @ts-check
// כפתור "אפקטי טקסט" בקבוצת הגופן: מתאר, צל, גבול והצללה למילים המסומנות (doc/textfx.js).
import { el } from '../../../util.js'
import { V, removeMarkType, setMarkAttr } from '../../../commands.js'
import { schema } from '../../../doc/schema.js'
import { BORDER_KINDS, BORDER_WIDTHS, DEFAULT_SHADE } from '../../../doc/textfx.js'
import { menu } from '../../dom.js'
import { swatches } from '../../swatches.js'
import { commandMenuItem } from '../../commandmenu.js'
import { MORE_COLORS, pickColor } from '../../dialogs/pickcolor.js'

const { textborder, textshade } = schema.marks
const ICON = '<span class="sym-ic fx-ic">א</span>'

/** הסימון שעל תחילת הבחירה, כדי לשנות תכונה אחת ולהשאיר את האחרות @param {any} type */
function current(type) {
  const { selection, storedMarks } = V().state
  const marks = storedMarks || (selection.empty ? selection.$from.marks() : selection.$from.nodeAfter?.marks) || []
  return type.isInSet(marks)?.attrs || null
}
const border = change => setMarkAttr(textborder, { ...(current(textborder) || {}), ...change })

function items() {
  const box = current(textborder),
    shade = current(textshade)?.color
  const more = (title, value, apply) => ({ label: MORE_COLORS, run: () => pickColor(title, value, apply) })
  return [
    commandMenuItem('mark_textoutline'),
    commandMenuItem('mark_textshadow'),
    '-',
    commandMenuItem('text_border'),
    {
      label: 'סוג הגבול',
      sub: [
        ...BORDER_KINDS.map(([kind, label]) => ({ label, checked: box?.kind === kind, run: () => border({ kind }) })),
        '-',
        ...BORDER_WIDTHS.map(pt => ({
          label: 'עובי ' + pt + ' נק׳',
          checked: box?.pt === pt,
          run: () => border({ pt })
        })),
        '-',
        { label: 'בצבע הטקסט', checked: !!box && !box.color, run: () => border({ color: null }) },
        more('צבע הגבול', box?.color || '#8a1c1c', color => border({ color }))
      ]
    },
    '-',
    commandMenuItem('text_shade'),
    {
      label: 'צבע ההצללה',
      sub: [
        ...swatches.map(([color, label]) => ({
          color,
          label,
          swatch: true,
          checked: shade === color,
          run: () => setMarkAttr(textshade, { color })
        })),
        '-',
        more('צבע ההצללה', shade || DEFAULT_SHADE, color => setMarkAttr(textshade, { color })),
        { label: 'ללא הצללה', run: () => removeMarkType(textshade) }
      ]
    }
  ]
}

export function textFxButton() {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'rb lblb has-menu icon-only',
      'data-tool': 'textfx',
      title: 'אפקטי טקסט: מתאר, צל, גבול והצללה',
      'aria-label': 'אפקטי טקסט',
      'aria-haspopup': 'menu',
      onmousedown: e => e.preventDefault(),
      onclick: () => menu(button, items(), { commandRows: true })
    },
    el('span', { class: 'ic-s', html: ICON }),
    el('span', { class: 'lbl' }, 'אפקטים'),
    el('span', { class: 'mchev' }, '▾')
  )
  return button
}
