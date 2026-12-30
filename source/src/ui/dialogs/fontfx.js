// @ts-check
// השדות של מתאר, צל, גבול והצללה בחלון הגופן (doc/textfx.js). בהחלה משתנה רק מה שנגעו בו.
import { el } from '../../util.js'
import { removeMarkType, setMarkAttr } from '../../commands.js'
import { schema } from '../../doc/schema.js'
import { BORDER_KINDS, BORDER_WIDTHS, DEFAULT_SHADE, TEXTFX_MARKS } from '../../doc/textfx.js'
import { row, sel } from './controls.js'

const M = schema.marks

/** @param {readonly any[]} marks הסימונים בתחילת הבחירה @param {() => void} changed ציור מחדש של התצוגה המקדימה */
export function textFxFields(marks, changed) {
  const has = name => marks.find(m => m.type.name === name)?.attrs
  /** @type {Set<string>} */
  const dirty = new Set()
  const touch = key => () => {
    dirty.add(key)
    sync()
    changed()
  }
  const check = (key, label) =>
    el(
      'label',
      { class: 'chk-line' },
      el('input', { type: 'checkbox', checked: !!has(key) || null, 'data-fx': key, onchange: touch(key) }),
      el('span', {}, label)
    )
  const color = (key, label, value) =>
    el('input', { type: 'color', value, 'aria-label': label, 'data-fx-color': key, oninput: touch(key) })
  const outline = check('textoutline', 'אותיות מתאר'),
    shadow = check('textshadow', 'צל'),
    box = has('textborder'),
    shade = has('textshade')
  const kind = sel([['', 'ללא'], ...BORDER_KINDS], box?.kind || '', touch('textborder')),
    width = sel(
      BORDER_WIDTHS.map(pt => [String(pt), pt + ' נק׳']),
      String(BORDER_WIDTHS.includes(box?.pt) ? box.pt : BORDER_WIDTHS[0]),
      touch('textborder')
    ),
    ink = color('textborder', 'צבע הגבול', box?.color || '#000000')
  kind.setAttribute('aria-label', 'סוג הגבול')
  width.setAttribute('aria-label', 'עובי הגבול')
  const inkAuto = el('input', { type: 'checkbox', checked: !box?.color || null, onchange: touch('textborder') })
  ink.addEventListener('input', () => (inkAuto.checked = false))
  const boxMore = el(
    'span',
    { class: 'font-fx' },
    width,
    el('label', { class: 'chk-line' }, inkAuto, 'בצבע הטקסט'),
    ink
  )
  const shaded = check('textshade', 'רקע'),
    fill = color('textshade', 'צבע ההצללה', shade?.color || DEFAULT_SHADE)
  const on = label => label.querySelector('input').checked
  const sync = () => {
    boxMore.hidden = !kind.value
    fill.hidden = !on(shaded)
  }
  sync()

  /** מה שנבחר עכשיו, לפי סימון; null – בלי הסימון @returns {Record<string, any>} */
  const values = () => ({
    textborder: kind.value ? { kind: kind.value, pt: +width.value, color: inkAuto.checked ? null : ink.value } : null,
    textshade: on(shaded) ? { color: fill.value } : null,
    textoutline: on(outline) ? {} : null,
    textshadow: on(shadow) ? {} : null
  })
  return {
    rows: [
      ...row('אפקטים', el('div', { class: 'font-fx' }, outline, shadow)),
      ...row('גבול לטקסט', el('div', { class: 'font-fx' }, kind, boxMore)),
      ...row('הצללה', el('div', { class: 'font-fx' }, shaded, fill))
    ],
    /** ה־CSS של מה שנבחר, לתצוגה המקדימה */
    css: () =>
      Object.entries(values())
        .filter(([, attrs]) => attrs)
        .map(([name, attrs]) => TEXTFX_MARKS[name].toDOM({ attrs })[1].style)
        .join(';'),
    apply() {
      for (const [name, attrs] of Object.entries(values())) {
        if (!dirty.has(name)) continue
        if (attrs) setMarkAttr(M[name], attrs)
        else removeMarkType(M[name])
      }
    }
  }
}
