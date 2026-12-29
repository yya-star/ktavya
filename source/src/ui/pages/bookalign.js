// @ts-check
// יישור טורים בעימוד הספר (עימוד בסיסי, משנה ברורה): אחרי העימוד, על העמודים שנבנו – אותו מיישר של חלונית העימוד
// (sheetalign.js). זה עותק לתצוגה ולהדפסה: החיבור וחלוקת העמודים לא משתנים, ואף עמוד לא מתארך.
// "למפתחים" › bookColAlign כבוי – כמו קודם. בתבנית: layout.body.alignCols (בלי ערך – לפי התבנית).
import { userPrefs } from '../../ctx/prefs.js'
import { isBasicLayout } from '../../doc/basiclayout.js'
import { alignSheets } from './sheetalign.js'

export const bookAlignOn = () => userPrefs.prefs?.bookColAlign !== false

/** ברירת המחדל לתבנית שלא נקבע בה: עימוד בסיסי ומשנה ברורה @param {any} meta */
export const bookAlignDefault = meta => isBasicLayout(meta) || meta?.layout?.template === 'mb'

/** האם ליישר את טורי הגוף בחיבור הזה @param {any} meta */
export function bookAlignBody(meta) {
  if (!bookAlignOn() || !meta || meta.word || meta.leaflet) return false
  const v = meta.layout?.body?.alignCols
  return v == null ? bookAlignDefault(meta) : !!v
}

/**
 * מיישר את טורי הגוף בעמודים שתחת root. root צריך להיות בתוך המסמך ובלי הקטנה (שטח המדידה של העימוד).
 * @param {HTMLElement} root @param {any} meta @returns {number} כמה קטעים נשארו לא שווים
 */
export function alignBookPages(root, meta) {
  if (!bookAlignBody(meta)) return 0
  const flows = /** @type {HTMLElement[]} */ ([
    ...root.querySelectorAll('.flow-run.flow-cols, .flow-bodybox.flow-cols')
  ])
  // שני פיקסלים – עיגול גובה השורות כשהשורה האחרונה מתמלאת; פחות מכל רווח בעמוד
  return flows.length
    ? alignSheets(
        flows,
        flows.map(() => 2)
      )
    : 0
}
