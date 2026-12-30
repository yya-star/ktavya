// @ts-check
// סרגל צף כמו ב־Word: אחרי סימון טקסט בעכבר מופיע לידו סרגל קטן עם כלי העיצוב השכיחים, והוא מופיע גם מעל
// תפריט הלחיצה הימנית. הסרגל מתבהר ונעלם כשהעכבר מתרחק, ונסגר בהקלדה, בגלילה, ב־Esc ובמעבר לחיבור אחר.
// בחירה מהמקלדת לא פותחת אותו. כיבוי: הגדרות › כתיבה ועריכה › "סרגל צף" (prefs.miniBar).
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { userPrefs } from '../../ctx/prefs.js'
import { inMargin } from '../../editor/marginselect.js'
import { editorAt } from '../editorat.js'
import { officeRibbon } from '../shell/ribbon/places.js'
import { closePanel } from '../shell/ribbon/panel.js'
import { updateActive } from '../shell/ribbon/special.js'
import { highlighter } from '../../commands/highlightpen.js'
import { isReading } from '../view/readmode.js'
import { barRows } from './parts.js'
import { besideMenu, besideSelection, distance, selectionBox } from './place.js'

const WAIT = 260 // לחיצה שלישית (בחירת פסקה) מגיעה לפני שהסרגל מופיע
const NEAR = 60
const FADE = 130
const USED = 700 // פקודה מהסרגל יכולה לגלול את הדף בעצמה
const POPUPS = '.menu, .ribbon-panel, .fp-box, .rsize-list'
const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']

/** @type {{ dom: HTMLElement, view: any, box: import('./place.js').Box, reach: number, used: number } | null} */
let bar = null
let pressed = null // העורך שהלחיצה הנוכחית התחילה בו
let timer = 0
let inside = false // הלחיצה האחרונה הייתה בסרגל

const wanted = () => userPrefs.prefs?.miniBar !== false && officeRibbon(userPrefs.prefs) && !isReading()
/** העורך שהבחירה מתחילה בו: בטקסט, או בשוליים שלצידו (editor/marginselect.js) */
const source = e => editorAt(e.target) || (inMargin(e) ? docState.view : null)
const popup = at => at instanceof Element && !!at.closest(POPUPS)
/** פתוח תפריט של הסרגל או תפריט הלחיצה הימנית שמתחתיו, או שמקלידים גודל */
const busy = () => !!document.querySelector(POPUPS) || !!bar.dom.querySelector('input:focus')
const ribbonEnd = () => document.querySelector('.ribbon')?.getBoundingClientRect().bottom || 0

export function hideMiniBar() {
  clearTimeout(timer)
  if (!bar) return
  const { dom } = bar
  bar = null
  if (dom.querySelector('[aria-expanded="true"]')) closePanel()
  dom.remove()
}

/** @param {any} view @param {Element | null} [image] התמונה שנלחצה @returns {import('./parts.js').Kind} */
function kindOf(view, image) {
  if (image) return image.classList.contains('img-shape') ? 'shape' : 'image'
  return view.state.selection.$anchorCell ? 'cells' : 'text'
}
const inTable = ({ $from }) =>
  Array.from({ length: $from.depth }, (_, i) => $from.node(i + 1).type.name).includes('table')

/** @param {any} view @param {import('./parts.js').Kind} kind
 * @param {(size: import('./place.js').Size) => { left: number, top: number } | null} spot */
function show(view, kind, spot) {
  hideMiniBar()
  const place = { note: view !== docState.view, table: inTable(view.state.selection) }
  const rows = barRows(kind, place).map(items => el('div', { class: 'mb-row' }, ...items.filter(Boolean)))
  const dom = el('div', { class: 'minibar', role: 'toolbar', 'aria-label': 'סרגל צף', dir: 'rtl' }, ...rows)
  document.body.append(dom)
  const at = spot({ w: dom.offsetWidth, h: dom.offsetHeight })
  if (!at) {
    dom.remove()
    return false
  }
  dom.style.left = Math.round(at.left) + 'px'
  dom.style.top = Math.round(at.top) + 'px'
  bar = { dom, view, box: dom.getBoundingClientRect(), reach: Infinity, used: 0 }
  updateActive()
  return true
}

