// @ts-check
// "סימון כסופי" (meta.settings.final): המסמך נפתח לקריאה ולא משתנה עד שלוחצים "עריכה בכל זאת".
// ההגנה היא במקום אחד – כל שינוי עובר דרך הגוף (editor/document.js) או דרך עורך של ביאור, ושם הוא נדחה – ולכן גם פקודה
// שלא בודקת אם מותר לכתוב לא משנה כלום. שינוי אוטומטי שאינו נכנס לביטול (מספור, רענון הפניות) ממשיך לעבוד.
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { MetadataStep, adoptMeta } from './metastep.js'

export const isFinal = (meta = docState.meta) => !!meta?.settings?.final
/** הקובץ בשימוש במקום אחר, והחיבור נפתח לקריאה בלבד (io/fileops/inuse.js) */
const reading = () => !!docState.tab?.away && docState.tab.away.mode !== 'merge'
export const isReadOnly = () => isFinal() || reading()
const finalIn = json => isFinal(JSON.parse(json))

export function setFinal(on) {
  if (on) docState.meta.settings.final = true
  else delete docState.meta.settings.final
  editorHooks.metaChanged()
}

let told = 0
function tell() {
  if (Date.now() - told < 1500) return
  told = Date.now()
  if (reading()) {
    const run = () => import('../ui/shell/inusebar.js').then(m => m.editCopy())
    services.toast('הקובץ בשימוש במקום אחר, והחיבור פתוח לקריאה בלבד', [{ label: 'עריכה בעותק', run }], 6000)
    return
  }
  services.toast('המסמך סומן כסופי ואינו משתנה', [{ label: 'עריכה בכל זאת', run: () => setFinal(false) }], 6000)
}

/** האם לדחות את השינוי. הגדרות שכבר השתנו לפניו חוזרות למה שהיו @param {any} tr */
export function refusesEdit(tr) {
  if (!tr.docChanged || tr.getMeta('fromOutside')) return false
  const settings = tr.steps.filter(s => s instanceof MetadataStep)
  if (settings.length) {
    const { before } = settings[0]
    // הסימון עצמו והסרתו מותרים, גם בביטול ובחזרה
    if (!reading() && (!finalIn(before) || !finalIn(settings.at(-1).after))) return false
    adoptMeta(docState.meta, before)
  } else if (!isReadOnly() || tr.getMeta('addToHistory') === false) return false
  tell()
  return true
}

const EDIT_GROUPS = new Set(
  'תווים,פסקה,גופן,סגנונות,כותרות,עיצוב תורני,רשימות,הוספה,ליטוש,עימוד,עיצוב,הפניות,טבלה,תמונה,סימן מים,רקע העמוד,מספרי שורות,פריסה,כותרות העמוד,מספר עמוד'.split(
    ','
  )
)
const READ_ONLY = new Set([
  'styles_pane',
  'dibur_help',
  'format_copy',
  'check_page_objects',
  'table_gridlines',
  'image_save',
  // תבניות עימוד: נשמרות מחוץ למסמך
  'layout_save_mine',
  'layout_wizard',
  'layout_maker',
  'layout_doc_template',
  'layout_import_mine'
])
// פקודות עריכה בקבוצות "סקירה", "הערות" ו"ביאורים"
const ALSO =
  /^(comment_(add|reply|done|delete)|lang_|notes_(form|to_|split$)|brackets_to_notes|(typed|style)_to_notes|footnote_dialog|side_heading|note_(nested|mark|delete)$)/
/** פקודת עריכה במסמך סופי או פתוח לקריאה: הודעה מיד, ולא אחרי שממלאים את החלון שלה @param {{ id: string, group: string }} command */
export function finalBlocks({ id, group }) {
  if (!isReadOnly()) return false
  const edits = ALSO.test(id) || (EDIT_GROUPS.has(group) && !READ_ONLY.has(id) && !id.startsWith('table_select_'))
  if (edits) tell()
  return edits
}
