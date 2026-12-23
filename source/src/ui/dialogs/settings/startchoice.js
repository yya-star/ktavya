import { userPrefs } from '../../../ctx/prefs.js'
import { sel } from '../controls.js'

/** מה נפתח כשרושם עולה (startNew, startScreen) – אותה בחירה ב"הגדרות נפוצות" וב"ממשק" */
export function startChoice() {
  const p = userPrefs.prefs
  return sel(
    [
      ['2', 'מסך פתיחה: מסמך חדש, אחרונים ומה שלא נשמר (ברירת מחדל)'],
      ['0', 'המשך בחיבורים האחרונים'],
      ['1', 'חיבור חדש וריק (החיבורים הקודמים נשארים בלשוניות)']
    ],
    p.startScreen === true ? '2' : p.startNew === true ? '1' : '0',
    v => {
      p.startNew = v === '1'
      p.startScreen = v === '2'
      userPrefs.savePrefs()
    }
  )
}
