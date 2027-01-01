// פריסת הדפסה – מצב עימוד לחיבור, כמו "פריסת הדפסה" ב־Office.
// מה שרואים בדפי הכתיבה (ui/pages/pagewrite) הוא מה שיודפס: ההדפסה, ה־PDF והתצוגה המקדימה יוצאים מאותם דפים
// (ui/pages/standardprint.js), וכל הביאורים בתחתית העמוד זה אחר זה – הערות השוליים הכי למטה.
// העימוד התורני (חלונית העימוד, "על הדף", תבניות גמרא/משנה ברורה) לא פועל בחיבור כזה.
// meta.settings.printLayout: true = פריסת הדפסה. חיבור קיים (בלי הערך) נשאר בעימוד התורני.
// חיבור חדש: לפי prefs.newDocLayout ('print' – ברירת המחדל, או 'torani'); תבנית תורנית שנבחרה במפורש – עימוד תורני.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { familiarUi } from '../shell/visual-flags.js'
import { newDocNotes } from '../../doc/notetypes.js'
import { mbStyles, startMbLook } from '../../doc/mblook.js'
import { applyNewDocDesign } from '../../doc/newdocdesign.js'
import { basicChosen } from '../../doc/lastlines.js'
import { setWordEdges } from '../../doc/hfedges.js'
import { isBasicLayout, bottomOrder } from '../../doc/basiclayout.js'

export const printLayoutOn = (meta = docState.meta) =>
  !!meta && !meta.word && !meta.leaflet && meta.settings?.printLayout === true
// כותבים בפריסת הדפסה, והעימוד (חלונית העימוד וההדפסה) לפי בחירה ברשימה של חלונית העימוד:
// "פריסת הדפסה" (ברירת המחדל – דפי הכתיבה הם מה שיודפס) או תבנית (settings.plPaginate = 'template' – העימוד התורני לפי התבנית)
export const PRINT_TPL = '__print'
export const PRINT_TPL_NAME = 'פריסת הדפסה (דפי הכתיבה)'
export const plPrintPages = (meta = docState.meta) =>
  printLayoutOn(meta) && meta.settings.plPaginate !== 'template' && meta.settings.plPaginate !== 'basic'
// "עימוד בסיסי": העימוד במנוע התורני, לפי מה שנקבע בפריסת ההדפסה (doc/basiclayout.js)
export const BASIC_TPL = '__basic'
export const BASIC_TPL_NAME = 'עימוד בסיסי (לפי פריסת ההדפסה)'
export const plBasic = (meta = docState.meta) => isBasicLayout(meta)

// תבניות במסך "מסמך חדש" שהן עימוד תורני מובהק (לא ספר רגיל)
const TORANI_PRESETS = new Set(['classic', 'mb', 'sa', 'gemara', 'nehardea', 'friedman'])

/** חיבור חדש שהמשתמש יוצר: פריסת הדפסה לפי ההעדפה */
export function applyNewDocLayout(meta, preset = null) {
  if (!meta?.settings || meta.word || meta.leaflet) return meta
  meta.settings.pasteMode = userPrefs.prefs?.pasteMode || meta.settings.pasteMode // "קביעת ברירת המחדל להדבקה"
  meta.settings.printLayout = userPrefs.prefs?.newDocLayout !== 'torani' && !TORANI_PRESETS.has(preset)
  if (meta.settings.printLayout && meta.layout?.page) {
    setWordEdges(meta.layout.page) // כותרות במרחק של Word
    meta.layout.page.mirror = false // כמו ב־Word: בלי שוליים מראה, אלא אם בוחרים (בסרגל או בחלון השוליים)
  }
  // ביאורים בתחתית העמוד בשני טורים (doc/model.js noteColsOf); טור אחד – בבחירה לכל סוג ביאור.
  // חלונית העימוד וההדפסה – "עימוד בסיסי" (doc/basiclayout.js); "פריסת הדפסה" ברשימת התבניות מחזירה את הקודם
  if (meta.settings.printLayout) {
    meta.settings.noteCols = 2
    basicChosen(meta)
  } else if (startMbLook(meta)) mbStyles(meta)
  if (familiarUi()) newDocNotes(meta)
  // מה שהמשתמש קבע כברירת מחדל. תבנית שנבחרה קובעת את העמוד שלה
  if (!TORANI_PRESETS.has(preset)) applyNewDocDesign(meta, meta.settings.printLayout && (!preset || preset === 'plain'))
  return meta
}

/** מעבר בין פריסת הדפסה לעימוד תורני בחיבור הפתוח */
export function setPrintLayout(on) {
  if (!docState.meta || docState.meta.word || docState.meta.leaflet) return
  on = on == null ? !printLayoutOn() : !!on
  if (on === printLayoutOn()) return
  docState.meta.settings.printLayout = on
  delete docState.meta.settings.plPaginate
  // בעימוד תורני מדפיסים את הספר המעומד; "דפי הכתיבה" נשאר רק אם נבחר במפורש אחרי המעבר
  if (!on) {
    docState.meta.settings.printMode = 'book'
    if (startMbLook(docState.meta)) mbStyles(docState.meta, docState.view?.state.doc)
  }
  if (on && userPrefs.prefs.writeLayout !== 'pages') {
    userPrefs.prefs.writeLayout = 'pages'
    userPrefs.savePrefs()
  }
  editorHooks.metaChanged()
  services.ui.applyLayout?.()
  services.toast(
    on
      ? 'פריסת הדפסה: מה שרואים בדפי הכתיבה הוא מה שיודפס. כל הביאורים בתחתית העמוד.'
      : 'עימוד תורני: העמודים נבנים לפי התבנית (משנה ברורה, גמרא...) בחלונית העימוד (F6).',
    [],
    6000
  )
}

export { bottomOrder }
