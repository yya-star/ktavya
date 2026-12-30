// @ts-check
// הרשימה שליד כפתור הביטול: כל הצעדים האחרונים, ולחיצה על צעד מבטלת אותו ואת כל מה שאחריו
import { undoMany, undoSteps } from '../../editor/undolist.js'
import { menu } from '../dom.js'

const SHOWN = 40

/** @param {HTMLElement | { x: number, y: number }} anchor */
export function undoMenu(anchor) {
  const steps = undoSteps().slice(0, SHOWN)
  menu(anchor, [
    { label: steps.length ? 'ביטול עד הפעולה שתיבחר, כולל' : 'אין מה לבטל', cls: 'mhead' },
    ...steps.map((label, i) => ({ label, cls: 'undo-row', run: () => undoMany(i + 1) }))
  ])
  return true
}
