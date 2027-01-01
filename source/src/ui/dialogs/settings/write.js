// הגדרות › כתיבה
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el } from '../../../util.js'
import { settingsPage } from './pages.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { NOTE_OPEN_NAMES, noteOpenPref, switchNoteOpen } from '../../shell/docview.js'
import { setSpellcheck } from '../../../editor/spellcheck.js'
import { BIDI_MODES } from '../../../editor/bidi.js'
import { chk, row, sel } from '../controls.js'
import { PASTE_MODES } from '../../../editor/paste.js'

export function layoutModeRows({ meta, changed, ux }) {
  const S = meta.settings
  const torani = !!(meta.word || meta.leaflet)
  return [
    // פריסת הדפסה או עימוד תורני
    torani && ux && el('h4', { class: 'frm-sec' }, 'עימוד'),
    ...(torani
      ? []
      : [
          el('h4', { class: 'frm-sec' }, 'עימוד'),
          ...row(
            'צורת העימוד של החיבור',
            sel(
              [
                ['print', 'פריסת Word – מה שרואים בדפי הכתיבה הוא מה שיודפס'],
                ['torani', 'עימוד תורני – לפי תבנית (משנה ברורה, גמרא...) בחלונית העימוד']
              ],
              S.printLayout === true ? 'print' : 'torani',
              v => {
                S.printLayout = v === 'print'
                changed()
              }
            ),
            'doc'
          )
        ]),
    ...row(
      'חיבור חדש נפתח ב',
      sel(
        [
          ['print', 'פריסת Word'],
          ['torani', 'עימוד תורני']
        ],
        userPrefs.prefs.newDocLayout === 'torani' ? 'torani' : 'print',
        v => {
          userPrefs.prefs.newDocLayout = v
          userPrefs.savePrefs()
        }
      ),
      ux ? 'me' : null
    )
  ]
}

