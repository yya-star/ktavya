// @ts-check
// איך השינויים מוצגים: 'all' – כל הסימונים, 'final' – הנוסח הסופי, 'original' – הנוסח לפני השינויים. העדפה של המשתמש, ולא
// חלק מהמסמך. בעורך ההסתרה היא ב־CSS (styles/57-track.css); העמודים מעומדים מהנוסח שמוצג, כך שטקסט מוסתר לא תופס מקום.
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { userPrefs } from '../../ctx/prefs.js'
import { docState } from '../../ctx/doc.js'
import { events } from '../../ctx/events.js'
import { services } from '../../ctx/services.js'
import { changeOf } from './marks.js'
import { hasChanges, resolvedDoc } from './resolve.js'

export const DISPLAYS = /** @type {const} */ ({ all: 'כל הסימונים', final: 'ללא סימונים', original: 'מקורי' })
/** @typedef {keyof typeof DISPLAYS} Display */

/** בזמן ההדפסה: תצוגה אחרת, בלי לשנות את הבחירה של המשתמש @type {Display | null} */
let forced = null
/** @returns {Display} */
export const display = () =>
  forced || (Object.hasOwn(DISPLAYS, userPrefs.prefs?.trackView) ? userPrefs.prefs.trackView : 'all')

export function paintDisplay() {
  const now = display()
  document.body.classList.toggle('tc-final', now === 'final')
  document.body.classList.toggle('tc-original', now === 'original')
}

/** @param {Display} next */
export function setDisplay(next) {
  if (next === display()) return
  userPrefs.prefs.trackView = next
  userPrefs.savePrefs()
  paintDisplay()
  events.emit('ribbon')
  redraw()
}

/** המספור של הביאורים והעימוד תלויים במה שמוצג */
function redraw() {
  const { view } = docState
  if (!view || !hasChanges(view.state.doc)) return
  view.dispatch(view.state.tr.setMeta('metaChanged', true).setMeta('addToHistory', false))
  events.emit('meta')
  services.pv?.schedule()
}

/** הדפסה לפי ההגדרה: כמו בתצוגה, או תמיד הנוסח הסופי @template T @param {() => Promise<T>} print @returns {Promise<T>} */
export async function printedDisplay(print) {
  const { view } = docState
  if (userPrefs.prefs.trackPrint !== 'final' || display() === 'final' || !view || !hasChanges(view.state.doc))
    return print()
  const force = value => {
    forced = value
    paintDisplay()
    redraw()
  }
  force('final')
  try {
    return await print()
  } finally {
    force(null)
  }
}

/** הצומת לא נראה בתצוגה הנוכחית @param {any} node */
export function isShownOut(node) {
  const now = display()
  return now !== 'all' && !!changeOf(node, now === 'final' ? 'del' : 'ins')
}

const writingOnPage = () => userPrefs.prefs?.view === 'pages' && userPrefs.prefs.onPage && !docState.meta?.word
/** המסמך שמעמדים. בכתיבה על הדף המקום של כל אות חייב להתאים לעורך, ולכן שם ההסתרה היא ב־CSS בלבד
 * @param {import('prosemirror-model').Node} doc */
export function shownDoc(doc) {
  const now = display()
  return now === 'all' || writingOnPage() ? doc : resolvedDoc(doc, now === 'final')
}

/** פסקאות שכל מה שיש בהן מוסתר, וגם הסוף שלהן: בעורך הן לא תופסות מקום @type {{ doc?: any, now?: string, set?: any }} */
let last = {}
function hiddenParagraphs(doc) {
  const now = display()
  if (now === 'all' || !hasChanges(doc)) return null
  if (last.doc === doc && last.now === now) return last.set
  const decos = []
  doc.descendants((node, pos) => {
    if (!hasChanges(node)) return false
    if (!node.isTextblock) return !isShownOut(node)
    if (isShownOut(node) && node.children.every(isShownOut))
      decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'tc-gone' }))
    return false
  })
  last = { doc, now, set: DecorationSet.create(doc, decos) }
  return last.set
}
export const trackDisplayPlugin = new Plugin({ props: { decorations: state => hiddenParagraphs(state.doc) } })
