// מברשת עיצוב: מעתיקה את עיצוב התווים והפסקה ומחילה על הבחירה הבאה. לחיצה כפולה נועלת אותה עד Esc.
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { services } from '../ctx/services.js'
import { HINT_KEYS } from '../doc/wordhints.js'
import { isLook, removeLook } from './clearformat.js'
import { V, def } from './registry.js'
import { firstMarks, spansOf, wordAt } from './textrange.js'

/** fmt – העיצוב שהועתק; sticky – המברשת נעולה */
export const painter = { fmt: null, sticky: false }

// מה ששייך לפסקה עצמה ולמקום שלה בעמוד, ולא לעיצוב
const NOT_LOOK = new Set(['id', 'wl', 'li', 'breakBefore', 'nudge', 'track', 'cols', 'tpl'])
// עיצוב שאין לו מקבילה במסמך Word
const NOT_WORD = new Set([...HINT_KEYS, 'dropcap', 'lead', 'leadEnd'])

/** עיצוב הפסקה מועתק כשהיא מסומנת כולה או כשרק הסמן בתוכה, ולא מחלק ממנה – כמו ב־Word */
export function copyFormat() {
  const { state } = V(),
    { $from, to, empty } = state.selection,
    block = $from.parent
  const isBlock = ['paragraph', 'heading'].includes(block.type.name)
  const whole = empty || ($from.parentOffset === 0 && to >= $from.end())
  const attrs = Object.entries(block.attrs).filter(
    ([key]) => !NOT_LOOK.has(key) && (key !== 'numbered' || block.type.name === 'heading')
  )
  painter.fmt = {
    marks: firstMarks(state).filter(isLook),
    para: isBlock && whole ? { type: block.type, attrs: Object.fromEntries(attrs) } : null,
    tab: docState.tab
  }
  return painter.fmt
}

/** עיצוב הפסקה כפי שמתאים לחיבור הפתוח */
function paraLook({ para, tab }) {
  const { meta } = docState,
    attrs = { ...para.attrs }
  if (meta.word) for (const key of NOT_WORD) delete attrs[key]
  if (tab !== docState.tab) {
    delete attrs.wnum // מספרי הרשימות של Word שייכים למסמך שלהם
    if (attrs.style && !meta.styles.para[attrs.style]) attrs.style = null
  }
  return attrs
}

/** הפסקאות שמסומנות כולן, או הפסקה שהסמן בתוכה */
function paintParagraphs(tr, state, spans) {
  const { type } = painter.fmt.para,
    { empty } = state.selection,
    attrs = paraLook(painter.fmt)
  for (const [from, to] of spans)
    state.doc.nodesBetween(from, to, (node, pos, parent, index) => {
      if (node.type.name === 'note') return false
      if (!node.isTextblock) return true
      if (!empty && (from > pos + 1 || to < pos + node.nodeSize - 1)) return false
      if (node.type === type) tr.setNodeMarkup(pos, null, { ...node.attrs, ...attrs })
      // כותרת לפסקה ולהפך – רק כשהפסקה סומנה כולה, ולא בלחיצה על מילה
      else if (!empty && parent.canReplaceWith(index, index + 1, type))
        tr.setNodeMarkup(pos, type, { ...attrs, id: node.attrs.id, dir: attrs.dir ?? node.attrs.dir })
      return false
    })
}

export function pasteFormat() {
  if (!painter.fmt) {
    services.toast('אין עיצוב מועתק. סמנו טקסט מעוצב ולחצו על מברשת העיצוב (Ctrl+Shift+C)')
    return false
  }
  const view = V(),
    { state } = view,
    { selection, tr } = state,
    { marks, para } = painter.fmt
  const word = wordAt(state, true)
  const spans = selection.empty ? (word ? [word] : []) : spansOf(selection)
  for (const [from, to] of spans) {
    removeLook(tr, from, to)
    for (const mark of marks) tr.addMark(from, to, mark)
  }
  if (para && view === docState.view) paintParagraphs(tr, state, spansOf(selection))
  if (!spans.length) tr.setStoredMarks([...selection.$from.marks().filter(mark => !isLook(mark)), ...marks])
  view.dispatch(tr)
  view.focus()
  return true
}

function hold(on, sticky = false) {
  docState.painterOn = on
  painter.sticky = sticky
  document.body.classList.toggle('painter-on', on)
  events.emit('selection')
}
export const releasePainter = () => hold(false)

/** לחיצה כפולה על המברשת: היא נשארת פעילה לכמה מקומות */
export function lockPainter() {
  copyFormat()
  hold(true, true)
  services.toast('מברשת העיצוב נעולה: כל טקסט שתסמנו יקבל את העיצוב, עד Esc או לחיצה נוספת על המברשת')
}

def(
  'format_painter',
  'מברשת עיצוב (העתקת עיצוב לטקסט אחר)',
  'תווים',
  () => {
    if (docState.painterOn) {
      releasePainter()
      return true
    }
    copyFormat()
    hold(true)
    services.toast('מברשת עיצוב: סמנו את הטקסט שיקבל את העיצוב (Esc לביטול). לחיצה כפולה – לכמה מקומות')
    return true
  },
  { icon: '🖌', active: () => !!docState.painterOn }
)
def(
  'format_copy',
  'העתקת עיצוב',
  'תווים',
  () => {
    copyFormat()
    services.toast('העיצוב הועתק. Ctrl+Shift+V מחיל אותו על הבחירה')
    return true
  },
  { key: 'Mod-Shift-c', icon: '🖌' }
)
def('format_paste', 'הדבקת עיצוב', 'תווים', () => pasteFormat(), { key: 'Mod-Shift-v', icon: '🖌' })
