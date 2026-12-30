// @ts-check
// שם לכל צעד ביטול, כדי שאפשר יהיה לבחור כמה צעדים לבטל יחד (הרשימה שליד כפתור הביטול, כמו ב־Word).
// הצעדים עצמם נשמרים בהיסטוריה של ProseMirror; כאן נשמרים רק השמות, ומספרם תמיד כמספר הצעדים.
import { Plugin, PluginKey } from 'prosemirror-state'
import { isHistoryTransaction, undo } from 'prosemirror-history'
import { ReplaceStep } from 'prosemirror-transform'
import { runningCommand } from '../commands/repeat.js'
import { docState } from '../ctx/doc.js'
import { MetadataStep } from './metastep.js'

/** text – מה שהוקלד, כשהצעד הוא הקלדה @typedef {{ name: string, text?: string }} UndoStep */
/** @type {PluginKey<{ undo: UndoStep[], redo: UndoStep[] }>} */
const key = new PluginKey('undoNames')
const TEXT_MAX = 24
const EVENTS = { paste: 'הדבקה', cut: 'גזירה', drop: 'גרירה' }

/** כמה צעדים יש בהיסטוריה, לביטול ולביצוע מחדש. המפתח של prosemirror-history לא מיוצא בחבילה */
const depths = state => {
  const h = state['history$']
  return { undo: h?.done.eventCount || 0, redo: h?.undone.eventCount || 0 }
}

/** @param {import('prosemirror-state').Transaction} tr */
const typed = tr =>
  tr.steps
    .map(s => (s instanceof ReplaceStep ? s.slice.content.textBetween(0, s.slice.content.size, ' ') : ''))
    .join('')

/** @param {import('prosemirror-state').Transaction} tr @returns {UndoStep} */
function nameOf(tr) {
  const command = runningCommand()
  if (command) return { name: command.short || command.name.replace(/…$/, '') }
  const event = EVENTS[tr.getMeta('uiEvent')]
  if (event) return { name: event }
  if (tr.steps.some(s => s instanceof MetadataStep)) return { name: 'הגדרות החיבור' }
  if (tr.steps.every(s => 'mark' in s)) return { name: 'עיצוב הטקסט' }
  if (!tr.steps.every(s => s instanceof ReplaceStep)) return { name: 'שינוי עיצוב' }
  const text = typed(tr)
  if (text) return { name: 'הקלדה', text }
  return { name: tr.doc.content.size < tr.before.content.size ? 'מחיקה' : 'הקלדה' }
}

export const undoNames = new Plugin({
  key,
  state: {
    init: () => ({ undo: [], redo: [] }),
    apply(tr, value, before, after) {
      if (!tr.docChanged) return value
      const was = depths(before),
        now = depths(after)
      let { undo: done, redo: undone } = value
      if (isHistoryTransaction(tr)) {
        if (now.undo < was.undo) {
          undone = [...undone, ...done.slice(now.undo).reverse()]
          done = done.slice(0, now.undo)
        } else {
          const back = was.redo - now.redo
          done = [...done, ...undone.slice(undone.length - back).reverse()]
          undone = undone.slice(0, undone.length - back)
        }
        return { undo: done, redo: undone }
      }
      if (now.undo > was.undo) done = [...done, nameOf(tr)]
      else {
        // המשך הקלדה באותו צעד: הטקסט מצטרף (לא תיקון אוטומטי שהצטרף לצעד, ולא שינוי שאינו נרשם)
        const own = tr.getMeta('addToHistory') !== false && !tr.getMeta('appendedTransaction'),
          last = own ? done.at(-1) : null,
          more = last?.text && last.text.length < TEXT_MAX && !runningCommand() ? typed(tr) : ''
        if (more) done = [...done.slice(0, -1), { ...last, text: last.text + more }]
      }
      // ההיסטוריה שומרת מספר צעדים מוגבל, והישנים נופלים ממנה
      return { undo: done.slice(-now.undo || done.length), redo: now.redo ? undone : [] }
    }
  }
})

/** מה יבוטל, מהאחרון לראשון @returns {string[]} */
export function undoSteps() {
  const list = key.getState(docState.view.state)?.undo || []
  return list
    .map(({ name, text }) => {
      if (!text?.trim()) return name
      const t = text.trim()
      return name + ' "' + (t.length > TEXT_MAX ? t.slice(0, TEXT_MAX) + '…' : t) + '"'
    })
    .reverse()
}
/** @param {number} count */
export function undoMany(count) {
  const { view } = docState
  for (let i = 0; i < count; i++) if (!undo(view.state, view.dispatch)) break
  view.focus()
  return true
}
