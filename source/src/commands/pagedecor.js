// @ts-check
// רקע העמוד (סימן מים, צבע, גבולות), מספרי שורות וקווי רשת. הציור עצמו: layout/decor
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { events } from '../ctx/events.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { DECOR_ICONS } from '../ui/decoricons.js'
import { clearBorder } from '../doc/borderroom.js'
import { LINES, MARK_PRESETS, TEXT_MARK, decorOf, setDecor } from '../doc/pagedecor.js'
import { def } from './registry.js'
import { curBlock, setParaAttrs } from './format.js'

/** בעלון לכל עמוד יש רקע ומסגרת משלו */
function ready() {
  if (docState.meta && !docState.meta.leaflet) return true
  if (docState.meta) services.toast('בעלון הרקע והמסגרת נקבעים בלשונית "עלון".')
  return false
}
/** משנה חלק אחד של רקע העמוד; null מכבה אותו
 * @param {'mark' | 'border' | 'color' | 'lines'} part @param {any} value */
export function applyDecor(part, value) {
  if (!ready()) return false
  setDecor(docState.meta, part, value)
  if (part === 'border') clearBorder(docState.meta, value)
  editorHooks.metaChanged()
  return true
}
const now = () => decorOf(docState.meta)
const open = load => () => ready() && load().then(run => run())

// ---------- סימן מים ----------
const MARK = 'סימן מים'
for (const [id, text] of MARK_PRESETS)
  def(id, 'סימן מים: ' + text, MARK, () => applyDecor('mark', { ...TEXT_MARK, text }), {
    short: text,
    icon: DECOR_ICONS.watermark,
    active: () => /** @type {any} */ (now().mark)?.text === text
  })
def(
  'watermark_custom',
  'סימן מים מותאם…',
  MARK,
  open(() => import('../ui/dialogs/watermark.js').then(m => m.watermarkDialog)),
  {
    icon: DECOR_ICONS.watermark,
    desc: 'טקסט או תמונה מאחורי הטקסט של כל העמודים: גופן, גודל, צבע, שקיפות וכיוון'
  }
)
def(
  'watermark_remove',
  'הסרת סימן המים',
  MARK,
  () => {
    if (now().mark) return applyDecor('mark', null)
    services.toast('אין סימן מים בחיבור.')
    return false
  },
  { icon: DECOR_ICONS.watermarkOff }
)

// ---------- צבע וגבולות ----------
const PAGE = 'רקע העמוד'
def(
  'page_color',
  'צבע עמוד…',
  PAGE,
  open(() => import('../ui/dialogs/pagecolor.js').then(m => m.pageColorDialog)),
  {
    icon: DECOR_ICONS.color,
    desc: 'צבע לרקע של כל העמודים. הצבע מוצג על המסך, ומודפס רק אם בוחרים בכך'
  }
)
def(
  'page_color_print',
  'להדפיס את צבע העמוד',
  PAGE,
  () => {
    const { color } = now()
    if (color) return applyDecor('color', { ...color, print: !color.print })
    services.toast('לא נבחר צבע לעמוד.')
    return false
  },
  { icon: DECOR_ICONS.color, active: () => !!now().color?.print }
)
def(
  'page_borders',
  'גבולות עמוד…',
  PAGE,
  open(() => import('../ui/dialogs/pageborder.js').then(m => m.pageBorderDialog)),
  {
    icon: DECOR_ICONS.border,
    desc: 'מסגרת סביב העמודים: סוג הקו, עובי, צבע, מרחק ובאילו עמודים. יש גם מסגרות מעוטרות',
    active: () => !!now().border
  }
)

// ---------- מספרי שורות ----------
const NUMBERS = 'מספרי שורות'
/** @type {[string, string, string, string][]} */
const MODES = [
  ['line_numbers_cont', 'cont', 'רציף בכל החיבור', 'מספור אחד מתחילת החיבור עד סופו'],
  ['line_numbers_page', 'page', 'מתחיל מחדש בכל עמוד', 'בכל עמוד המספור מתחיל מחדש'],
  ['line_numbers_section', 'section', 'מתחיל מחדש בכל מקטע', 'אחרי כל מעבר מקטע המספור מתחיל מחדש']
]
def('line_numbers_none', 'מספרי שורות: ללא', NUMBERS, () => applyDecor('lines', null), {
  short: 'ללא',
  icon: DECOR_ICONS.linesOff,
  active: () => !now().lines
})
for (const [id, mode, name, desc] of MODES)
  def(id, 'מספרי שורות: ' + name, NUMBERS, () => applyDecor('lines', { ...LINES, ...now().lines, mode }), {
    short: name,
    desc,
    icon: DECOR_ICONS.lines,
    active: () => now().lines?.mode === mode
  })
def(
  'line_numbers_options',
  'אפשרויות מספור שורות…',
  NUMBERS,
  open(() => import('../ui/dialogs/linenumbers.js').then(m => m.lineNumbersDialog)),
  { icon: DECOR_ICONS.lines, desc: 'מספר התחלה, כל כמה שורות להציג מספר, והמרחק מהטקסט' }
)
def(
  'line_numbers_skip',
  'ללא מספור שורות לפסקה זו',
  NUMBERS,
  () => {
    if (docState.activeInner) {
      services.toast('שורות של הערות אינן ממוספרות.')
      return false
    }
    return setParaAttrs({ noLineNum: curBlock()?.attrs.noLineNum ? null : true })
  },
  {
    icon: DECOR_ICONS.linesOff,
    desc: 'השורות של הפסקה, או של הפסקאות המסומנות, לא ממוספרות ולא נספרות',
    active: () => !!curBlock()?.attrs.noLineNum
  }
)

// ---------- קווי רשת ----------
const showGrid = () => document.body.classList.toggle('show-grid', userPrefs.prefs?.viewGrid === true)
def(
  'view_grid',
  'קווי רשת',
  'תצוגה',
  () => {
    userPrefs.prefs.viewGrid = userPrefs.prefs.viewGrid !== true
    userPrefs.savePrefs()
    showGrid()
    events.emit('ribbon')
    return true
  },
  {
    icon: DECOR_ICONS.grid,
    desc: 'רשת של חצי ס״מ על העמודים, על המסך בלבד. היא לא מודפסת',
    active: () => userPrefs.prefs?.viewGrid === true
  }
)

/** מה שקבוע על המסך: הרשת, וצבע העמוד בכתיבה רציפה, שאין בה עמודים @param {HTMLElement} paper */
export function installPageBackdrop(paper) {
  showGrid()
  const color = () => {
    const c = now().color?.c
    paper.classList.toggle('page-colored', !!c)
    paper.style.setProperty('--page-color', c || '')
  }
  for (const event of ['decor', 'meta', 'tab']) events.on(event, color)
}
