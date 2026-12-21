// הגדרות › למפתחים: חזרה לגרסה הקודמת של שינויים משמעותיים, כדי שהבודקים יוכלו להשוות ולהצביע על באגים.
// כל סעיף כאן הוא העדפה אישית; ברירת המחדל היא ההתנהגות החדשה, חוץ ממה שמסומן "ניסיוני".
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { events } from '../../../ctx/events.js'
import { services } from '../../../ctx/services.js'
import { editorHooks } from '../../../ctx/editor.js'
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
      ),
      ...row(
        'מצב Word מלא',
        chk(
          !!p.wordFull,
          v => {
            p.wordFull = v
            save()
          },
          'ניסיוני: קובץ Word של רושם נפתח במצב Word – נשמר כמעט כמו שהוא, עם הביאורים והעיצוב של רושם'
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
    ),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'העמודים בטורים',
        sel(
          [
            ['safe', 'הערכה עם מרווח ביטחון ותיקון אחרי הציור (הרגיל)'],
            ['exact', 'כל עמוד נבדק במדידה – עמודים מלאים (ניסיוני)']
          ],
          p.colEstimate === 'exact' ? 'exact' : 'safe',
          v => {
            p.colEstimate = v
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
        'בגרסה הקודמת כל עמוד בטורים נשאר קצר בכחצי שורה ליתר ביטחון, ועמוד שיצא ארוך מתוקן בעימוד נוסף של כל החיבור. ' +
          'בניסיוני כל עמוד נבדק מיד במדידה, ולכן העמודים מלאים יותר. בחיבור גדול עם ביאורים הוא עדיין איטי יותר ולא תמיד מדויק – לכן אינו ברירת המחדל. ' +
          'המתג הזה נפרד מ"חלונית העימוד" שלמטה – אפשר לבדוק כל אחד לבד.'
      )
    ),
    el('h4', { class: 'frm-sec' }, 'חלונית העימוד'),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'בפריסת הדפסה',
        sel(
          [
            ['sheets', 'העמודים כמו שיודפסו, טורים מיושרים בכל עמוד (חדש)'],
            ['note', 'הסבר בלבד (הקודם)']
          ],
          p.plPane === 'note' ? 'note' : 'sheets',
          v => {
            p.plPane = v
            save()
            services.pv?.run()
            redraw()
          }
        ),
        'me'
      ),
      el(
        'p',
        { class: 'hint' },
        'בגרסה החדשה חלונית העימוד מציגה כל עמוד כמו שיודפס, והטורים בכל עמוד מסתיימים באותו גובה – בלי ללחוץ על "יישור טורים" ובלי לשנות את החיבור. ' +
          'אחרי שינוי מתעדכנים רק העמודים שהשתנו.'
      )
    ),
    el('h4', { class: 'frm-sec' }, 'עימוד הספר'),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'ביאורים ברצף',
        sel(
          [
            ['on', 'במדור "ברצף" – כל ביאור ממשיך באותה שורה'],
            ['off', 'כל ביאור בשורה חדשה (הקודם)']
          ],
          p.notesRunIn === 'off' ? 'off' : 'on',
          v => {
            p.notesRunIn = v
            save()
            editorHooks.metaChanged?.()
            redraw()
          }
        ),
        'me'
      ),
      el(
        'p',
        { class: 'hint' },
        'במדור שמסומן "הביאורים ברצף" (אשף הפריסה › אפשרויות נוספות), כמו משנה ברורה: הביאור הבא מתחיל באותה שורה. ' +
          'קודם ההגדרה לא חלה בעימוד הספר, וכל ביאור התחיל בשורה חדשה.'
      )
    ),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'מדור אחד בעמוד',
        sel(
          [
            ['cols', 'כותרת באמצע ושני טורים לרוחב העמוד (חדש)'],
            ['wide', 'הכותרת בצד שלו וטור אחד (הקודם)']
          ],
          p.soloNotes === 'wide' ? 'wide' : 'cols',
          v => {
            p.soloNotes = v
            save()
            editorHooks.metaChanged?.()
            redraw()
          }
        ),
        'me'
      ),
      el(
        'p',
        { class: 'hint' },
        'בתבנית "משנה ברורה": כשבעמוד יש רק ביאורים של מדור אחד (למשל משנה ברורה בלי ביאור הלכה), ' +
          'הכותרת עוברת לאמצע והביאורים נפרסים בשני טורים לרוחב העמוד. בגרסה הקודמת – בצד של המדור ובטור אחד רחב.'
      )
    ),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'קטעים ארוכים',
        sel(
          [
            ['on', 'מתחלקים בין העמודים (חדש)'],
            ['off', 'כמו בגרסה הקודמת']
          ],
          p.longParts === 'off' ? 'off' : 'on',
          v => {
            p.longParts = v
            save()
            editorHooks.metaChanged?.()
            redraw()
          }
        ),
        'me'
      ),
      el(
        'p',
        { class: 'hint' },
        'קטע בלי רווחים רגילים (למשל עם רווח בלתי נראה בין המילים) נחתך עכשיו גם בין אותיות, ולא נשאר גבוה מהעמוד. ' +
          'ושרשרת פסקאות "שמור עם הבאה" ארוכה מעמוד מתחלקת כמו ב־Word, במקום פסקה אחת בכל עמוד.'
      )
    )
  )
}
