// הגדרות › עיצוב הממשק: המראה הרגיל או המראה הניסיוני (11-office-lab.css, מהצוות שעובד על מראה הממשק).
// המתג חל מיד, בלי טעינה מחדש (main.js applyTheme); אפשר תמיד לחזור למראה הרגיל.
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { chk, row } from '../controls.js'

export function tLook(c, redraw) {
  const p = userPrefs.prefs
  const setLab = v => {
    p.lookLab = v
    userPrefs.savePrefs()
    services.applyTheme()
  }
  c.append(
    el(
      'div',
      { class: 'frm' },
      ...row(
        'מראה ניסיוני',
        chk(
          !!p.lookLab,
          v => {
            setLab(v)
            redraw()
          },
          'צבעים, כפתורים ומבנה הסרגל בגרסת הניסיון'
        ),
        'me'
      ),
      ...row(
        'המראה הרגיל',
        el(
          'button',
          {
            class: 'btn sm',
            type: 'button',
            disabled: p.lookLab ? null : true,
            onclick: () => {
              setLab(false)
              redraw()
            }
          },
          'חזרה למראה הרגיל'
        ),
        'me'
      ),
      el(
        'p',
        { class: 'hint' },
        'המראה הניסיוני מחליף את צבעי הממשק וגודל הכפתורים. החיבור עצמו, העימוד וההדפסה לא משתנים. ' +
          'האייקונים בינתיים זהים בשני המראות.'
      )
    )
  )
}
