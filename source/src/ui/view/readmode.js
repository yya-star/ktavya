// @ts-check
// מצב קריאה: רק העמודים על המסך, בלי סרגלים ובלי עריכה. מדפדפים במקשים, בגלגלת או בלחיצה בצד הדף, ו־Esc מחזיר לכתיבה
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { plPrintPages } from '../pages/printlayout.js'
import { isFullScreen, setFullScreen } from './fullscreen.js'
import { livePagesText, pagesNow } from './pagenow.js'

/** ההעדפות שמצב הקריאה משנה, ומוחזרות ביציאה */
const KEPT = [
  'view',
  'writeLayout',
  'zoom',
  'zoomFit',
  'fitWriting',
  'fillWriting',
  'fitSinglePage',
  'spread',
  'pageFit',
  'pageZoom'
]
const WHEEL_WAIT = 350

/** @type {null | { saved: Record<string, any>, cols: number, page: number, stop: AbortController, bar: HTMLElement,
 *   label: HTMLElement, wheel: number }} */
let on = null
export const isReading = () => !!on

// דפי הכתיבה הם העמודים במסמך Word ובפריסת הדפסה; בשאר – עימוד הספר, ושם אפשר גם שני עמודים יחד
const writingSource = () => !!docState.meta?.word || plPrintPages()

function show(page) {
  const now = pagesNow()
  if (!on || !now) return
  const last = now.count - 1
  on.page = Math.max(0, Math.min(last, page - (page % on.cols)))
  now.goto(on.page)
  on.label.textContent = livePagesText(on.page, now.count)
}
const turn = dir => on && show(on.page + dir * on.cols)

async function layout(cols) {
  if (!on) return
  on.cols = cols
  if (writingSource()) services.ui.zoomFit('page')
  else await services.ui.manyPages(cols, 1)
  // הזום נקבע מיד, והעמודים מגיעים למקומם בציור הבא
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  show(on?.page || 0)
}

/** חלון, תפריט או הודעה שנפתחו מעל הדפים פועלים כרגיל */
const above = target => target instanceof Element && !!target.closest('.dlg-back,.menu,.toast')

const TURNS = {
  ArrowLeft: 1,
  ArrowRight: -1,
  ArrowDown: 1,
  ArrowUp: -1,
  PageDown: 1,
  PageUp: -1,
  ' ': 1,
  Enter: 1,
  Backspace: -1
}
function onKey(e) {
  if (document.querySelector('.dlg-back') || above(e.target)) return
  if (e.key === 'Escape') leaveReading()
  else if (e.key === 'Home') show(0)
  else if (e.key === 'End') show(Infinity)
  else if (e.key in TURNS && !([' ', 'Enter'].includes(e.key) && on?.bar.contains(e.target)))
    turn(e.key === ' ' && e.shiftKey ? -1 : TURNS[e.key])
  else {
    // קיצורי העריכה של רושם לא פועלים כאן; Tab וצירופי הדפדפן כרגיל
    if (!['Tab', 'Enter', ' ', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) e.stopPropagation()
    return
  }
  e.preventDefault()
  e.stopPropagation()
}
/** לחיצה בחצי השמאלי – לעמוד הבא, ובימני – לקודם */
function onPointer(e) {
  if (!on || above(e.target) || (e.target instanceof Node && on.bar.contains(e.target))) return
  e.preventDefault()
  e.stopPropagation()
  if (e.type === 'click' && e.button === 0) turn(e.clientX < innerWidth / 2 ? 1 : -1)
}
function onWheel(e) {
  if (!on || e.ctrlKey || above(e.target)) return
  e.preventDefault()
  if (Math.abs(e.deltaY) < 8 || performance.now() - on.wheel < WHEEL_WAIT) return
  on.wheel = performance.now()
  turn(e.deltaY > 0 ? 1 : -1)
}

function buildBar(label) {
  const button = (text, title, onclick) => el('button', { type: 'button', class: 'btn sm', title, onclick }, text)
  const two = writingSource()
    ? null
    : button('עמוד אחד או שניים', 'מעבר בין עמוד אחד לשני עמודים זה לצד זה', () => layout(on?.cols === 1 ? 2 : 1))
  return el(
    'div',
    { class: 'read-bar', role: 'toolbar', 'aria-label': 'מצב קריאה' },
    el('b', { class: 'read-title' }, docState.meta.title || 'חיבור'),
    button('→ הקודם', 'העמוד הקודם (חץ ימינה)', () => turn(-1)),
    label,
    button('הבא ←', 'העמוד הבא (חץ שמאלה)', () => turn(1)),
    two,
    button('מסך מלא', 'הצגה על כל המסך', () => setFullScreen(!isFullScreen())),
    button('חזרה לעריכה', 'יציאה ממצב קריאה (Esc)', () => leaveReading())
  )
}

export async function enterReading() {
  if (on || !docState.meta) return false
  if (docState.meta.leaflet) {
    services.toast('מצב קריאה זמין בחיבורים, לא בעלון.')
    return false
  }
  const p = userPrefs.prefs,
    saved = Object.fromEntries(KEPT.map(k => [k, p[k]])),
    start = pagesNow()?.visible() ?? 0,
    label = el('span', { class: 'read-page', role: 'status' }),
    stop = new AbortController()
  on = { saved, cols: 1, page: start, stop, label, wheel: 0, bar: buildBar(label) }
  document.body.append(on.bar)
  document.body.classList.add('reading')
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  const listen = { capture: true, passive: false, signal: stop.signal }
  window.addEventListener('keydown', onKey, listen)
  for (const type of ['mousedown', 'click', 'dblclick', 'contextmenu']) window.addEventListener(type, onPointer, listen)
  window.addEventListener('wheel', onWheel, listen)
  window.addEventListener('pagehide', restore, { signal: stop.signal })
  document.addEventListener('fullscreenchange', () => layout(on?.cols || 1), { signal: stop.signal })
  if (writingSource()) {
    services.ui.setView('write')
    if (p.writeLayout !== 'pages') services.ui.writeLayout('pages')
  }
  const { w, h } = docState.meta.layout.page
  await layout(writingSource() || innerWidth / innerHeight < (2 * w) / h ? 1 : 2)
  return true
}

function restore() {
  if (on) Object.assign(userPrefs.prefs, on.saved)
  userPrefs.savePrefs()
}
export function leaveReading() {
  if (!on) return
  const { page, stop, bar, saved } = on,
    wrote = pagesNow()?.source === 'writing'
  stop.abort()
  bar.remove()
  document.body.classList.remove('reading')
  if (!!userPrefs.prefs.spread !== !!saved.spread) services.pv.toggleSpread()
  const view = saved.view
  Object.assign(userPrefs.prefs, saved, { view: userPrefs.prefs.view })
  on = null
  services.ui.setView(view)
  setFullScreen(false)
  // נשארים בעמוד שקראו בו
  requestAnimationFrame(() => {
    if (wrote || view === 'pages') pagesNow()?.goto(page)
    docState.view.focus()
  })
}
