// הגדרות › ממשק וסרגל, ומודולים
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el } from '../../../util.js'
import { settingsPage } from './pages.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { events } from '../../../ctx/events.js'
import { makeSortable, moveItem } from '../../sortable.js'
import { qaList, qaDefault } from '../../shell/quick-access.js'
import { MODULES, moduleOn, setModule } from '../../../app/modules.js'
import { commands } from '../../../commands.js'
import { ribbonCustomizer } from './ribboncust.js'
import { chk, row, scope, sel } from '../controls.js'
import { startChoice } from './startchoice.js'
import { formatBars } from './formatbars.js'
import { autoCorrectDialog } from '../autocorrect.js'
import { familiarUi, rowCount } from '../../shell/visual-flags.js'
import { windowHost } from '../../shell/windowframe.js'
import { setLanguage, uiLanguages } from '../../i18n/translate.js'
import { confirmDlg, toast } from '../../dom.js'
import { resetPrefs } from '../../../io/storage.js'

export function tUI(c, redraw, ctx) {
  const p = userPrefs.prefs
  const { organized, page } = ctx
  const form = (...nodes) => el('div', { class: 'frm' }, ...nodes)
  if (organized && page === 'write') {
    addTyping(c.querySelector('[data-settings-section=typing]'), p, c.querySelector('[data-settings-section=paste]'))
    return
  }
  const language = [
    ...row(
      'שפת הממשק',
      sel(uiLanguages(), p.uiLang || 'he', v => {
        p.uiLang = v
        userPrefs.savePrefs()
        setLanguage(v)
      }),
      'me'
    )
  ]
  const height = [
    ...row(
      'גובה הסרגל',
      sel(
        [
          ['2', 'שתי שורות כפתורים'],
          ['3', 'שלוש שורות (כמו ב־Word)']
        ],
        String(rowCount(p)),
        v => {
          p.ribbonRows = +v
          userPrefs.savePrefs()
          events.emit('ribbon')
        }
      ),
      'me'
    )
  ]
  const windowRows = [
    ...(familiarUi()
      ? row(
          'לשוניות המסמכים',
          sel(
            [
              ['title', 'בשורה העליונה'],
              ['below', 'מתחת לסרגל']
            ],
            p.docTabs === 'below' ? 'below' : 'title',
            v => {
              p.docTabs = v
              userPrefs.savePrefs()
              events.emit('ribbon')
            }
          ),
          'me'
        )
      : []),
    ...(windowHost
      ? row(
          'מסגרת החלון',
          chk(
            !windowHost.own,
            v => {
              windowHost.act('frame', !v).then(
                () => toast('ישתנה בהפעלה הבאה של רושם'),
                () => toast('לא הצלחנו לשמור את הבחירה')
              )
            },
            'שורת הכותרת הרגילה של Windows'
          ),
          'me'
        )
      : [])
  ]
  const density = [
    ...row(
      'צפיפות הסרגל',
      chk(
        p.compactRibbon,
        v => {
          p.compactRibbon = v
          userPrefs.savePrefs()
          events.emit('ribbon')
        },
        'כפתורים קומפקטיים'
      ),
      'me'
    ),
    ...row(
      'רמזי מקשים',
      chk(
        p.keyTips !== false,
        v => {
          p.keyTips = v
          userPrefs.savePrefs()
        },
        'לחיצה על Alt לבד מציגה אות ליד כל כפתור בסרגל'
      ),
      'me'
    )
  ]
  const side = [
    ...row(
      'חלונית הצד',
      chk(
        !!p.paneExtras,
        v => {
          p.paneExtras = v
          userPrefs.savePrefs()
          events.emit('ribbon')
        },
        'גם "הערות" (הערות מגיה) ו"משוב"'
      ),
      'me'
    )
  ]
  const color = [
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
    )
  ]
  const panes = [
    ...row(
      'חלונית מבנה',
      chk(
        p.outline,
        v => {
          p.outline = v
          userPrefs.savePrefs()
          services.ui.applyLayout()
        },
        'מוצגת'
      ),
      'me'
    ),
    ...row(
      'חלונית התוסף (מקורות)',
      sel(
        [
          ['left', 'בצד שמאל, במקום העימוד (עם מעבר מהיר ביניהם)'],
          ['right', 'בלשונית בחלונית הצד הימנית']
        ],
        p.pluginLeft === false ? 'right' : 'left',
        v => {
          p.pluginLeft = v === 'left'
          if (!p.pluginLeft) p.leftTab = 'pages'
          userPrefs.savePrefs()
          services.ui.applyLayout()
        }
      ),
      'me'
    )
  ]
  const noteButtons = [
    ...row(
      'כפתורי הוספת ביאור',
      sel(
        [
          ['left', 'במקומם הרגיל (בצד שמאל של הסרגל)'],
          ['right', 'בצד ימין של הסרגל']
        ],
        p.notesSide === 'right' ? 'right' : 'left',
        v => {
          p.notesSide = v
          userPrefs.savePrefs()
          events.emit('ribbon')
        }
      ),
      'me'
    )
  ]
  const files = [
    ...row(
      'מקום הכתיבה',
      chk(
        p.rememberPlace !== false,
        v => {
          p.rememberPlace = v
          userPrefs.savePrefs()
        },
        'חזרה לפסקה ולמיקום הסמן כשפותחים חיבור'
      ),
      'me'
    ),
    ...row(
      'פתיחת מסמכי Word',
      sel(
        [
          ['word', 'כמסמך Word במצב תאימות – בצורתו, שמירה ל־‎.docx (ברירת מחדל)'],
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
    )
  ]
  if (organized && page === 'display') {
    c.append(form(...language, ...windowRows, ...color))
    return
  }
  if (organized && page === 'workspace') {
    c.append(form(...side, ...panes))
    return
  }
  if (organized && page === 'files') {
    c.append(form(...files))
    return
  }
  if (organized) {
    settingsPage(c, 'ribbon', 'רצועת הכלים').append(form(...height, ...density, ...noteButtons))
  } else {
    c.append(
      form(...language, ...height, ...windowRows, ...density, ...side, ...color, ...panes, ...noteButtons, ...files)
    )
  }
  const qaPage = organized ? settingsPage(c, 'quick', 'גישה מהירה') : c
  // סרגל הגישה המהירה – הוספה, הסרה, וסידור בגרירה או ב־▲/▼
  qaPage.append(el('h4', { style: { margin: '12px 0 6px' } }, 'סרגל הגישה המהירה ', scope('me')))
  qaPage.append(el('div', { class: 'hint' }, 'הכפתורים שליד הלשוניות. אפשר לגרור אותם גם בסרגל עצמו.'))
  const qa = qaList(),
    qaBox = el('div', { class: 'qa-cust' })
  const qaSave = () => {
    userPrefs.prefs.qa = qa
    userPrefs.savePrefs()
    events.emit('qa')
    redraw()
  }
  qa.forEach((id, i) =>
    qaBox.append(
      el(
        'div',
        { class: 'qa-row' },
        el('span', { class: 'sc-drag', title: 'גרירה לשינוי הסדר' }, '⠿'),
        el('span', { class: 'qa-name' }, id === '|' ? '— קו מפריד —' : commands.get(id)?.name || id),
        el(
          'button',
          {
            class: 'btn sm',
            title: 'הזזה למעלה',
            onclick: () => {
              if (i > 0) {
                moveItem(qa, i, i - 1)
                qaSave()
              }
            }
          },
          '▲'
        ),
        el(
          'button',
          {
            class: 'btn sm',
            title: 'הזזה למטה',
            onclick: () => {
              if (i < qa.length - 1) {
                moveItem(qa, i, i + 1)
                qaSave()
              }
            }
          },
          '▼'
        ),
        el(
          'button',
          {
            class: 'btn sm danger',
            title: 'הסרה',
            onclick: () => {
              qa.splice(i, 1)
              qaSave()
            }
          },
          '✕'
        )
      )
    )
  )
  makeSortable(qaBox, {
    handle: '.sc-drag',
    onMove: (a, b) => {
      moveItem(qa, a, b)
      qaSave()
    }
  })
  const addSel = el(
    'select',
    { 'aria-label': 'הוספת כפתור לסרגל הגישה המהירה' },
    el('option', { value: '' }, '+ הוספת פקודה…'),
    el('option', { value: '|' }, '— קו מפריד —'),
    ...[...commands.values()]
      .filter(x => x.name && !qa.includes(x.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'he'))
      .map(x => el('option', { value: x.id }, x.name))
  )
  addSel.onchange = () => {
    if (addSel.value) {
      qa.push(addSel.value)
      qaSave()
    }
  }
  qaPage.append(
    qaBox,
    el(
      'div',
      { style: { display: 'flex', gap: '6px', margin: '6px 0' } },
      addSel,
      el(
        'button',
        {
          class: 'btn sm',
          onclick: () => {
            qa.splice(0, qa.length, ...qaDefault())
            qaSave()
          }
        },
        'ברירת מחדל'
      )
    )
  )

  ribbonCustomizer(organized ? c.querySelector('[data-settings-section="ribbon"]') : c, redraw)
  const modulesPage = organized ? settingsPage(c, 'modules', 'מודולים') : c
  // מודולים – הפעלה וכיבוי של חלקים שלמים בתוכנה
  modulesPage.append(
    el(
      'div',
      { class: 'frm' },
      el('h4', { class: 'frm-sec' }, 'מודולים'),
      ...MODULES.flatMap(m =>
        row(
          m.name,
          el(
            'div',
            {},
            chk(moduleOn(m.id), v => setModule(m.id, v), 'מופעל'),
            el('div', { class: 'hint', style: { margin: '2px 0 0' } }, m.desc)
          ),
          'me'
        )
      )
    )
  )

  if (!organized) addTyping(c, p)
  const resetPage = organized ? settingsPage(c, 'reset', 'איפוס העדפות') : c
  // איפוס כל ההעדפות האישיות (לא נוגע בחיבורים ובהגדרות שלהם)
  resetPage.append(
    el(
      'div',
      { class: 'frm' },
      el('h4', { class: 'frm-sec' }, 'איפוס'),
      ...row(
        'העדפות אישיות',
        el(
          'div',
          {},
          el(
            'button',
            {
              class: 'btn',
              onclick: async () => {
                if (
                  !(await confirmDlg(
                    'איפוס ההעדפות',
                    'כל ההעדפות האישיות (תצוגה, סרגל, קיצורים, מודולים) יחזרו לברירת המחדל. החיבורים והגדרות העימוד שלהם לא משתנים.',
                    'איפוס'
                  ))
                )
                  return
                resetPrefs(userPrefs.prefs)
                userPrefs.savePrefs()
                toast('ההעדפות אופסו. כדאי לסגור ולפתוח את רושם.', [], 7000)
                redraw()
              }
            },
            'איפוס לברירת המחדל'
          ),
          el('div', { class: 'hint', style: { margin: '2px 0 0' } }, 'לשימוש אם משהו בממשק התנהג מוזר אחרי עדכון.')
        ),
        'me'
      )
    )
  )
}

function addTyping(c, p, paste = c) {
  // כתיבה כמו ב־Word
  const typing = [
    ...row(
      'מספור אוטומטי',
      el(
        'div',
        {},
        chk(
          p.autoList !== false,
          v => {
            p.autoList = v
            userPrefs.savePrefs()
          },
          'פעיל'
        ),
        el(
          'div',
          { class: 'hint', style: { margin: '2px 0 0' } },
          'הקלדת "1." או "א." ורווח בתחילת פסקה יוצרת רשימה ממוספרת; "-" ורווח – תבליטים. Ctrl+Z מבטל.'
        )
      ),
      'me'
    )
  ]
  typing.push(
    ...row(
      'תיקון אוטומטי',
      el(
        'div',
        {},
        el('button', { type: 'button', class: 'btn', onclick: () => autoCorrectDialog() }, 'אפשרויות תיקון אוטומטי…'),
        el(
          'div',
          { class: 'hint', style: { margin: '2px 0 0' } },
          'החלפת טקסט בזמן ההקלדה, קישורים, שברים, קווים, מירכאות אנגליות ומקש Insert.'
        )
      ),
      'me'
    ),
    ...row(
      'סרגל צף',
      el(
        'div',
        {},
        chk(
          p.miniBar !== false,
          v => {
            p.miniBar = v
            userPrefs.savePrefs()
          },
          'פעיל'
        ),
        el(
          'div',
          { class: 'hint', style: { margin: '2px 0 0' } },
          'סרגל קטן עם כלי העיצוב השכיחים, ליד טקסט שסומן בעכבר ומעל תפריט הלחיצה הימנית.'
        )
      ),
      'me'
    )
  )
  const pasteRows = [
    ...row(
      'אפשרויות הדבקה',
      el(
        'div',
        {},
        chk(
          p.pasteMenu !== false,
          v => {
            p.pasteMenu = v
            userPrefs.savePrefs()
          },
          'פעיל'
        ),
        el(
          'div',
          { class: 'hint', style: { margin: '2px 0 0' } },
          'אחרי הדבקה מופיע ליד הסמן כפתור 📋 לבחירה: עיצוב מקורי, התאמה ליעד או טקסט בלבד.'
        )
      ),
      'me'
    )
  ]
  if (paste !== c) {
    c.querySelector('.frm').append(...typing)
    paste.querySelector('.frm').append(...pasteRows)
  } else {
    c.append(el('div', { class: 'frm' }, el('h4', { class: 'frm-sec' }, 'הקלדה'), ...typing, ...pasteRows))
  }
}
