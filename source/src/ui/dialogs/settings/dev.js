// הגדרות › למפתחים: חזרה לגרסה הקודמת של שינויים משמעותיים, כדי שהבודקים יוכלו להשוות ולהצביע על באגים.
// כל סעיף כאן הוא העדפה אישית; ברירת המחדל היא ההתנהגות החדשה, חוץ ממה שמסומן "ניסיוני".
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { events } from '../../../ctx/events.js'
import { services } from '../../../ctx/services.js'
import { editorHooks } from '../../../ctx/editor.js'
import { chk, row, sel } from '../controls.js'
import { VISUAL_FLAGS } from '../../shell/visual-flags.js'

export function tDev(c, redraw) {
  const p = userPrefs.prefs
  const save = () => userPrefs.savePrefs()
  const setLab = v => {
    p.lookLab = v
    save()
    services.applyTheme()
    events.emit('ribbon')
  }
  const uxSwitches = [
    ['uxSettings', 'הגדרות וסגנונות', 'חיפוש הגדרות, ביטול וארגון'],
    ['uxNotes', 'ביאורים וקיצורי מקלדת', 'זיהוי התנגשויות וניווט בביאורים'],
    ['uxPrint', 'טורים והדפסה', 'החלת בחירות ומקור ההדפסה'],
    ['uxNavigation', 'התמצאות וסרגל', 'סידור הכלים, החיפוש ושורת המצב'],
    ['uxFiles', 'קבצים והיכרות', 'פתיחה, הודעות וניווט ראשוני'],
    ['uxReferences', 'הפניות ועיצוב', 'בחירת יעדים והסברים בחלונות עיצוב']
  ]
  c.append(
    el(
      'p',
      { class: 'hint' },
      'כאן אפשר לחזור לגרסה הקודמת של שינויים גדולים, להשוות ביניהן ולדווח על מה שלא עובד. ' +
        'השינוי חל רק במחשב הזה, ואפשר תמיד לחזור להתנהגות החדשה.'
    ),
    el('h4', { class: 'frm-sec' }, 'שיפורי חוויית שימוש'),
    el(
      'p',
      { class: 'hint' },
      'כל שיפור מופעל כברירת מחדל. כיבוי מחזיר את דרך העבודה הקודמת לצורך השוואה. ' +
        'שינויים שכבר נשמרו בחיבור נשארים. פתחו מחדש חלונות פתוחים אחרי החלפת מתג.'
    ),
    el(
      'div',
      { class: 'frm' },
      ...uxSwitches.flatMap(([key, label, detail]) =>
        row(
          label,
          chk(
            p[key] !== false,
            v => {
              p[key] = v
              save()
              events.emit('ribbon')
              redraw()
            },
            detail
          ),
          'me'
        )
      )
    ),
    el('h4', { class: 'frm-sec' }, 'שיפור חזותי'),
    el(
      'div',
      { class: 'frm' },
      ...VISUAL_FLAGS.flatMap(([key, , label, detail]) =>
        row(
          label,
          chk(
            p[key] !== false,
            v => {
              p[key] = v
              save()
              services.applyTheme()
              events.emit('ribbon')
              redraw()
            },
            detail
          ),
          'me'
        )
      )
    ),
    el('h4', { class: 'frm-sec' }, 'ממשק'),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'סביבת עבודה',
        sel(
          [
            ['previous', p.uxNavigation !== false ? 'לפי משימה (ברירת מחדל)' : 'הסדר הקודם'],
            ['studio', p.uxNavigation !== false ? 'סטודיו (ניסיוני)' : 'הסדר החדש']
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
        'עמודים מלאים',
        sel(
          [
            ['on', 'בלי רווח ריק בין הגוף לביאורים (חדש)'],
            ['off', 'כמו בגרסה הקודמת']
          ],
          p.bookFill === 'off' ? 'off' : 'on',
          v => {
            p.bookFill = v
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
        'בשני מנועי העימוד: רווח שנשאר בעמוד מתחלק לפני הפסקאות ובין השורות, מדור שמתחת למדור אחר תמיד מקבל מקום, ' +
          'וכשהרווח גדול – מותרת שורה בודדת של פסקה בקצה העמוד. אפשר לכבות רק בחיבור אחד: הגדרות › עימוד ומדורים › מילוי עמודים.'
      )
    ),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'הזוג במשנה ברורה',
        sel(
          [
            ['on', 'השורות הקצרות צמודות לרחבות, ומרווח בין שני הביאורים (חדש)'],
            ['off', 'כמו בגרסה הקודמת']
          ],
          p.bookPair === 'off' ? 'off' : 'on',
          v => {
            p.bookPair = v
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
        'במנוע העימוד הקודם: שני הטורים נגמרים באותו קו, והשורות הרחבות ממשיכות מיד מתחתם. ' +
          'המרווח בין שני הביאורים נקבע בהגדרות › עימוד ומדורים (רגיל: 5 מ״מ).'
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
    ),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'גימור הטורים לפי השורות',
        sel(
          [
            ['on', 'השורה האחרונה בכל הטורים באותו קו (ניסיוני)'],
            ['off', 'לפי תחתית הפסקה (הרגיל)']
          ],
          p.colFinish === 'on' ? 'on' : 'off',
          v => {
            p.colFinish = v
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
        'בחלונית העימוד ובעימוד הספר: הטורים מיושרים לפי קו הבסיס של השורה האחרונה, והפרש קטן מתחלק בין השורות ' +
          'לפני שמשתמשים בריווח אותיות. החיבור לא משתנה.'
      )
    ),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'יישור טורים בעימוד הספר',
        sel(
          [
            ['on', 'סוף הטורים באותו גובה (חדש)'],
            ['off', 'כמו בגרסה הקודמת']
          ],
          p.bookColAlign === false ? 'off' : 'on',
          v => {
            p.bookColAlign = v === 'on'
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
        'בעימוד הבסיסי ובמשנה ברורה טורי הגוף מסתיימים באותו גובה (על העמודים שמוצגים ומודפסים – החיבור לא משתנה), ' +
          'ושורה של ביאור ברצף שממשיך בהמשך מגיעה עד סוף השורה. בכל תבנית אפשר לכבות: הגדרות › עימוד ומדורים.'
      )
    )
  )
}
