// @ts-check
// בדיקת האיות של הדפדפן: הדלקה וכיבוי בכל העורכים, ומעבר לתפריט של הדפדפן – רק שם מופיעות הצעות התיקון, ולתוכנה
// אין גישה אליהן. Shift+לחיצה ימנית פותחת אותו תמיד; הפקודה "הצעות איות" מעבירה אליו את הלחיצה הימנית הבאה.
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'

export const spellOn = () => !!userPrefs.prefs?.spellcheck

/** @param {boolean} on */
export function setSpellcheck(on) {
  userPrefs.prefs.spellcheck = on
  userPrefs.savePrefs()
  // עורך הגוף קורא את ההעדפה בכל עדכון; עורכי הביאורים שכבר פתוחים מתעדכנים כאן
  docState.view.dispatch(docState.view.state.tr)
  for (const dom of document.querySelectorAll('.ProseMirror')) dom.setAttribute('spellcheck', String(on))
}

const WAIT = 15000
let until = 0
/** הלחיצה הימנית הבאה בטקסט פותחת את התפריט של הדפדפן */
export const passNextMenu = () => (until = Date.now() + WAIT)
/** האם להשאיר את הלחיצה הזו לדפדפן (פעם אחת) */
export function takeNextMenu() {
  const pass = Date.now() < until
  until = 0
  return pass
}
