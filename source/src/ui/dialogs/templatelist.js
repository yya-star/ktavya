// התבניות הקבועות שמוצעות לבחירה. תבנית ישנה מוצעת רק בחיבור שמשתמש בה, או כשההעדפה oldTemplates דולקת
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { OLD_TEMPLATES, layoutKey, templateList } from '../../doc/model.js'
import { plBasic, plPrintPages } from '../pages/printlayout.js'

/** התבניות שהחיבור עומד בהן, או עמד בהן וההגדרות שלו בהן שמורות @param {any} meta */
function usedTemplates(meta) {
  if (!meta?.layout || meta.word || meta.leaflet) return new Set()
  const used = new Set(Object.keys(meta.layouts || {}))
  // בפריסת הדפסה "עימוד רגיל" נשמר גם בלי שנבחר: הוא מה שעומד מאחורי העימוד הבסיסי
  if (meta.settings?.printLayout) used.delete('regular')
  if (!plPrintPages(meta) && !plBasic(meta)) used.add(layoutKey(meta.layout))
  return used
}

export const oldTemplatesOn = () => userPrefs.prefs?.oldTemplates === true

/** [מפתח, { name, desc }] @param {any} [meta] */
export function shownTemplates(meta = docState.meta) {
  const used = usedTemplates(meta)
  return templateList().filter(([k]) => !OLD_TEMPLATES.has(k) || oldTemplatesOn() || used.has(k))
}
