// הגדרות › למפתחים: חזרה לגרסה הקודמת של שינויים משמעותיים, כדי שהבודקים יוכלו להשוות ולהצביע על באגים.
// כל סעיף כאן הוא העדפה אישית; ברירת המחדל היא תמיד ההתנהגות החדשה.
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { events } from '../../../ctx/events.js'
import { services } from '../../../ctx/services.js'
import { chk, row, sel } from '../controls.js'

export function tDev(c, redraw) {
  const p = userPrefs.prefs
  const save = () => userPrefs.savePrefs()
  const setLab = v => {
    p.lookLab = v
    save()
    services.applyTheme()
    events.emit('ribbon')
  }
  c.append(
    el(
      'p',
      { class: 'hint' },
      'כאן אפשר לחזור לגרסה הקודמת של שינויים גדולים, להשוות ביניהן ולדווח על מה שלא עובד. ' +
        'השינוי חל רק במחשב הזה, ואפשר תמיד לחזור להתנהגות החדשה.'
    ),
    el('h4', { class: 'frm-sec' }, 'ממשק'),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'סביבת עבודה',
        sel(
          [
            ['previous', 'הסדר הקודם'],
            ['studio', 'הסדר החדש']
          ],
          p.ribbonArrangement === 'studio' ? 'studio' : 'previous',
          v => {
            p.ribbonArrangement = v
            save()
            events.emit('ribbon')
            redraw()
          }
        ),
        'me'
      ),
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
      )
    ),
    el('h4', { class: 'frm-sec' }, 'חלון הכתיבה'),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'תצוגה',
        sel(
          [
            ['word', 'כמו ש־Word יציג (העיצוב המלא – בחלונית העימוד)'],
            ['full', 'עם כל העיצוב של רושם']
          ],
          p.writeView === 'full' ? 'full' : 'word',
          v => {
            p.writeView = v
            save()
            services.applyTheme()
            const pw = services.pageWrite
            if (pw?.active) {
              pw.invalidate()
              pw.paginate(true)
            }
            redraw()
          }
        ),
        'me'
      )
    ),
    el('h4', { class: 'frm-sec' }, 'קבצים'),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'שמירת חיבור חדש',
        sel(
          [
            ['docx', 'כקובץ Word ‏(‎.docx) – נפתח גם ב־Word'],
            ['ktav', 'כקובץ רושם ‏(‎.ktav)']
          ],
          p.saveFormat === 'ktav' ? 'ktav' : 'docx',
          v => {
            p.saveFormat = v
            save()
            redraw()
          }
        ),
        'me'
      )
    ),
    el('h4', { class: 'frm-sec' }, 'טורים'),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'יישור טורים',
        sel(
          [
            ['button', 'בלחיצה על "יישור טורים" – מדויק (חדש)'],
            ['typing', 'אוטומטי בזמן הכתיבה – בקירוב (הקודם)']
          ],
          p.colAlign === 'typing' ? 'typing' : 'button',
          v => {
            p.colAlign = v
            save()
            const pw = services.pageWrite
            if (pw?.active) {
              pw.invalidate()
              pw.paginate(true)
            }
            redraw()
          }
        ),
        'me'
      ),
      el(
        'p',
        { class: 'hint' },
        'בגרסה הקודמת הטורים מתאזנים בכל שינוי, ולפעמים נשאר פער של שורה או שתיים. ' +
          'בגרסה החדשה סוף הטורים שווה בדיוק אחרי לחיצה על "יישור טורים" (פריסה), ובזמן הכתיבה אין איזון.'
      )
    )
  )
}
