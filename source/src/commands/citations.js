// @ts-check
// ציטוטים ורשימת מקורות (doc/sources.js). החלונות – ui/dialogs/sources.js.
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { REF_ICONS } from '../ui/reficons.js'
import { V, def } from './registry.js'
import { canWrite } from './transaction.js'

/** @param {'citeDialog' | 'sourcesDialog' | 'bibDialog'} name @param {boolean} [bodyOnly] */
const open =
  (name, bodyOnly = false) =>
  () => {
    const view = V()
    if (!canWrite(view) || (bodyOnly && view !== docState.view)) {
      services.toast('הציבו את הסמן בגוף החיבור.')
      return false
    }
    import('../ui/dialogs/sources.js').then(m => m[name]())
    return true
  }
def('cite_insert', 'הוספת ציטוט ממקור…', 'הפניות', open('citeDialog'), {
  icon: REF_ICONS.cite,
  short: 'הוספת ציטוט',
  desc: 'ציטוט קצר בסוגריים, למשל (כהן, תשפ״ד, עמ׳ 5), ממקור ששמור בחיבור'
})
def('sources_manage', 'ניהול מקורות…', 'הפניות', open('sourcesDialog'), {
  icon: REF_ICONS.sources,
  short: 'ניהול מקורות',
  desc: 'הספרים והמאמרים שמצטטים בחיבור: הוספה, עריכה וצורת הציטוט'
})
def('bib_insert', 'רשימת המקורות שצוטטו…', 'הפניות', open('bibDialog', true), {
  icon: REF_ICONS.bibliography,
  short: 'ביבליוגרפיה',
  desc: 'רשימה מלאה של המקורות שצוטטו. מתעדכנת לבד'
})
