// @ts-check
// בחירת תאים בטבלה. המחלקה CellSelection אינה חשופה בספריית העורך (vendor/runtime.js), אבל היא רשומה כסוג בחירה,
// ולכן כל בחירה נבנית מהייצוג השמור שלה.
import { TextSelection } from 'prosemirror-state'

const Selection = Object.getPrototypeOf(TextSelection)

/** בחירת התאים שבין שני תאים. anchor ו־head – המקום במסמך שלפני התא
 * @param {any} doc @param {number} anchor @param {number} [head] */
export const cellSelection = (doc, anchor, head = anchor) => Selection.fromJSON(doc, { type: 'cell', anchor, head })

/** @param {any} selection */
export const isCellSelection = selection => typeof selection?.forEachCell === 'function'
