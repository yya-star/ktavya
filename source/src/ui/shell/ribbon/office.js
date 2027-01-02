// הרצועה משתמשת בפקדי העורך הקיימים כדי לשמר בחירה וקיצורי מקשים.
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { schema } from '../../../doc/schema.js'
import { UNDERLINES } from '../../../doc/underline.js'
import { commands, lockPainter, setMarkAttr, removeMarkType, runCommand } from '../../../commands.js'
import { splitButton } from './splitbutton.js'
import { tocButton } from './tocgallery.js'
import { splitCommands } from './catalog.js'
import { commandMenuItem } from '../../commandmenu.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { WRAP_MENU } from '../../pictures/menu.js'

function lineChoices(main, underline) {
  const mark = underline ? schema.marks.underline : schema.marks.strike
  const apply = value => {
    const view = docState.activeView()
    if (!view?.editable || main.disabled || main.classList.contains('studio-limited')) return
    if (value === 'none') removeMarkType(mark)
    else if (underline) {
      const { storedMarks, selection } = view.state
      const marks = storedMarks || (selection.empty ? selection.$from.marks() : selection.$from.nodeAfter?.marks) || []
      setMarkAttr(mark, { kind: value || null, color: mark.isInSet(marks)?.attrs.color || null })
    } else setMarkAttr(mark, { double: value === 'double' || null })
    view.focus()
  }
  const styles = underline
    ? UNDERLINES
    : [
        ['', 'יחיד'],
        ['double', 'כפול']
      ]
  return [
    ...styles.map(([kind, label]) => ({ label, run: () => apply(kind) })),
    '-',
    { label: 'ללא', run: () => apply('none') },
    { label: 'הגדרות גופן…', run: () => runCommand('font_dialog') }
  ]
}

// כמו תפריט "טבלה" ב־Word
const tableChoices = () => [
  commandMenuItem('table_choose', { label: 'הוספת טבלה…' }),
  commandMenuItem('text_to_table'),
  '-',
  { label: 'טבלאות מהירות', cls: 'mhead' },
  ...['table_quick_list', 'table_quick_week', 'table_quick_month'].map(id =>
    commandMenuItem(id, { label: commands.get(id)?.short })
  )
]

// החץ שליד כפתורי התמונה: מקום הסמן, המקום ביחס לטקסט, ויחס קבוע או צורה לחיתוך
const PICTURE_CHOICES = {
  image: {
    title: 'איפה להוסיף את התמונה',
    ids: ['image', ...splitCommands.image],
    names: { image: 'תמונה בשורה משלה' }
  },
  image_wrap: {
    title: 'המקום של התמונה ביחס לטקסט',
    ids: ['image_inline', 'image_block', 'image_wrap'],
    names: { image_wrap: 'הטקסט עוטף את התמונה' },
    word: WRAP_MENU
  },
  image_crop: {
    title: 'חיתוך ליחס קבוע או לצורה',
    ids: ['image_crop', '-', ...splitCommands.image_crop],
    names: { image_crop: 'חיתוך חופשי…' }
  }
}

export function officeButton(node, item, group) {
  if (!node.matches('button[data-cmd]')) return node
  if (group === 'h_clip' && node.dataset.cmd === 'paste')
    return splitButton(node, 'אפשרויות הדבקה', () =>
      splitCommands.paste
        .filter(id => !userPrefs.prefs.ribbon.hidden.includes(id))
        .map(id => (id === '-' ? id : commandMenuItem(id, { label: commands.get(id)?.short })))
    )
  if (group === 'h_clip' && node.dataset.cmd === 'format_painter') {
    node.addEventListener('dblclick', lockPainter)
    const ids = ['format_copy', 'format_paste'].filter(id => !userPrefs.prefs.ribbon.hidden.includes(id))
    if (!ids.length) return node
    return splitButton(node, 'אפשרויות העתקת עיצוב', () => ids.map(id => commandMenuItem(id)).filter(Boolean))
  }
  if (node.dataset.cmd === 'toc') return tocButton(node)
  if (node.dataset.cmd === 'change_accept' || node.dataset.cmd === 'change_reject') {
    const all = node.dataset.cmd + '_all'
    return splitButton(node, commands.get(all).name, () => [commandMenuItem(node.dataset.cmd), commandMenuItem(all)])
  }
  if (node.dataset.cmd === 'table_choose') return splitButton(node, 'עוד דרכים להוסיף טבלה', tableChoices)
  const more = PICTURE_CHOICES[node.dataset.cmd]
  if (more)
    return splitButton(node, more.title, () =>
      ((docState.meta?.word && more.word) || more.ids).map(id =>
        id === '-' ? id : commandMenuItem(id, { label: more.names[id] || commands.get(id)?.short })
      )
    )
  if (group !== 'h_font') return node
  if (item === 'mark_underline' || item === 'mark_strike') {
    const underline = item === 'mark_underline'
    return splitButton(node, underline ? 'סוג קו תחתון' : 'סוג קו חוצה', () => lineChoices(node, underline))
  }
  return node
}

// סדר פסקה מימין לשמאל. שומרים על הרכיב המקורי של ההצללה בעת העברתו לשורת היישור.
export function officeRows(body) {
  const shade = body.querySelector('[data-action-kind="shade"]')
  const lists = body.querySelector('.om-actions')
  if (!lists) return
  for (const cmd of ['dir_rtl', 'dir_ltr']) {
    const button = body.querySelector('[data-cmd="' + cmd + '"]')
    if (button) button.dataset.line = '1'
  }
  if (shade) {
    const box = el('div', { class: 'om-actions', 'data-line': '2' }, shade)
    const border = body.querySelector('.has-menu[data-line="2"]')
    body.insertBefore(box, border)
  }
}
