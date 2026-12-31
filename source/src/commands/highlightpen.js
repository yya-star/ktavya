// @ts-check
// מרקר, כמו ב־Word: על טקסט מסומן – צובע אותו; בלי סימון – העכבר הופך למרקר, וכל טקסט שמסמנים בו נצבע,
// עד Esc או לחיצה נוספת. "ללא מרקר" בלי סימון – המרקר מוחק את הצבע מהטקסט שמסמנים.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { services } from '../ctx/services.js'
import { schema } from '../doc/schema.js'
import { removeMarkType, setMarkAttr } from './format.js'
import { releasePainter } from './painter.js'
import { V, def } from './registry.js'
import { canWrite } from './transaction.js'

const mark = schema.marks.highlight
const ERASE = 'none'
/** last – הצבע שבכפתור; on – הצבע שהעכבר צובע בו עכשיו, או null כשהמרקר כבוי
 * @type {{ last: string, on: string | null }} */
export const highlighter = { last: '#ffe94d', on: null }

/** @param {string} color צבע, או none למחיקה */
function paint(color) {
  if (color === ERASE) removeMarkType(mark)
  else setMarkAttr(mark, { color })
}

const closeStep = () => docState.view.dispatch(docState.view.state.tr.setMeta('closeHistory$', true))
/** מה שסומן עכשיו בעכבר נצבע, והסימון יורד כדי שיראו את הצבע. כל צביעה היא צעד ביטול */
function paintSelection() {
  const view = V()
  if (!highlighter.on || !canWrite(view) || view.state.selection.empty) return
  closeStep()
  paint(highlighter.on)
  closeStep()
  if (view.state.selection instanceof TextSelection)
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.selection.to)))
}

// הסימון מתחיל בטקסט או בשוליים שלידו (editor/marginselect.js); מותר לשחרר את העכבר גם מחוץ לו
const inText = e =>
  e.target instanceof Element && (!!e.target.closest('.ProseMirror') || e.target === docState.view.dom.parentElement)
let dragging = false
const down = e => {
  if (docState.painterOn) return releasePen() // מברשת העיצוב שנבחרה אחרי המרקר באה במקומו
  dragging = e.button === 0 && inText(e)
}
const up = () => {
  if (dragging) setTimeout(paintSelection, 0)
  dragging = false
}
const key = e => {
  if (e.key !== 'Escape' || document.querySelector('.menu, .dlg-back')) return
  e.preventDefault()
  e.stopPropagation() // המקש מכבה את המרקר, ואינו סוגר גם את הביאור שעובדים בו
  releasePen()
}

/** @param {string | null} color */
function hold(color) {
  if (!!color !== !!highlighter.on) {
    const change = color ? 'addEventListener' : 'removeEventListener'
    document[change]('mousedown', down, true)
    document[change]('mouseup', up, true)
    document[change]('keydown', key, true)
  }
  highlighter.on = color
  document.body.classList.toggle('pen-on', !!color)
  document.body.classList.toggle('pen-erase', color === ERASE)
  events.emit('selection')
}
export const releasePen = () => hold(null)

/** בחירת צבע מהרשימה: צובעת את הסימון, ובלי סימון – מפעילה את המרקר @param {string} color */
export function usePen(color) {
  const view = V()
  if (color !== ERASE) highlighter.last = color
  if (!canWrite(view)) return
  if (!view.state.selection.empty) {
    if (highlighter.on) hold(color)
    return paint(color)
  }
  if (docState.painterOn) releasePainter()
  hold(color)
  view.focus()
  services.toast(
    color === ERASE
      ? 'סמנו בעכבר טקסט, והמרקר יימחק ממנו. Esc לסיום'
      : 'המרקר פעיל: כל טקסט שתסמנו בעכבר ייצבע. Esc או לחיצה נוספת על המרקר לסיום'
  )
}

def(
  'highlight_pen',
  'מרקר',
  'תווים',
  () => {
    if (!canWrite(V())) return false
    if (highlighter.on) releasePen()
    else usePen(highlighter.last)
    return true
  },
  {
    key: 'Mod-Alt-h',
    desc: 'צובע את הטקסט המסומן. בלי סימון – העכבר נשאר מרקר עד Esc',
    active: () => !!highlighter.on
  }
)