export function tWrite(c, redraw, ctx) {
  const { meta, changed, ux } = ctx
  const S = meta.settings
  if (!ctx.organized || ctx.page === 'write')
    c.append(
      el(
        'div',
        { class: 'hint' },
        ux
          ? 'הגדרות החיבור עוברות איתו למחשב אחר. ההעדפות האישיות נשארות במחשב הזה.'
          : 'הגדרות הכתיבה נשמרות בחיבור עצמו, כך שהן נשמרות גם כשפותחים אותו במחשב אחר.'
      )
    )
  const printing = [
    ...row(
      'הדפסה',
      sel(
        [
          ['browser', 'חלון ההדפסה של הדפדפן (הרגיל)'],
          ['pdf', 'דרך PDF – תצוגה מקדימה בתוך רושם']
        ],
        userPrefs.prefs.printVia === 'pdf' ? 'pdf' : 'browser',
        v => {
          userPrefs.prefs.printVia = v
          userPrefs.savePrefs()
        }
      ),
      ux ? 'me' : null
    )
  ]
  const checkNames = [
    ...row(
      'בדיקת שמות קדושים',
      chk(
        S.divineCheck !== false,
        v => {
          S.divineCheck = v
          changed()
        },
        'בבדיקה לפני הדפסה: שם שנכתב במלואו (למשל אלהים) מוצג עם הצעה להחליף (אלקים, ה׳)'
      ),
      'doc'
    )
  ]
  const nestedNotes = [
    ...row(
      'ביאור מסוג אחר בתוך ביאור',
      chk(
        userPrefs.prefs.noteInNote !== 'off',
        v => {
          userPrefs.prefs.noteInNote = v ? 'on' : 'off'
          userPrefs.savePrefs()
          changed()
          redraw()
        },
        'הקיצור או הכפתור של סוג אחר (למשל הרחבה מתוך ביאור) פותח ביאור בתוך הביאור. חזרה לכתיבה – Esc או הקיצור של הביאור הפתוח'
      ),
      'me'
    ),
    ...(userPrefs.prefs.noteInNote !== 'off'
      ? []
      : row(
          'קיצור של סדרה אחרת בתוך ביאור',
          chk(
            S.returnOnOtherSeries !== false,
            v => {
              S.returnOnOtherSeries = v
              changed()
            },
            'חזרה למקום הכתיבה'
          ),
          'doc'
        )),
    ...row(
      'תוכן ביאור פנימי בדפי הכתיבה',
      chk(
        S.showNestedOnWritingPages === true,
        v => {
          S.showNestedOnWritingPages = v
          changed()
        },
        'הצגת התוכן ליד הציון גם בהדפסת דפי הכתיבה'
      ),
      'doc'
    )
  ]
  const printMode = [
    ...(S.printLayout === true
      ? []
      : row(
          'הדפסה רגילה',
          sel(
            [
              ['book', 'עימוד הספר'],
              ['current', 'דפי הכתיבה כאשר עובדים בהם']
            ],
            S.printMode || 'book',
            v => {
              S.printMode = v
              changed()
            }
          ),
          'doc'
        ))
  ]
  const numbering = [
    ...row(
      'מספור באותיות',
      chk(
        !!S.numReorder,
        v => {
          S.numReorder = v
          changed()
        },
        'להחליף צירופים לא ראויים (רצ״ח → רח״צ, שמ״ד → שד״מ, ר״ע → ע״ר)'
      ),
      'doc'
    )
  ]
  const layout = layoutModeRows(ctx)
  const printRows = [el('h4', { class: 'frm-sec' }, 'הדפסה ובדיקה'), ...printing, ...printMode, ...checkNames]
  const form = (...nodes) => el('div', { class: 'frm' }, ...nodes)
  if (ctx.organized && ctx.page === 'layout') {
    c.append(form(...layout))
    return
  }
  if (ctx.organized && ctx.page === 'files') {
    c.append(form(...printRows))
    return
  }
  const groups = [
    [
      'typing',
      'הקלדה',
      [
        ...row(
          'גרשיים בזמן ההקלדה',
          chk(
            S.gershayim !== false,
            v => {
              S.gershayim = v
              changed()
            },
            'ר"ת ← ר״ת, ר\' ← ר׳ (רק בין אותיות עבריות; מירכאות רגילות לא משתנות)'
          ),
          'doc'
        ),
        ...row(
          'בדיקת איות',
          chk(!!userPrefs.prefs.spellcheck, setSpellcheck, 'סימון שגיאות כתיב של הדפדפן (לפי מילון השפה במחשב)'),
          ux ? 'me' : null
        ),
        ...row(
          'תצוגת דפים בחיבור גדול',
          chk(
            userPrefs.prefs.hugePages === true,
            v => {
              userPrefs.prefs.hugePages = v
              userPrefs.savePrefs()
            },
            'נפתחת בלי לשאול, אף שהכתיבה בה איטית'
          ),
          'me'
        ),
        ...(ux ? [] : printing)
      ]
    ],
    [
      'direction',
      'כיווניות',
      [
        ...row(
          'אנגלית ומספרים (כיווניות)',
          sel(BIDI_MODES, S.bidi || 'smart', v => {
            S.bidi = v
            changed()
          }),
          'doc'
        ),
        ...row(
          'כיוון פסקה מהמקלדת',
          chk(
            S.dirKeys !== false,
            v => {
              S.dirKeys = v
              changed()
            },
            'Ctrl+Shift ימני = מימין לשמאל, Ctrl+Shift שמאלי = משמאל לימין (כמו ב־Word)'
          ),
          'doc'
        )
      ]
    ],
    [
      'notes',
      'ביאורים בזמן הכתיבה',
      [
        ...row(
          'תווי פתיחה וסגירה של ביאור',
          chk(
            S.triggers,
            v => {
              S.triggers = v
              changed()
            },
            'פעיל (למשל { פותח ביאור ו-} סוגר; התווים מוגדרים לכל מערכת)'
          ),
          'doc'
        ),
        ...row(
          'ציון קיים באותה מילה',
          chk(
            S.reopenMarker !== false,
            v => {
              S.reopenMarker = v
              changed()
            },
            'פתיחה חוזרת באותו קיצור'
          ),
          ux ? 'doc' : null
        ),
        ...row(
          'ביאור חדש וריק',
          chk(
            S.keepEmptyNotes,
            v => {
              S.keepEmptyNotes = v
              changed()
            },
            'לשמור את הציון להשלמה מאוחרת'
          ),
          'doc'
        ),
        ...row(
          'ביאור מתחת לשורה',
          chk(
            S.keepNotesOpen !== false,
            v => {
              S.keepNotesOpen = v
              changed()
            },
            'נשאר פתוח כשחוזרים לכתוב בגוף (נסגר ב־Esc, באותו קיצור או ב־✕)'
          ),
          'doc'
        ),
        // איפה הביאורים נפתחים – לחיבור הזה ולחיבורים חדשים (נשמר במחשב, לא בקובץ; ui/shell/docview.js)
        ...row(
          'איפה הביאורים נפתחים',
          sel(Object.entries(NOTE_OPEN_NAMES), noteOpenPref(), v => switchNoteOpen(v, true)),
          'me'
        ),
        ...row(
          '',
          el(
            'div',
            { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' } },
            el(
              'span',
              { class: 'hint' },
              'בתצוגה הרציפה כל סוגי הביאורים נפתחים כך – זה הסטנדרט. מערכת שנבחרה לה צורה משלה (במערכות הביאור › עריכה) נפתחת אחרת. בתצוגת דפים הביאורים תמיד בתחתית העמוד. אפשר להחליף גם בשורת המצב.'
            ),
            el(
              'button',
              {
                class: 'btn sm',
                onclick: () => {
                  meta.systems.forEach(x => {
                    x.edit = 'default'
                  })
                  changed()
                  services.toast('כל סוגי הביאורים נפתחים עכשיו לפי הסטנדרט')
                }
              },
              'כל המערכות לפי הסטנדרט'
            )
          ),
          'doc'
        ),
        ...(ux ? [] : checkNames),
        ...row(
          'מחיקה ליד ציון',
          sel(
            [
              ['note', 'מוחקת את הביאור (ברירת מחדל; לא כותרת צד; ניתן לביטול)'],
              ['char', 'מוחקת את התו שליד הציון']
            ],
            S.backspaceMarker === 'char' ? 'char' : 'note',
            v => {
              S.backspaceMarker = v
              changed()
            }
          ),
          'doc'
        ),
        ...(ux ? [...nestedNotes, ...numbering] : [])
      ]
    ],
    [
      'lines',
      'מחיקה ושורות',
      [
        ...row(
          'מחיקת אות מנוקדת',
          sel(
            [
              ['1', 'Backspace מוחק אות עם כל ניקודה'],
              ['0', 'Backspace מוחק סימן ניקוד אחד בכל פעם']
            ],
            S.graphemeDelete ? '1' : '0',
            v => {
              S.graphemeDelete = v === '1'
              changed()
            }
          ),
          'doc'
        ),
        ...row(
          'Shift+Enter',
          sel(
            [
              ['break', 'שורה חדשה בתוך הפסקה'],
              ['paragraph', 'פסקה חדשה (כמו Enter)']
            ],
            S.shiftEnter,
            v => {
              S.shiftEnter = v
              changed()
            }
          ),
          'doc'
        )
      ]
    ],
    [
      'paste',
      'העתקה והדבקה',
      [
        ...(ux ? [] : [...nestedNotes, ...printMode, ...numbering]),
        ...row(
          'העתקה והדבקה',
          chk(
            S.copyNotes,
            v => {
              S.copyNotes = v
              changed()
            },
            'לכלול את תוכן הביאורים בהעתקה'
          ),
          'doc'
        ),
        ...row(
          'הדבקה מבחוץ',
          sel(PASTE_MODES, S.pasteMode, v => {
            S.pasteMode = v
            changed()
          }),
          'doc'
        )
      ]
    ],
    [
      'paragraph',
      'פסקאות',
      [
        ...row(
          'סגנון ברירת מחדל לפסקה',
          sel(
            Object.entries(meta.styles.para)
              .filter(([k]) => k !== 'note')
              .map(([k, s]) => [k, s.name]),
            S.defaultStyle,
            v => {
              S.defaultStyle = v
              changed()
            }
          ),
          'doc'
        )
      ]
    ]
  ]
  if (ctx.organized) {
    for (const [id, name, rows] of groups) {
      const page = settingsPage(c, id, name)
      page.append(form(...rows))
    }
  } else {
    c.append(
      form(
        ...layout,
        ...(ux ? printRows : []),
        ...groups.flatMap(([, name, rows]) => [el('h4', { class: 'frm-sec' }, name), ...rows])
      )
    )
  }
}
