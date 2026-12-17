// הגדרות › עיצוב הממשק: המראה הרגיל או המראה הניסיוני (11-office-lab.css, מהצוות שעובד על מראה הממשק).
// המתג חל מיד, בלי טעינה מחדש (main.js applyTheme); אפשר תמיד לחזור למראה הרגיל.
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { events } from '../../../ctx/events.js'
import { services } from '../../../ctx/services.js'
import { chk, row } from '../controls.js'

export function tLook(c, redraw) {
  const p = userPrefs.prefs
  const setLab = v => {
    p.lookLab = v
    userPrefs.savePrefs()
    services.applyTheme()
    events.emit('ribbon')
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
          'סרגלים, חלונות ומנהלי סגנונות וביאורים'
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
        'המראה הניסיוני משנה את עיצוב הסרגלים והחלונות. החיבור עצמו, העימוד וההדפסה לא משתנים. ' +
          'ארגון קבוצות הפקודות מעודכן בשני המראות; העיצוב הניסיוני מוסיף הבחנה חזותית בין הקבוצות.'
      )
    )
  )
}