/** הבחירה בעכבר הסתיימה @param {any} view @param {import('./place.js').Point} point */
function offer(view, point) {
  if (!view.dom.isConnected || !view.editable || docState.activeView() !== view) return
  const { selection, doc } = view.state
  const text = selection.$anchorCell || (selection.$cursor !== undefined && !selection.empty)
  if (!text || (!selection.$anchorCell && !doc.textBetween(selection.from, selection.to, ' ', ' ').trim())) return
  if (docState.painterOn || highlighter.on || document.querySelector(POPUPS + ', .dlg-back')) return
  const floor = ribbonEnd(),
    box = selectionBox(view, floor)
  if (box) show(view, kindOf(view), size => besideSelection(box, point, size, floor))
}

/** מעל תפריט הלחיצה הימנית. aim – מה שנלחץ, ו־prepare שמעביר אליו את הבחירה (contextmenu.js)
 * @param {any} menu @param {{ view: any, image: Element | null, prepare: () => boolean }} aim */
export function miniBarOver(menu, { view, image, prepare }) {
  if (!wanted() || !view.editable) return
  // התפריט מקבל את מקומו הסופי מיד אחרי שנפתח (placeFloating)
  requestAnimationFrame(() => {
    if (!menu.isConnected) return
    const box = view.state.selection.empty ? null : selectionBox(view, ribbonEnd())
    if (!show(view, kindOf(view, image), size => besideMenu(menu.getBoundingClientRect(), box, size))) return
    menu._closed = () => {
      if (!inside || !prepare()) hideMiniBar()
    }
  })
}

function fade(e) {
  if (!bar) return
  const far = busy() ? 0 : distance({ x: e.clientX, y: e.clientY }, bar.box)
  // הסרגל נמדד מהמקום הקרוב ביותר שהעכבר כבר הגיע אליו
  bar.reach = Math.max(NEAR, Math.min(bar.reach, far + NEAR / 2))
  const seen = 1 - (far - bar.reach) / FADE
  if (seen <= 0.05) hideMiniBar()
  else bar.dom.style.opacity = seen < 1 ? seen.toFixed(2) : ''
}

function press(e) {
  inside = !!bar?.dom.contains(e.target)
  if (inside) {
    bar.used = Date.now()
    return
  }
  if (popup(e.target)) return
  hideMiniBar()
  pressed = e.button === 0 && wanted() && e.target instanceof Element ? source(e) : null
}

function release(e) {
  const view = pressed
  pressed = null
  if (view && e.button === 0) timer = setTimeout(() => offer(view, { x: e.clientX, y: e.clientY }), WAIT)
}

function key(e) {
  clearTimeout(timer)
  if (!bar || MODIFIERS.includes(e.key) || popup(e.target)) return
  if (e.key === 'Escape') {
    if (busy()) return // Esc סוגר קודם את מה שנפתח מהסרגל
    e.preventDefault()
    e.stopPropagation()
    bar.view.focus()
  } else if (bar.dom.contains(e.target)) return
  hideMiniBar()
}

export function installMiniBar() {
  addEventListener('mousedown', press, true)
  addEventListener('mouseup', release, true)
  addEventListener('mousemove', fade, true)
  addEventListener('keydown', key, true)
  // תו שמגיע בלי מקש (לוח סמלים, הכתבה, הרכבת תווים)
  addEventListener('beforeinput', e => bar?.view.dom.contains(e.target) && hideMiniBar(), true)
  addEventListener('dragstart', () => (pressed = null), true)
  addEventListener('resize', hideMiniBar)
  addEventListener('wheel', e => popup(e.target) || hideMiniBar(), { capture: true, passive: true })
  addEventListener(
    'scroll',
    e => {
      if (e.target instanceof Node && bar && Date.now() - bar.used > USED && e.target.contains(bar.view.dom))
        hideMiniBar()
    },
    true
  )
  // חלון שנפתח מפקודה בסרגל בא במקומו
  addEventListener('focusin', e => {
    if (bar && e.target instanceof Element && e.target.closest('.dlg-back')) hideMiniBar()
  })
  for (const change of ['tab', 'view-changed', 'ribbon']) events.on(change, hideMiniBar)
}
