// @ts-check
// התאמת הזום למקום שעל המסך: רוחב העמוד, רוחב הטקסט, עמוד שלם או כמה עמודים. בחלון הכתיבה ובעימוד הספר
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { MM } from '../../util.js'
import { clampZoom } from './zoomscale.js'
import { hasColumns } from '../../io/fileops/tabs.js'
import { plPrintPages } from '../pages/printlayout.js'
import { pagesNow } from './pagenow.js'

/** @typedef {'width' | 'text' | 'page'} FitMode */
/** @typedef {import('../shell/workspace.js').Workspace} Workspace */

const AROUND = 32, // המקום שנשאר סביב העמוד
  PAGE_GAP = 16 // הרווח בין עמודים בעימוד הספר
const floor = z => clampZoom(Math.floor(z * 100) / 100)

/** מידות העמוד בפיקסלים, בזום 100% */
function pageBox() {
  const P = docState.meta.layout.page,
    side = (P.inner || 0) + (P.outer || 0) + (P.gutter || 0)
  return { w: P.w * MM, h: P.h * MM, text: Math.max(20, P.w - side) * MM }
}

/** הזום שמתאים את חלון הכתיבה למקום שלו; בכתיבה ברצף אין עמודים, ולכן שם תמיד לפי הרוחב
 * @param {Workspace} ws @param {FitMode} mode */
export function writingFit(ws, mode) {
  const pane = ws.editorPane,
    width = ws.paper.offsetWidth,
    room = pane.clientWidth - AROUND,
    paged = !!services.pageWrite?.active,
    { h, text } = pageBox()
  if (room < 30 || width < 50) return null
  if (paged && mode === 'text') return floor(room / text)
  const wide = room / width
  return floor(paged && mode === 'page' ? Math.min(wide, (pane.clientHeight - AROUND) / h) : wide)
}

/** בזום לרוחב הטקסט העמוד רחב מהחלון: הטקסט במרכז, והשוליים מחוץ למסך @param {Workspace} ws */
function centerText(ws) {
  const pane = ws.editorPane.getBoundingClientRect(),
    text = docState.view.dom.getBoundingClientRect()
  ws.editorPane.scrollLeft += (text.left + text.right - pane.left - pane.right) / 2
}

/** בטורים ההתאמה חד־פעמית: שבירת השורות שם תלויה בזום, ושינוי של רוחב החלון היה מזיז את סופי העמודים */
export const followsWindow = () => !hasColumns(docState.view.state.doc, docState.meta)

/** @param {Workspace} ws @param {FitMode} mode */
export function fitWriting(ws, mode) {
  const zoom = writingFit(ws, mode)
  if (zoom == null) return
  const page = mode === 'page' ? pagesNow()?.visible() : null
  userPrefs.prefs.zoomFit = followsWindow() ? mode : ''
  userPrefs.prefs.fillWriting = false
  ws.setWritingZoom(zoom)
  requestAnimationFrame(() => {
    if (mode === 'text') centerText(ws)
    if (page != null) pagesNow()?.goto(page)
  })
}

/** עימוד הספר: כמה עמודים שלמים זה לצד זה וזה מתחת לזה @param {Workspace} ws @param {FitMode} mode
 * @param {number} [cols] @param {number} [rows] @param {number} [page] העמוד שיישאר על המסך */
export function fitBook(ws, mode, cols = 1, rows = 1, page = ws.pv.currentPage()) {
  const pv = ws.pv,
    pane = ws.pagesPane,
    { w, h, text } = pageBox()
  if (cols > 1 !== !!userPrefs.prefs.spread) pv.toggleSpread()
  if (mode === 'width') return pv.fitWidth()
  const head = pv.wrap.offsetTop,
    width = pane.clientWidth - PAGE_GAP * (cols + 1),
    height = pane.clientHeight - head - PAGE_GAP * (rows + 1)
  if (mode === 'text') pv.setZoom(Math.floor((100 * width) / text) / 100)
  else pv.setZoom(Math.floor(100 * Math.min(width / (cols * w), height / (rows * h))) / 100)
  requestAnimationFrame(() => pv.gotoPage(page))
}

/** כמה עמודים יחד – בעימוד הספר, כי דפי הכתיבה תמיד זה מתחת לזה. בלי מספר: כמה שנכנסים בשורה אחת, לפחות שניים
 * @param {Workspace} ws @param {number} [cols] @param {number} [rows] */
export async function manyPages(ws, cols, rows = 1) {
  // כשדפי הכתיבה הם העמודים המודפסים, התמונה שלהם נבנית ליד הכתיבה (ui/pages/printpane.js)
  const view = plPrintPages() ? 'split' : 'pages',
    drawn = () => !!(ws.pv.state.result || ws.pv.sheets.count),
    page = pagesNow()?.visible() || 0
  if (userPrefs.prefs.view !== view) services.ui.setView(view)
  for (let i = 0; i < 100 && (!drawn() || ws.pv.state.running); i++) await new Promise(r => setTimeout(r, 50))
  if (userPrefs.prefs.view !== view || !drawn()) return
  if (!cols) {
    const { w, h } = pageBox(),
      zoom = (ws.pagesPane.clientHeight - ws.pv.wrap.offsetTop - 2 * PAGE_GAP) / h
    cols = Math.max(2, Math.floor((ws.pagesPane.clientWidth - PAGE_GAP) / (w * zoom + PAGE_GAP)))
  }
  fitBook(ws, 'page', cols, rows, page)
}
