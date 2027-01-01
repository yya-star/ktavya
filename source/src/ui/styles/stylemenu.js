// @ts-check
// התפריט של סגנון פסקה או כותרת, בלחיצה ימנית בגלריה שבסרגל ובחלונית הסגנונות
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { setStyle } from '../../commands.js'
import { editDocument } from '../../commands/metaedit.js'
import { styleTitle, updateStyle } from '../../commands/stylelook.js'
import {
  canRename,
  duplicateStyle,
  freeStyleName,
  isHeadingKey,
  isOwnStyle,
  removeParaStyle,
  styleAt
} from '../../doc/stylebook.js'
import { selectStyle, styleKeyOf } from '../../editor/styleselect.js'
import { confirmDlg, menu, promptDlg } from '../dom.js'
import { editStyleCard } from './stylecard.js'
import { styleNameTaken } from './stylenew.js'

/** @typedef {{ id: string, name: string, kind: string, st: any }} Entry מ־styleEntries (stylelist.js) */

// חלונית הסגנונות מתעדכנת כשהמיקוד לא בתוכה; בחלון פתוח המיקוד נשאר בו
const backToText = () => {
  if (!document.querySelector('.dlg')) docState.view.focus()
}

/** @param {string} key כמה פסקאות בחיבור בסגנון הזה */
function countStyle(key) {
  let n = 0
  docState.view.state.doc.descendants(node => {
    if (node.isTextblock && styleKeyOf(node) === key) n++
    return !node.isTextblock
  })
  return n
}

/** מתג של הסגנון עצמו, בלי לפתוח את החלון @param {string} key @param {(st: any) => void} change */
const changeStyle = (key, change) =>
  editDocument(meta => {
    const st = styleAt(meta, key)
    change(st)
    if (st.word) st.wordDirty = true
  })

/** @param {Entry} e */
async function renameStyle({ id, name }) {
  const next = (await promptDlg('שינוי שם הסגנון', 'השם החדש של "' + name + '"', name))?.trim()
  if (!next || next === name || !styleAt(docState.meta, id)) return false
  if (styleNameTaken(next, id)) {
    services.toast('כבר יש סגנון בשם הזה')
    return false
  }
  editDocument(meta => {
    const st = styleAt(meta, id)
    st.name = next
    if (st.word) st.wordDirty = true
  })
  backToText()
  return true
}

/** @param {Entry} e @returns {string} המזהה של העותק */
export function copyStyle({ id, name }) {
  let made = ''
  editDocument(meta => (made = duplicateStyle(meta, id, freeStyleName(meta, name + ' – עותק'))))
  backToText()
  services.toast(`נוצר הסגנון "${styleTitle(made)}"`)
  return made
}

/** @param {Entry} e @returns {Promise<boolean>} */
export async function deleteStyle({ id, name }) {
  const used = countStyle(id),
    back = styleTitle(docState.meta.settings.defaultStyle || 'body')
  const ok = await confirmDlg(
    'מחיקת סגנון',
    `למחוק את הסגנון "${name}"? ` +
      (used === 1
        ? `פסקה אחת בסגנון הזה תעבור לסגנון "${back}". `
        : used
          ? `${used} פסקאות בסגנון הזה יעברו לסגנון "${back}". `
          : 'אין בחיבור פסקאות בסגנון הזה. ') +
      'Ctrl+Z מחזיר.',
    'מחיקה'
  )
  if (!ok || !isOwnStyle(docState.meta, id)) return false
  editDocument((meta, tr) => removeParaStyle(meta, id, tr))
  backToText()
  services.toast(`הסגנון "${name}" נמחק (Ctrl+Z מבטל)`)
  return true
}

/** הפעולות על סגנון @param {Entry} e @returns {any[]} */
function styleActions(e) {
  const { meta } = docState,
    { id } = e,
    st = styleAt(meta, id), // הרשימה יכולה להיות מלפני ביטול, שמחליף את האובייקט
    toggles = isHeadingKey(id) || st?.word ? [] : paraToggles(id, st)
  if (!st) return []
  const apply = { label: 'החלה על הפסקה', run: () => setStyle(id) },
    edit = { label: 'עריכת הסגנון…', run: () => editStyleCard({ ...e, st }) }
  // בעלון הטקסט נמצא במסגרות, ולא בגוף שעליו פועלות שאר הפעולות
  if (meta.leaflet) return [apply, '-', ...toggles, edit]
  const used = countStyle(id)
  return [
    apply,
    { label: 'עדכון הסגנון לפי הבחירה', disabled: !!docState.activeInner, run: () => updateStyle(id) },
    edit,
    '-',
    canRename(meta, id) && { label: 'שינוי שם…', run: () => renameStyle(e) },
    { label: 'שכפול הסגנון', run: () => void copyStyle(e) },
    { label: `בחירת כל המופעים (${used})`, disabled: !used, run: () => selectStyle(id) },
    '-',
    ...toggles,
    {
      label: st.offGallery ? 'הצגה בגלריית הסגנונות' : 'הסרה מגלריית הסגנונות',
      run: () => changeGallery(id, !st.offGallery)
    },
    isOwnStyle(meta, id) && { label: 'מחיקת הסגנון…', run: () => deleteStyle(e) }
  ]
}

const changeGallery = (id, off) => {
  editDocument(meta => {
    const st = styleAt(meta, id)
    if (off) st.offGallery = true
    else delete st.offGallery
  })
  backToText()
  if (off) services.toast('הסגנון הוסר מהגלריה. הוא נשאר ברשימת "כל הסגנונות", ומשם אפשר להחזיר אותו.')
}

// מתגי הפסקה שבחלון הסגנון – גם בתפריט, בלי לפתוח את החלון. משנים את הסגנון בכל החיבור
const paraToggles = (id, st) => [
  {
    label: 'הזחת שורה שנייה',
    checked: st?.indent2 === true,
    run: () =>
      changeStyle(id, s =>
        Object.assign(s, { indent2: s.indent2 !== true }, s.indent2 === true ? {} : { firstIndent: 0 })
      )
  },
  {
    label: 'שורה אחרונה במרכז',
    checked: !!st?.lastCenter,
    run: () => changeStyle(id, s => (s.lastCenter = !s.lastCenter))
  },
  '-'
]

/** @param {Entry} e @param {MouseEvent} event */
export function openStyleMenu(e, event) {
  event.preventDefault()
  menu({ x: event.clientX, y: event.clientY }, styleActions(e))
}
