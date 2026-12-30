// @ts-check
// מברשת הגבולות: כשהיא פועלת, לחיצה ליד צד של תא מציירת את הגבול הזה, וגרירה ממשיכה לצדדים הבאים. Esc מסיים.
import { Plugin } from 'prosemirror-state'
import { TableGrid } from '../doc/tablegrid.js'
import { cellPlace, isRtl } from './tablewidth.js'

const NEAR = 12 // המרחק מהקו, בפיקסלים
/** @type {{ line: () => string, step: (tr: any, ctx: any, choice: any) => any } | null} */
let brush = null

export const painting = () => !!brush
/** @param {any} view @param {typeof brush} next */
export function setPainting(view, next) {
  brush = next
  view.dispatch(view.state.tr) // סמן העכבר והכפתור בסרגל מתעדכנים
}

/** הצד הקרוב לעכבר @returns {{ cell: Element, side: string } | null} */
function sideAt(view, e) {
  const cell = e.target instanceof Element ? e.target.closest('td, th') : null
  if (!cell || !view.dom.contains(cell) || cell.closest('.pw-w')) return null
  const r = cell.getBoundingClientRect(),
    rtl = isRtl(cell)
  const far = {
    top: e.clientY - r.top,
    bottom: r.bottom - e.clientY,
    [rtl ? 'start' : 'end']: r.right - e.clientX,
    [rtl ? 'end' : 'start']: e.clientX - r.left
  }
  const side = Object.keys(far).reduce((best, s) => (far[s] < far[best] ? s : best), 'top')
  return far[side] <= NEAR ? { cell, side } : null
}

function draw(view, e) {
  const hit = sideAt(view, e),
    place = hit && cellPlace(view, hit.cell)
  if (!hit || !place || !brush) return
  const grid = new TableGrid(view.state.doc.nodeAt(place.table)),
    cell = grid.cellAt(place.cell - place.table - 1)
  if (!cell) return
  const ctx = { grid, rect: grid.rectOf([cell]), start: place.table + 1 },
    tr = brush.step(view.state.tr, ctx, { [hit.side]: brush.line() })
  if (tr.docChanged) view.dispatch(tr)
}

export const borderPainterPlugin = new Plugin({
  props: {
    attributes: () => (brush ? { class: 'border-paint' } : {}),
    handleKeyDown(view, e) {
      if (e.key !== 'Escape' || !brush) return false
      setPainting(view, null)
      return true
    },
    handleDOMEvents: {
      mousedown(view, e) {
        if (!brush || e.button !== 0 || !view.editable) return false
        // הלחיצה מציירת ואינה מזיזה את הסמן, וגם לא גוררת קו עמודה
        e.preventDefault()
        draw(view, e)
        return true
      },
      mousemove(view, e) {
        if (!brush || e.buttons !== 1) return false
        draw(view, e)
        return true
      }
    }
  }
})
