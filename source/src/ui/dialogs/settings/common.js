import { fileAsScreen } from '../../shell/backstage.js'
import { pageSizePicker, marginButtons } from './pageControls.js'
// הגדרות › נפוץ: גוף החיבור, עמוד ושוליים, פתיחה ושמירה
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { events } from '../../../ctx/events.js'
import { BOOK_SPACING, bookSpacingOf } from '../../../doc/model.js'
import { templateName } from '../../../doc/mylayout.js'
import { commands } from '../../../commands.js'
import { chk, fontOptsReq, num, row, sel } from '../controls.js'
import { startChoice } from './startchoice.js'
import { formatBars } from './formatbars.js'
import { docGap, gapSyncRow } from '../gapsync.js'
import { specialIndentCtl } from '../paragraph.js'

export function tCommon(c, redraw, ctx) {
  const { meta, changed } = ctx
  const B = meta.styles.para[meta.settings.defaultStyle] || meta.styles.para.body,
    P = meta.layout.page,
    p = userPrefs.prefs
  if (!ctx.organized)
    c.append(
      el(
        'div',
        { class: 'hint' },
        ctx.ux
          ? 'השינויים נכנסים לתוקף מיד. סגירה משאירה אותם, וביטול מחזיר את המצב שהיה בפתיחה.'
          : 'כל השאר – בנושאים שבצד, ואפשר גם לחפש.'
      )
    )
  const form = (...nodes) => el('div', { class: 'frm' }, ...nodes)
  const strip = () =>
    row(
      'סרגל הביאורים',
      sel(
        [
          ['top', 'למעלה, מתחת לרצועה'],
          ['bottom', 'למטה, מעל שורת המצב'],
          ['side', 'בצד'],
          ['off', 'מוסתר']
        ],
        ['top', 'bottom', 'side', 'off'].includes(p.noteStrip) ? p.noteStrip : 'top',
        v => {
          p.noteStrip = v
          userPrefs.savePrefs()
          events.emit('notestrip')
        }
      ),
      'me'
    )
  const look = () =>
    row(
      'מראה הממשק',
      sel(
        [
          ['office', 'כמו אופיס'],
          ['classic', 'רושם הקלאסי']
        ],
        p.look === 'classic' ? 'classic' : 'office',
        v => {
          p.look = v
          userPrefs.savePrefs()
          services.applyTheme()
          events.emit('ribbon')
          events.emit('qa')
        }
      ),
      'me'
    )
  const onPage = () =>
    row(
      '"כתיבה על הדף" גם בבורר התבניות',
      sel(
        [
          ['off', 'לא (ברירת מחדל)'],
          ['on', 'כן, בסוף הרשימה שבחלונית העימוד']
        ],
        p.onPageUI ? 'on' : 'off',
        v => {
          p.onPageUI = v === 'on'
          userPrefs.savePrefs()
          services.applyTheme()
          events.emit('onpage-ui')
        }
      ),
      'me'
    ).concat(
      row(
        'ביאורים בתצוגת רושם',
        sel(
          [
            ['page', 'כותבים על הדף עצמו'],
            ['panel', 'נפתחים בחלונית צפה']
          ],
          p.notesOnPage === false ? 'panel' : 'page',
          v => {
            p.notesOnPage = v === 'page'
            userPrefs.savePrefs()
          }
        ),
        'me'
      )
    )
  const fileTab = () =>
    row(
      'לשונית "קובץ" (במראה אופיס)',
      sel(
        [
          ['tab', 'כלשונית רגילה'],
          ['window', 'בחלון מלא']
        ],
        fileAsScreen(p) ? 'window' : 'tab',
        v => {
          p.fileWindow = v === 'window'
          p.fileScreen = p.fileWindow ? 'on' : 'off'
          userPrefs.savePrefs()
        }
      ),
      'me'
    )
  if (ctx.organized && ctx.page === 'display') {
    c.append(form(...look(), ...fileTab()))
    return
  }
  if (ctx.organized && ctx.page === 'workspace') {
    c.append(form(...strip(), ...onPage()))
    return
  }
  const basics = [
    el('h4', { class: 'frm-sec' }, 'גוף החיבור'),
    ...row(
      'גופן',
      sel(fontOptsReq, B.font, v => {
        B.font = v
        changed()
      }),
      'doc'
    ),
    ...row(
      'גודל (נק׳)',
      num(
        B.size,
        v => {
          B.size = v || 12
          changed()
        },
        0.5,
        6,
        72
      ),
      'doc'
    ),
    ...row(
      'יישור',
      sel(
        [
          ['justify', 'שני הצדדים'],
          ['right', 'ימין'],
          ['center', 'מרכז'],
          ['left', 'שמאל']
        ],
        B.align || 'justify',
        v => {
          B.align = v
          changed()
        }
      ),
      'doc'
    ),
    ...row(
      'הזחה מיוחדת',
      specialIndentCtl(
        { firstIndent: B.firstIndent, indent2: B.indent2 },
        ch => {
          B.indent2 = ch.indent2 || false
          if (ch.firstIndent) B.firstIndent = ch.firstIndent
          else delete B.firstIndent
          if (ch.hang && !B.indent) B.indent = ch.hang
          changed()
        },
        false
      ),
      'doc'
    ),
    ...row(
      'שורה אחרונה',
      chk(
        !!B.lastCenter,
        v => {
          B.lastCenter = v
          changed()
        },
        'במרכז (בכל פסקה בגוף החיבור)'
      ),
      'doc'
    ),
    ...row(
      'ריווח הספר',
      sel(
        Object.entries(BOOK_SPACING)
          .map(([k, v]) => [k, v.name])
          .concat(bookSpacingOf(meta) ? [] : [['', 'מותאם אישית']]),
        bookSpacingOf(meta) || '',
        v => {
          if (v) commands.get('book_spacing_' + v)?.run()
        }
      ),
      'doc'
    ),
    el('h4', { class: 'frm-sec' }, 'עמוד'),
    ...row(
      'טורי מדורי הביאורים',
      chk(
        meta.settings.colsFollowBody !== false,
        v => {
          meta.settings.colsFollowBody = v
          changed()
        },
        'התאמת המדורים שלא הוגדרו ידנית לטורי הגוף'
      ),
      'doc'
    ),
    ...gapSyncRow(docGap(meta), changed, 'doc'),
    ...row('גודל עמוד', pageSizePicker(meta, changed, redraw), 'doc'),
    ...row('שוליים', marginButtons(P, changed, redraw), 'doc'),
    ...row(
      'תבנית העימוד',
      el(
        'div',
        { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
        el('span', {}, templateName(meta)),
        el(
          'button',
          {
            class: 'btn sm',
            onclick: () => {
              ctx.setTab('layout', 'templates')
              redraw()
            }
          },
          'החלפה…'
        )
      ),
      'doc'
    )
  ]
  if (ctx.organized) {
    c.append(form(...basics))
    return
  }
  c.append(
    form(
      ...basics,
      el('h4', { class: 'frm-sec' }, 'פתיחה ושמירה'),
      ...row('בפתיחת התוכנה', startChoice(), 'me'),
      ...row(
        'שמירה אוטומטית לקובץ',
        sel(
          [
            ['0', 'כבויה (רק טיוטה במחשב)'],
            ['1', 'כל דקה'],
            ['2', 'כל 2 דקות'],
            ['5', 'כל 5 דקות'],
            ['10', 'כל 10 דקות'],
            ['15', 'כל 15 דקות']
          ],
          String(p.autosaveMin ?? 5),
          v => {
            p.autosaveMin = +v
            userPrefs.savePrefs()
          }
        ),
        'me'
      ),
      ...row(
        'פתיחת מסמכי Word',
        sel(
          [
            ['word', 'כמסמך Word במצב תאימות (ברירת מחדל)'],
            ['convert', 'תצוגה מקדימה והמרה לחיבור רושם']
          ],
          p.docxOpen === 'convert' ? 'convert' : 'word',
          v => {
            p.docxOpen = v
            userPrefs.savePrefs()
          }
        ),
        'me'
      ),
      ...row('פס צהוב מעל המסמך', formatBars(), 'me'),
      ctx.ux && el('h4', { class: 'frm-sec' }, 'מראה וסרגלים'),
      ...strip(),
      ...row(
        'ערכת צבעים',
        sel(
          [
            ['light', 'בהיר'],
            ['sepia', 'קלף'],
            ['dark', 'כהה']
          ],
          p.theme,
          v => {
            p.theme = v
            userPrefs.savePrefs()
            services.applyTheme()
          }
        ),
        'me'
      ),
      ...look(),
      ...onPage(),
      ...fileTab()
    )
  )
}
