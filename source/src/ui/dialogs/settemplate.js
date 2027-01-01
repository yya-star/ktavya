// @ts-check
// החלת תבנית עימוד על נתוני חיבור: אותו כלל לחיבור הפתוח (רשימת התבניות) ולעותק שמודפס לפי תבנית אחרת (ui/pages/templatepages.js)
import { switchTemplate } from '../../doc/model.js'
import { mbStyles } from '../../doc/mblook.js'
import { basicChosen } from '../../doc/lastlines.js'
import { templateNames } from '../../doc/notetypes.js'
import { MINE } from '../../doc/mylayout.js'
import { printLayoutOn } from '../pages/printlayout.js'
import { familiarUi } from '../shell/visual-flags.js'

/** @param {any} meta @param {import('prosemirror-model').Node} doc @param {string} key התבנית
 * @param {(meta: any, key: string) => string | null} useMine מחיל תבנית אישית ומחזיר את שמה
 * @param {{ ownCols?: boolean, plain?: boolean }} [opts] plain – בפריסת הדפסה: חזרה לעימוד של חיבור חדש
 * @returns {boolean} false – התבנית האישית לא נמצאה */
export function applyTemplate(meta, doc, key, useMine, opts = {}) {
  // בפריסת הדפסה טורי הגוף שייכים לחיבור ולא לתבנית – נשמרים במעבר לתבנית אחרת
  const B = meta.layout.body || {},
    keep = printLayoutOn(meta) && !opts.ownCols ? { columns: B.columns, colGap: B.colGap, colRule: B.colRule } : null
  if (key.startsWith(MINE)) {
    if (!useMine(meta, key)) return false
  } else if (switchTemplate(meta, key)) mbStyles(meta, doc)
  if (keep) {
    const body = (meta.layout.body = meta.layout.body || {})
    for (const [k, v] of Object.entries(keep))
      if (v == null) delete body[k]
      else body[k] = v
  }
  if (opts.plain && printLayoutOn(meta)) basicChosen(meta)
  else if (printLayoutOn(meta)) meta.settings.plPaginate = 'template'
  if (familiarUi()) templateNames(meta)
  return true
}
