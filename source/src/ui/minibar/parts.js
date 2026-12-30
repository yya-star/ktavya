// @ts-check
// הכפתורים של הסרגל הצף, לפי מה שמסומן: טקסט, טקסט בטבלה, תאים או תמונה. אלה הפקדים והפקודות של הסרגל הראשי.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { commands, lockPainter, runCommand, setStyle } from '../../commands.js'
import { CELL_PLACES } from '../../commands/cellalign.js'
import { WORD_OFF } from '../../word/wordmode.js'
import { commandMenuItem } from '../commandmenu.js'
import { menu } from '../dom.js'
import { officeButton } from '../shell/ribbon/office.js'
import { paragraphActions } from '../shell/ribbon/paragraph.js'
import { currentStyle } from '../shell/ribbon/selection.js'
import { special } from '../shell/ribbon/special.js'
import { orderedStyles } from '../shell/ribbon/stylegallery.js'
import { TABLE_DELETE, TABLE_INSERT } from '../shell/ribbon/tablegroups.js'

/** @typedef {'text' | 'cells' | 'image' | 'shape'} Kind */

const keep = e => e.preventDefault()
const missing = id => !commands.has(id) || (docState.meta.word && WORD_OFF.has(id))
const line = () => el('span', { class: 'mb-sep' })

/** @param {string} id */
function button(id) {
  if (missing(id)) return null
  const { label, icon, key, title } = commandMenuItem(id)
  const name = label + (key ? '  (' + key + ')' : '')
  return el('button', {
    type: 'button',
    class: 'rb',
    'data-cmd': id,
    title: title ? name + '\n' + title : name,
    'aria-label': label,
    html: icon,
    onmousedown: keep,
    onclick: () => runCommand(id)
  })
}

/** כפתור עם שם שפותח תפריט @param {string} name @param {() => any[]} items */
function drop(name, items) {
  const b = el(
    'button',
    { type: 'button', class: 'rb lblb has-menu', 'aria-haspopup': 'menu', onmousedown: keep },
    el('span', { class: 'lbl' }, name + ' ▾')
  )
  b.addEventListener('click', () => menu(b, items(), { commandRows: true }))
  return b
}
/** @param {string} name @param {string[]} ids */
function commandDrop(name, ids) {
  const known = ids.filter(id => id === '-' || !missing(id))
  return known.some(id => id !== '-')
    ? drop(name, () => known.map(id => (id === '-' ? id : commandMenuItem(id, { label: inMenu(id) }))))
    : null
}
const inMenu = id => commands.get(id).name.replace(/^[^:]+: /, '')

const underline = () => {
  const b = button('mark_underline')
  return b && officeButton(b, 'mark_underline', 'h_font')
}
function painter() {
  const b = button('format_painter')
  b?.addEventListener('dblclick', lockPainter)
  return b
}
const styles = () =>
  drop('סגנונות', () => {
    const now = currentStyle()
    return [
      ...orderedStyles().map(e => ({ label: e.name, checked: e.id === now, run: () => setStyle(e.id) })),
      '-',
      commandMenuItem('styles_pane')
    ]
  })

/** שורות הסרגל. בביאור אין סגנונות פסקה ורשימות – הם שייכים לגוף החיבור
 * @param {Kind} kind @param {{ note: boolean, table: boolean }} place @returns {any[][]} */
export function barRows(kind, { note, table }) {
  if (kind === 'image' || kind === 'shape') {
    const own = kind === 'shape' ? ['object_edit'] : ['image_crop', 'image_frame', 'image_adjust']
    return [
      [
        ...own.map(button),
        line(),
        ...['image_rotate_right', 'image_wrap', 'caption_add'].map(button),
        line(),
        ...['right', 'center', 'left'].map(side => button('image_align_' + side))
      ]
    ]
  }
  const insert = commandDrop('הוספה', TABLE_INSERT),
    remove = commandDrop('מחיקה', TABLE_DELETE)
  if (kind === 'cells')
    return [
      [
        ...['mark_bold', 'mark_italic'].map(button),
        special('color'),
        line(),
        ...['table_fill', 'table_borders_dialog', 'table_merge', 'table_split'].map(button)
      ],
      [insert, remove, commandDrop('יישור', [...CELL_PLACES])]
    ]
  const body = !note && !docState.meta.leaflet
  return [
    [
      special('font'),
      special('size'),
      ...['font_grow', 'font_shrink'].map(button),
      painter(),
      body ? styles() : null,
      table ? insert : null
    ],
    [
      ...['mark_bold', 'mark_italic'].map(button),
      underline(),
      special('highlight'),
      special('color'),
      ...(body ? [line(), paragraphActions(['bullet', 'number'])] : []),
      line(),
      ...['comment_add', 'link'].map(button),
      table ? remove : null
    ]
  ]
}
