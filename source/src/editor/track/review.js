// @ts-check
// מעבר בין שינויים, וקבלה ודחייה של השינוי שבסמן, של הבחירה או של כל המסמך. פועל על המסמך כולו גם כשהסמן בתוך ביאור.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { closeNote, openNoteById, rootPos } from '../notes.js'
import { KINDS } from './marks.js'
import { applyAll, applyChanges } from './apply.js'
import { changeAt, changesIn } from './list.js'
import { display, setDisplay } from './display.js'

/** @typedef {import('./list.js').Change} Change */

/** הבחירה במקומות של המסמך כולו */
function selected() {
  const { selection } = docState.activeView().state,
    note = docState.activeView() === docState.view ? null : docState.activeInner,
    shift = note ? rootPos(note) + 1 : 0
  return { from: selection.from + shift, to: selection.to + shift }
}

/** המעבר האחרון: בשינוי שאי אפשר לסמן (סוף פסקה) הסמן לא מגלה באיזה שינוי הוא נמצא */
let shown = { doc: null, from: -1, index: -1 }
const list = () => changesIn(docState.view.state.doc)

/** השינוי שהסמן עליו @returns {Change | null} */
function currentChange() {
  const { from, to } = selected()
  if (shown.doc === docState.view.state.doc && shown.from === from) return list()[shown.index]
  return changeAt(list(), from, to)
}

/** השינוי עדיין במקום שבו הרשימה הראתה אותו @param {Change} change */
export const isCurrent = change => list().includes(change)

/** @param {Change} change */
export function showChange(change) {
  const view = docState.view,
    { doc } = view.state
  if (userPrefs.prefs.view === 'pages' || userPrefs.prefs.view === 'notes') services.ui.setView('write')
  if (display() !== 'all') setDisplay('all')
  if (docState.activeInner) closeNote(docState.activeInner)
  const $from = doc.resolve(change.from)
  let depth = $from.depth
  while (depth && $from.node(depth).type.name !== 'note') depth--
  const inside = depth ? $from.start(depth) : 0
  if (inside) openNoteById($from.node(depth).attrs.id)
  const target = inside && docState.activeInner?.innerView ? docState.activeInner.innerView : view,
    shift = target === view ? 0 : inside
  const $a = target.state.doc.resolve(change.from - shift),
    $b = target.state.doc.resolve(change.to - shift)
  const selection =
    $a.parent.inlineContent && $b.parent.inlineContent
      ? TextSelection.create(target.state.doc, $a.pos, change.text === '¶' ? $a.pos : $b.pos)
      : TextSelection.near($a)
  target.dispatch(target.state.tr.setSelection(selection).scrollIntoView())
  target.focus()
  shown = { doc: docState.view.state.doc, from: selected().from, index: list().indexOf(change) }
}

const nothing = () => services.toast('אין במסמך שינויים שנרשמו')

/** השינוי הבא (1) או הקודם (‎-1); אחרי האחרון חוזרים לראשון @param {1 | -1} step */
export function gotoChange(step) {
  const changes = list()
  if (!changes.length) return nothing()
  const { from, to } = selected()
  let next
  if (shown.doc === docState.view.state.doc && shown.from === from) next = changes[shown.index + step]
  else if (step > 0) next = changes.find(c => c.from >= to || c.to > to)
  else next = changes.filter(c => c.to <= from || c.from < from).at(-1)
  showChange(next || changes.at(step > 0 ? 0 : -1))
}

const commit = tr => docState.view.dispatch(tr)

/** @param {Change} change @param {boolean} accept */
export function settleChange(change, accept) {
  commit(applyChanges(docState.view.state.tr, [{ from: change.from, to: change.to, kinds: [change.kind] }], accept))
}

/** הבחירה, ובלי בחירה – השינוי שבסמן, ואז מעבר לבא אחריו @param {boolean} accept */
export function settleHere(accept) {
  if (!list().length) return nothing()
  const { from, to } = selected(),
    one = currentChange()
  if (!one) return services.toast('הסמן אינו על שינוי. אפשר לעבור לשינוי הבא או לסמן קטע')
  if (to > from && (from !== one.from || to !== one.to)) {
    commit(applyChanges(docState.view.state.tr, [{ from, to, kinds: [...KINDS] }], accept))
    return
  }
  settleChange(one, accept)
  const rest = list()
  if (!rest.length) return services.toast('לא נשארו שינויים במסמך')
  showChange(rest.find(c => c.to > one.from) || rest[0])
}

/** @param {boolean} accept @param {string} [author] רק השינויים שלו */
export function settleAll(accept, author) {
  const count = list().filter(change => author == null || change.author === author).length
  if (!count) return nothing()
  if (docState.activeInner) closeNote(docState.activeInner)
  commit(applyAll(docState.view.state.tr, accept, author))
  const what = accept ? ['התקבל שינוי אחד', 'התקבלו '] : ['נדחה שינוי אחד', 'נדחו ']
  services.toast((count === 1 ? what[0] : what[1] + count.toLocaleString('he-IL') + ' שינויים') + '. Ctrl+Z מבטל')
}
