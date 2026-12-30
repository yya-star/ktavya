// @ts-check
// שם המשתמש וראשי התיבות שלו (העדפה אישית): מחבר ההערות, ומחבר ברירת המחדל במאפייני החיבור.
import { userPrefs } from '../ctx/prefs.js'
import { initialsOf } from './comments.js'

export const authorName = () => userPrefs.prefs?.authorName || ''
export const authorInitials = () => userPrefs.prefs?.authorInitials || initialsOf(authorName())

/** @param {string} name @param {string} [initials] ריק – ראשי התיבות של השם */
export function setAuthor(name, initials) {
  userPrefs.prefs.authorName = name.trim().slice(0, 80)
  if (initials != null) {
    const own = initials.trim().slice(0, 9)
    userPrefs.prefs.authorInitials = own === initialsOf(userPrefs.prefs.authorName) ? '' : own
  }
  userPrefs.savePrefs()
}
