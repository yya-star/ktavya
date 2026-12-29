import { userPrefs } from '../../ctx/prefs.js'
import { familiarUi } from './visual-flags.js'

// סרגל הגישה המהירה
export const QA_DEFAULT = ['open', 'save', '|', 'undo', 'redo', '|', 'styles_pane', 'settings']
// בממשק המוכר: שמירה, ביטול וחזרה, כמו ב־Word. פתיחה ב"קובץ", וההגדרות בצד השני של השורה
const QA_FAMILIAR = ['save', 'undo', 'redo']
export const qaDefault = () => (familiarUi() ? QA_FAMILIAR : QA_DEFAULT)

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
// רשימה שלא שונתה עוברת לברירת המחדל של הממשק הנוכחי; רשימה שהמשתמש סידר נשארת
export const qaList = () => {
  const own = userPrefs.prefs.qa
  if (Array.isArray(own) && ![QA_DEFAULT, QA_FAMILIAR].some(list => list !== qaDefault() && same(own, list))) return own
  return (userPrefs.prefs.qa = [...qaDefault()])
}
