// @ts-check
// מעבר במקלדת בין אזורי החלון, כמו F6 ב־Word: הטקסט, החלונית הימנית, העימוד או התוסף, שורת המצב והסרגל
import { docState } from '../../ctx/doc.js'

const AREAS = ['.editor-pane, .desk-pane', '.outline', '.pages-pane, .plugin-dock', '.status', '.ribbon-tabs']
const FIELDS = 'button, input, select, textarea, a[href], [tabindex]'

/** @param {Element} box @returns {HTMLElement | undefined} */
const firstField = box =>
  /** @type {HTMLElement[]} */ (Array.from(box.querySelectorAll(FIELDS))).find(
    f => f.tabIndex >= 0 && f.getClientRects().length && !f.matches(':disabled')
  )

/** @param {1 | -1} dir */
export function cyclePanes(dir) {
  const areas = AREAS.map(selector =>
      [...document.querySelectorAll(selector)].find(n => n.getClientRects().length)
    ).filter(a => a && (a.matches('.editor-pane') || firstField(a))),
    here = areas.findIndex(a => a?.contains(document.activeElement)),
    next = areas[(Math.max(0, here) + dir + areas.length) % areas.length]
  if (!next) return false
  if (next.matches('.editor-pane')) docState.activeView().focus()
  else /** @type {HTMLElement | null} */ (next.querySelector('.rtab.active') || firstField(next))?.focus()
  return true
}
