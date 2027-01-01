// הגדרות: הפסים הצהובים שמעל המסמך, לפי סוג הקובץ (ui/shell/wordbar.js)
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { events } from '../../../ctx/events.js'
import { chk } from '../controls.js'

export function formatBars() {
  const box = (key, label) =>
    chk(
      userPrefs.prefs[key] !== false,
      v => {
        userPrefs.prefs[key] = v
        userPrefs.savePrefs()
        events.emit('format-bar')
      },
      label
    )
  return el(
    'div',
    { class: 'chk-set' },
    box('wordBar', 'במסמך Word: מצב תאימות'),
    box('ktavBar', 'בחיבור ‎.ktav: לא נתמך ב־Word'),
    box('leafletBar', 'בעלון: מצב ניסיוני')
  )
}
