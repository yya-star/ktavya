// @ts-check
// לחיצה בשוליים הימניים בוחרת את השורה שלידה, כמו ב־Word: גרירה – כמה שורות, לחיצה כפולה – הפסקה,
// שלוש לחיצות – כל החיבור, ו־Shift מרחיב את הבחירה הקיימת. ליד טבלה נבחרת השורה שלה.
// הכפתור "+ כותרת צד" שמופיע בשוליים נשאר כפתור, וגרירה ממנו בוחרת שורות (pagewrite/margin.js).
import { TextSelection } from 'prosemirror-state'
import { runCommand } from '../commands.js'
import { docState } from '../ctx/doc.js'

const INSIDE = 2
const CELL = 12 // מעבר לגבול הטבלה ולשולי התא

/** הלחיצה בשוליים שלצד הטקסט, ולא על משהו שמצויר בהם @param {MouseEvent} e */
export const inMargin = e => {
  const view = docState.view
  return (
    !!view?.editable &&
    !docState.meta?.leaflet &&
    e.target === view.dom.parentElement &&
    e.clientX > view.dom.getBoundingClientRect().right
  )
}

/** השורה שבגובה y @param {any} view @param {number} y @returns {{ from: number, to: number, $at: any } | null} */
function lineAt(view, y) {
  const at = view.posAtCoords({ left: view.dom.getBoundingClientRect().right - INSIDE, top: y })
  if (!at) return null
  const $at = view.state.doc.resolve(at.pos)
  if (!$at.parent.isTextblock) return null
  const block = view.nodeDOM($at.before())
  // בטורים יש לפסקה מלבן לכל טור
  const box = [...(block?.getClientRects?.() || [])].find(r => r.top <= y && r.bottom >= y)
  if (!box) return null
  const ends = [box.right - INSIDE, box.left + INSIDE].map(left => view.posAtCoords({ left, top: y })?.pos)
  if (ends.some(pos => pos == null || pos < $at.start() || pos > $at.end())) return null
  return { from: Math.min(...ends), to: Math.max(...ends), $at }
}

/** @param {MouseEvent} e */
export function selectLines(e) {
  const view = docState.view,
    right = view.dom.getBoundingClientRect().right,
    cell = document.elementFromPoint(right - CELL, e.clientY)?.closest('td, th'),
    line = lineAt(view, e.clientY)
  if (!line && !cell) return
  e.preventDefault()
  view.focus()
  const choose = (from, to) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)))
  if (e.detail >= 3) return runCommand('select_all')
  if (cell && view.dom.contains(cell)) {
    const { pos } = TextSelection.near(view.state.doc.resolve(view.posAtDOM(cell, 0))).$from
    choose(pos, pos)
    return runCommand('table_select_row')
  }
  if (e.detail === 2) return choose(line.$at.start(), line.$at.end())
  const first = e.shiftKey ? { from: view.state.selection.anchor, to: view.state.selection.anchor } : line
  const reach = now =>
    now.from < first.from ? choose(first.to, now.from) : choose(first.from, Math.max(first.to, now.to))
  reach(line)
  const move = ev => {
    const now = view.isDestroyed ? null : lineAt(view, ev.clientY)
    if (now) reach(now)
  }
  const up = () => {
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up, true)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up, true)
}

/** @param {HTMLElement} paper */
export function installMarginSelect(paper) {
  paper.addEventListener('mousedown', e => {
    if (!e.button && !e.ctrlKey && !e.altKey && inMargin(e)) selectLines(e)
  })
}
