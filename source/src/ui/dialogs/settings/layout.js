import { appendLayoutRows, lockRows } from './layoutgroups.js'
import { settingsPage } from './pages.js'
import { tWrite } from './write.js'
import { pageSizePicker, marginButtons } from './pageControls.js'
import { noteSections } from './noteSections.js'
import { productionProfiles } from './productionProfiles.js'
// הגדרות › עימוד ומדורים
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el } from '../../../util.js'
import { services } from '../../../ctx/services.js'
import { userPrefs } from '../../../ctx/prefs.js'
import {
  NOTE_GAP,
  RULE_STYLES,
  TORANI_RULES,
  ruleStyle,
  setRuleStyle,
  SIDE_PLACES,
  sideConf,
  setSideConf,
  setToraniRule,
  markSettings,
  PAIR_BELOW,
  PAIR_GAP
} from '../../../doc/notelook.js'
import { sideHeadsDialog } from '../../notes/sideheads.js'
import { layoutKey, setBottomColumns } from '../../../doc/model.js'
import { mbLayoutLook, mbLookOn, mbPrint, mbStyles } from '../../../doc/mblook.js'
import { docState } from '../../../ctx/doc.js'
import { events } from '../../../ctx/events.js'
import { chk, num, row, sel } from '../controls.js'
import { docGap, gapSyncRow } from '../gapsync.js'
import { formatSelect } from '../numberfields.js'
import { LAYOUT_ITEMS } from './layoutitems.js'
import { commentaryRows, forBoth } from './commentary.js'
import { hfEdges } from '../../../doc/hfedges.js'
import { myLayoutCards } from '../mylayouts.js'
import { oldTemplatesOn, shownTemplates } from '../templatelist.js'
import { bookAlignDefault, bookAlignOn } from '../../pages/bookalign.js'

// העדפה של המשתמש ולא של החיבור: אותו חיבור ואותה תבנית אפשר לעמד בכל אחד מהמנועים
export function enginePicker(changed, redraw) {
  return [
    el(
      'div',
      { class: 'frm' },
      ...row(
        'מנוע העימוד',
        sel(
          [
            ['lines', 'המנוע החדש (ברירת המחדל)'],
            ['book', 'המנוע הקודם']
          ],
          userPrefs.prefs.layoutEngine === 'lines' ? 'lines' : 'book',
          v => {
            userPrefs.prefs.layoutEngine = v
            userPrefs.savePrefs()
            changed()
            redraw()
          }
        ),
        'me'
      )
    ),
    el(
      'div',
      { class: 'hint' },
      'המנוע החדש מהיר יותר בחיבור גדול. הוא מתאים לעימוד בסיסי, לתבנית הרגילה ולמשנה ברורה, עם כל סוגי התוכן: טבלאות, תמונות, רשימות, כותרות צד והערות סוף. ' +
        'שאר התבניות, וחיבור שיש בו דבר שהוא עוד לא תומך בו, מעומדים במנוע הקודם. באיזה מנוע נעשה העימוד – בריחוף על מספר העמודים שבחלונית.'
    )
  ]
}

// הנושא והתבניות של כל שורה רשומים בקטלוג (layoutitems.js), שגם יוצר התבניות קורא ממנו
const at = (id, ...nodes) => ({ id, topic: LAYOUT_ITEMS[id].topic, only: LAYOUT_ITEMS[id].only || null, nodes })

function lastLineRow(title, at, key, label, changed) {
  const set = v => {
    at[key] = v
    changed()
  }
  return row(title, chk(!!at[key], set, label), 'doc')
}

function dafInput(P, changed) {
  const i = num(
    P.firstDaf || 2,
    v => {
      P.firstDaf = Math.max(2, Math.min(400, Math.round(v || 2)))
      changed()
    },
    1,
    2,
    400
  )
  i.setAttribute('aria-label', 'הדף של העמוד הראשון')
  return i
}

// פריסת הטקסט לגובה העמוד. היחס שייך רק ל"לשני הצדדים"
function verticalRows(B, changed, redraw) {
  const part = (k, name) =>
    el(
      'label',
      {},
      name + ' ',
      num(
        B[k] ?? 50,
        v => {
          B[k] = v ?? 0
          changed()
        },
        5,
        0,
        100
      ),
      ' %'
    )
  const parts = el('div', { class: 'v-parts' }, part('vLines', 'בין השורות'), part('vParas', 'בין הפסקאות')),
    rows = row('הרווח מתחלק', parts),
    show = () => rows.forEach(x => (x.hidden = B.vAlign !== 'justify'))
  show()
  return [
    ...row(
      'הטקסט לגובה העמוד',
      sel(
        [
          ['', 'כרגיל'],
          ['top', 'למעלה'],
          ['center', 'באמצע'],
          ['bottom', 'למטה'],
          ['justify', 'לשני הצדדים']
        ],
        B.vAlign || '',
        v => {
          if (v) B.vAlign = v
          else delete B.vAlign
          show()
          changed()
        }
      )
    ),
    ...rows,
    ...(userPrefs.prefs.layoutEngine === 'lines'
      ? []
      : [
          el(
            'div',
            { class: 'hint', style: { gridColumn: '1 / -1' } },
            'ההגדרה פועלת במנוע העימוד החדש, והעימוד נעשה עכשיו במנוע הקודם. ',
            el(
              'button',
              {
                type: 'button',
                class: 'btn sm',
                onclick: () => {
                  userPrefs.prefs.layoutEngine = 'lines'
                  userPrefs.savePrefs()
                  changed()
                  redraw()
                }
              },
              'מעבר למנוע החדש'
            )
          )
        ])
  ]
}

/** שורות ההגדרה. topic – הנושא בחלון "הגדרות עימוד"; only – התבניות שהשורה נוגעת להן (null: כולן).
 * draft – טיוטה של תבנית: כל השורות נבנות, גם של צורות דף אחרות, והיוצר מסמן מה לא פועל */
export function layoutRows({ meta, changed, draft = false }, redraw) {
  const L = meta.layout,
    P = L.page
  return [
    at(
      'method',
      ...row(
        'שיטת עימוד',
        sel(
          [
            ['adaptive', 'רוחב משתנה לפי הטקסט'],
            ['classic', 'מדורים קלאסיים ברוחב קבוע']
          ],
          L.body.engine || 'adaptive',
          v => {
            L.body.engine = v
            changed()
          }
        )
      )
    ),
    at(
      'mbExpand',
      ...row(
        'משנה ברורה',
        chk(
          L.body.expand !== false,
          v => {
            L.body.expand = v
            changed()
          },
          'הרחבת הפירוש מתחת למדור הקצר'
        )
      )
    ),
    at(
      'pairRatio',
      ...row(
        'חלקו של הטור הימני',
        num(
          L.body.pairRatio || 0.5,
          v => {
            L.body.pairRatio = Math.max(0.2, Math.min(0.8, v || 0.5))
            changed()
          },
          0.05,
          0.2,
          0.8
        )
      )
    ),
    ...((userPrefs.prefs.layoutEngine === 'lines' || userPrefs.prefs.bookPair !== 'off') &&
    (draft || L.template === 'mb')
      ? [
          at(
            'pairGaps',
            ...row(
              'מרווח בין שני הביאורים (מ״מ)',
              num(
                L.body.pairGap ?? PAIR_GAP,
                v => {
                  L.body.pairGap = Math.max(1, Math.min(20, v || PAIR_GAP))
                  changed()
                },
                0.5,
                1,
                20
              )
            ),
            ...(userPrefs.prefs.noteGaps !== 'off'
              ? row(
                  'מרווח מתחת לביאור שנגמר (מ״מ)',
                  num(
                    L.body.pairBelow ?? PAIR_BELOW,
                    v => {
                      L.body.pairBelow = Math.max(0, Math.min(10, v || 0))
                      changed()
                    },
                    0.5,
                    0,
                    10
                  )
                )
              : [])
          )
        ]
      : []),
    at(
      'crownLines',
      ...row(
        'שורות פתיחה בדף גמרא',
        num(
          L.body.crownLines ?? 4,
          v => {
            forBoth(L, 'crown')
            L.body.crownLines = Math.max(0, Math.min(10, Math.round(v || 0)))
            changed()
          },
          1,
          0,
          10
        )
      )
    ),
    ...Object.entries(commentaryRows(L, changed, redraw)).map(([id, nodes]) => at(id, ...nodes)),
    at(
      'notesPlace',
      ...row(
        'ביאורים תחתונים בגמרא, שו״ע, מקביל וטורים',
        sel(
          [
            ['page', 'בתחתית העמוד (מ־2.0)'],
            ['group', 'אחרי כל פסקה (כמו עד 1.9)']
          ],
          L.body.notesPlace || 'page',
          v => {
            L.body.notesPlace = v
            changed()
          }
        )
      )
    ),
    at(
      'columns',
      ...row(
        draft ? 'טורים בטקסט' : 'טורים בעימוד רגיל',
        sel(
          [
            ['1', 'טור אחד'],
            ['2', 'שני טורים'],
            ['3', 'שלושה טורים']
          ],
          L.body.columns || 1,
          v => {
            const was = L.body.columns || 1
            L.body.columns = +v
            // גוף בשני טורים – גם הביאורים בתחתית בשני טורים (אם לא נקבע להם אחרת)
            if (meta.settings.colsFollowBody !== false && +v > 1 !== was > 1) setBottomColumns(meta, +v > 1 ? 2 : 1)
            changed()
          }
        )
      ),
      // ביוצר התבניות הפקד ליד הרווח של הגוף (../layoutmaker/full.js)
      ...(draft ? [] : gapSyncRow(docGap(meta), changed))
    ),
    at(
      'lastCenter',
      ...(!draft && !meta.word && !meta.leaflet && meta.settings.printLayout && meta.settings.plPaginate !== 'template'
        ? lastLineRow('שורה אחרונה של פסקה', meta.settings, 'basicLast', 'במרכז, בטקסט, בכותרות ובהערות', changed)
        : [
            ...lastLineRow('שורה אחרונה של פסקה', L.body, 'lastCenter', 'במרכז, בכל פסקאות הפנים', changed),
            ...lastLineRow('שורה אחרונה של כותרת', L.body, 'lastHeads', 'במרכז, גם בכותרת של שורה אחת', changed)
          ])
    ),
    ...(userPrefs.prefs.layoutEngine === 'lines' && userPrefs.prefs.noteGaps !== 'off'
      ? [
          at(
            'noteGap',
            ...row(
              'מרווח בין ביאור לביאור (מ״מ)',
              num(
                L.body.noteGap ?? NOTE_GAP,
                v => {
                  L.body.noteGap = Math.max(0, Math.min(10, v || 0))
                  changed()
                },
                0.5,
                0,
                10
              )
            )
          )
        ]
      : []),
    ...(mbLookOn() && (L.template === 'mb' ? L.look === 'mb' : draft)
      ? [
          at(
            'mbPrint',
            ...row(
              'מראה כמו בדפוס',
              chk(
                !!L.body.print,
                v => {
                  mbPrint(L, v)
                  changed()
                  redraw()
                },
                'שמות גדולים בלי קו, רווח צר בין הטורים, ושתי שורות לפני המעבר לרוחב העמוד'
              ),
              'doc'
            ),
            ...(L.body.print
              ? row(
                  'גודל שמות הביאורים (נק׳)',
                  num(
                    L.body.titleSize,
                    v => {
                      L.body.titleSize = Math.max(8, Math.min(30, v || 15))
                      changed()
                    },
                    0.5,
                    8,
                    30
                  )
                )
              : []),
            ...(L.body.print && userPrefs.prefs.layoutEngine === 'lines' && userPrefs.prefs.noteGaps !== 'off'
              ? row(
                  'שורות מתחת לביאור שנגמר',
                  num(
                    L.body.pairLines || 0,
                    v => {
                      L.body.pairLines = Math.max(0, Math.min(5, Math.round(v || 0)))
                      changed()
                    },
                    1,
                    0,
                    5
                  )
                )
              : [])
          )
        ]
      : []),
    // חיבור שעומד בתבנית לפני המראה החדש שלה לא משתנה מעצמו
    ...(mbLookOn() && L.template === 'mb' && L.look !== 'mb'
      ? [
          at(
            'mbNew',
            ...row(
              'המראה החדש של משנה ברורה',
              el(
                'button',
                {
                  class: 'btn',
                  onclick: () => {
                    mbLayoutLook(L)
                    if (!draft) mbStyles(meta, docState.view.state.doc)
                    changed()
                    redraw()
                  }
                },
                draft ? 'להחיל על התבנית' : 'להחיל על החיבור'
              ),
              'doc'
            )
          )
        ]
      : []),
    // נשמר בתבנית: כל תבנית ("העימודים שלי") יכולה להיות שונה. בלי ערך – לפי התבנית (בסיסי ומשנה ברורה – כן)
    ...(bookAlignOn() && !meta.word && !meta.leaflet
      ? [
          at(
            'alignCols',
            ...row(
              'יישור טורי הגוף',
              chk(
                L.body.alignCols ?? bookAlignDefault,
                v => {
                  L.body.alignCols = v
                  changed()
                },
                'בעימוד הספר סוף הטורים באותו גובה בכל עמוד'
              ),
              'doc'
            )
          )
        ]
      : []),
    at('pageSize', ...row('גודל עמוד', pageSizePicker(meta, changed, redraw), 'doc')),
    at(
      'marginsV',
      ...row(
        'שוליים (מ״מ): עליון / תחתון',
        el(
          'div',
          { style: { display: 'flex', gap: '4px' } },
          num(P.top, v => {
            P.top = v || 0
            changed()
          }),
          num(P.bottom, v => {
            P.bottom = v || 0
            changed()
          })
        )
      )
    ),
    at(
      'marginsH',
      ...row(
        'שוליים: פנימי (שדרה) / חיצוני',
        el(
          'div',
          { style: { display: 'flex', gap: '4px' } },
          num(P.inner, v => {
            P.inner = v || 0
            changed()
          }),
          num(P.outer, v => {
            P.outer = v || 0
            changed()
          })
        )
      )
    ),
    at(
      'mirror',
      ...row(
        'עמודים זוגיים ואי-זוגיים',
        chk(
          P.mirror,
          v => {
            P.mirror = v
            changed()
          },
          'שוליים מראה (פנימי/חיצוני מתחלפים)'
        )
      )
    ),
    at('marginPresets', ...row('שוליים מוכנים', marginButtons(P, changed, redraw))),
    at(
      'gutter',
      ...row(
        'תוספת לכריכה (מ״מ)',
        num(
          P.gutter || 0,
          v => {
            P.gutter = Math.max(0, v || 0)
            changed()
          },
          1,
          0,
          40
        )
      )
    ),
    // מרחק הכותרת העליונה ומספר העמוד מקצה הדף (בפריסת הדפסה כמו ב־Word: כותרת גבוהה דוחפת את הטקסט)
    ...(!draft && !meta.word && !meta.leaflet
      ? [
          at(
            'edges',
            ...row(
              'כותרת עליונה / תחתונה: מרחק מקצה הדף (מ״מ)',
              el(
                'div',
                { style: { display: 'flex', gap: '4px' } },
                num(
                  hfEdges(P).head,
                  v => {
                    P.headerEdge = Math.max(0, v ?? 12.5)
                    changed()
                  },
                  0.5,
                  0,
                  80
                ),
                num(
                  hfEdges(P).foot,
                  v => {
                    P.footerEdge = Math.max(0, v ?? 12.5)
                    changed()
                  },
                  0.5,
                  0,
                  80
                )
              ),
              'doc'
            )
          )
        ]
      : [
          at(
            'headGaps',
            ...row(
              'מרחק כותרת רצה / מספר עמוד (מ״מ)',
              el(
                'div',
                { style: { display: 'flex', gap: '4px' } },
                num(
                  P.headerGap ?? 9,
                  v => {
                    P.headerGap = Math.max(2, v ?? 9)
                    changed()
                  },
                  0.5,
                  2,
                  40
                ),
                num(
                  P.footerGap ?? 3.5,
                  v => {
                    P.footerGap = Math.max(1, v ?? 3.5)
                    changed()
                  },
                  0.5,
                  1,
                  40
                )
              )
            )
          )
        ]),
    at(
      'pageNum',
      ...row(
        'מספור עמודים',
        el(
          'div',
          { style: { display: 'flex', gap: '4px' } },
          sel(
            [
              ['bottom-center', 'למטה במרכז'],
              ['bottom-outer', 'למטה בצד החיצוני'],
              ['bottom-inner', 'למטה בצד הפנימי'],
              ['top-center', 'למעלה במרכז'],
              ['top-outer', 'למעלה בכותרת'],
              ['', 'ללא']
            ],
            P.pageNum,
            v => {
              P.pageNum = v
              changed()
            }
          ),
          formatSelect(P.pageNumFmt, v => {
            P.pageNumFmt = v
            changed()
            redraw?.()
          }),
          el(
            'span',
            { style: { whiteSpace: 'nowrap' } },
            el('span', { class: 'hint', style: { margin: '0 4px' } }, 'מתחיל מ:'),
            num(
              P.firstPage || 1,
              v => {
                P.firstPage = v || 1
                changed()
              },
              1,
              1
            )
          ),
          P.pageNumFmt === 'daf'
            ? el(
                'span',
                { style: { whiteSpace: 'nowrap' } },
                el('span', { class: 'hint', style: { margin: '0 4px' } }, 'עמוד 1 הוא דף:'),
                dafInput(P, changed)
              )
            : null
        )
      )
    ),
    at(
      'header',
      ...row(
        'כותרת רצה',
        el(
          'div',
          { style: { display: 'flex', gap: '4px' } },
          sel(
            [
              ['1', 'מוצגת'],
              ['0', 'מוסתרת']
            ],
            P.header ? '1' : '0',
            v => {
              P.header = v === '1'
              changed()
            }
          ),
          sel(
            [
              ['auto', 'הפרק הנוכחי'],
              ['book', 'שם הספר בעמוד ימני, הפרק בשמאלי'],
              ['title', 'שם החיבור']
            ],
            ['title', 'book'].includes(P.headerText) ? P.headerText : 'auto',
            v => {
              P.headerText = v
              changed()
            }
          ),
          chk(
            P.headerRule,
            v => {
              P.headerRule = v
              changed()
            },
            'קו מתחת'
          )
        )
      )
    ),
    at(
      'hfFont',
      ...row(
        'גופן הכותרת ומספר העמוד',
        el(
          'div',
          { style: { display: 'flex', gap: '4px' } },
          sel('font-opt', P.hfFont || '', v => {
            if (v) P.hfFont = v
            else delete P.hfFont
            changed()
          }),
          num(
            P.hfSize || null,
            v => {
              if (v) P.hfSize = v
              else delete P.hfSize
              changed()
            },
            0.5,
            6,
            30
          ),
          el('span', { class: 'hint' }, 'נקודות (רגיל: 10)')
        )
      )
    ),
    at(
      'sideWidth',
      ...row(
        'רוחב פירושי צד (חלק מהטור)',
        num(
          L.body.sideWidth,
          v => {
            forBoth(L, 'sideW')
            L.body.sideWidth = v || 0.26
            changed()
          },
          0.01,
          0.1,
          0.45
        )
      )
    ),
    at(
      'chapterStart',
      ...row(
        'פתיחת פרק',
        el(
          'div',
          { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
          sel(
            [
              ['none', 'כרגיל, בהמשך העמוד'],
              ['page', 'בעמוד חדש'],
              ['odd', 'בעמוד אי־זוגי (כמו פתיחת ספר, עם עמוד ריק אם צריך)'],
              ['even', 'בעמוד זוגי']
            ],
            L.chapterStart?.mode || 'none',
            v => {
              L.chapterStart = { ...(L.chapterStart || {}), mode: v, level: L.chapterStart?.level || 1 }
              changed()
            }
          ),
          sel(
            [
              ['1', 'כותרת 1'],
              ['2', 'כותרות 1–2'],
              ['3', 'כותרות 1–3']
            ],
            String(L.chapterStart?.level || 1),
            v => {
              L.chapterStart = { ...(L.chapterStart || {}), mode: L.chapterStart?.mode || 'none', level: +v }
              changed()
            }
          )
        )
      )
    ),
    at(
      'chapterDrop',
      ...row(
        'פרק שפותח עמוד מתחיל נמוך (מ״מ)',
        num(
          L.chapterStart?.drop ?? null,
          v => {
            const { drop, ...rest } = { mode: 'none', level: 1, ...(L.chapterStart || {}) }
            L.chapterStart = v ? { ...rest, drop: v } : rest
            changed()
          },
          1,
          0,
          200
        )
      )
    ),
    at('vAlign', ...verticalRows(L.body, changed, redraw)),
    at(
      'widows',
      ...row(
        'שורות יתומות / אלמנות (מינימום)',
        el(
          'div',
          { style: { display: 'flex', gap: '4px' } },
          num(
            L.orphans,
            v => {
              L.orphans = v || 1
              changed()
            },
            1,
            1,
            5
          ),
          num(
            L.widows,
            v => {
              L.widows = v || 1
              changed()
            },
            1,
            1,
            5
          )
        )
      )
    ),
    at(
      'notesGap',
      ...row(
        'רווח בין הגוף להערות (מ״מ)',
        num(L.notesGap, v => {
          L.notesGap = v || 0
          changed()
        })
      )
    ),
    at(
      'notesShort',
      ...row(
        'ביאורים בעמוד קצר',
        sel(
          [
            ['page', 'בתחתית העמוד'],
            ['body', 'צמודים לגוף']
          ],
          L.notesShort || 'page',
          v => {
            L.notesShort = v
            changed()
          }
        )
      )
    ),
    at(
      'fillPage',
      ...row(
        'מילוי עמודים',
        chk(
          L.fillPage !== false,
          v => {
            L.fillPage = v
            changed()
          },
          'בלי רווח ריק בין הגוף לביאורים (ביאור אחרון רשאי להתחיל בשורה אחת; מתחיל בעמוד של הציון, כשיש לו מקום)'
        )
      )
    ),
    at(
      'ruleWidth',
      ...row(
        'אורך קו ההפרדה (חלק מהרוחב)',
        num(
          L.ruleWidth,
          v => {
            L.ruleWidth = v || 0
            changed()
          },
          0.05,
          0,
          1
        )
      )
    ),
    at(
      'noteRule',
      ...row(
        'מפריד מעל ההערות',
        sel(RULE_STYLES, ruleStyle(meta), v => {
          setRuleStyle(meta, v)
          changed()
        })
      )
    ),
    at(
      'toraniRule',
      ...row(
        'מפריד בעימוד התורני',
        sel(TORANI_RULES, markSettings(meta).toraniRule || '', v => {
          setToraniRule(meta, v)
          changed()
        })
      )
    ),
    at(
      'sideHeads',
      ...row(
        'כותרות צד',
        el(
          'div',
          { style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
          sel(SIDE_PLACES, sideConf(meta).side, v => {
            setSideConf(meta, { side: v })
            changed()
          }),
          el('button', { class: 'btn sm', onclick: () => sideHeadsDialog('side') }, 'עיצוב כותרות הצד…')
        )
      )
    )
  ]
}

export function tLayout(c, redraw, ctx) {
  const { meta, changed, ux } = ctx
  const L = meta.layout
  c.append(
    el(
      'div',
      { class: 'hint' },
      'כל הגדרות העימוד נשמרות בחיבור. החלפת תבנית שומרת את ההגדרות של התבנית הקודמת, כך שאפשר לחזור אליה.'
    )
  )
  const cards = el('div', { class: 'tplcards' })
  for (const [k, t] of shownTemplates(meta)) {
    cards.append(
      el(
        ux ? 'button' : 'div',
        {
          class: 'tplcard' + (layoutKey(L) === k ? ' on' : ''),
          type: ux ? 'button' : null,
          'aria-pressed': ux ? String(layoutKey(L) === k) : null,
          'data-template-name': ux ? t.name : null,
          'data-template': ux ? k : null,
          style: ux ? { color: 'inherit', font: 'inherit' } : null,
          onclick: e => {
            services.ui.setTemplate(k)
            redraw()
            if (ux && !e.detail) document.querySelector('.dlg.settings [data-template="' + k + '"]')?.focus()
          }
        },
        el(
          'div',
          { class: 'tp-ic' },
          { regular: '▭', classic: '◫', mb: '▤', sa: '▥', gemara: '▦', nehardea: '▦', friedman: '▥' }[k]
        ),
        el('div', {}, t.name),
        el('div', { class: 'tp-d' }, t.desc)
      )
    )
  }
  const templates = ux && ctx.organized ? settingsPage(c, 'templates', 'תבניות עימוד') : c
  templates.append(
    cards,
    chk(
      oldTemplatesOn(),
      v => {
        userPrefs.prefs.oldTemplates = v
        userPrefs.savePrefs()
        events.emit('ribbon')
        changed()
        redraw()
      },
      'להציג גם את התבניות הישנות'
    ),
    myLayoutCards(meta, k => services.ui.setTemplate(k), redraw)
  )
  if (!ctx.organized) templates.append(...enginePicker(changed, redraw))
  const rows = layoutRows({ ...ctx, changed: () => (changed(), relock()) }, redraw),
    relock = lockRows(rows, meta)
  if (!ctx.organized) {
    c.append(el('div', { class: 'frm' }, ...rows.flatMap(r => r.nodes)))
    noteSections(c, redraw, ctx)
    productionProfiles(c, redraw, ctx)
    return
  }
  tWrite(templates, redraw, ctx)
  for (const [id, title] of [
    ['page', 'עמוד ושוליים'],
    ['heads', 'כותרות ומספור'],
    ['text', 'טורים וטקסט'],
    ['shape', 'צורת הדף'],
    ['notes', 'מרווחים ומפרידים']
  ]) {
    const topicRows = rows.filter(r => LAYOUT_ITEMS[r.id].topic === id)
    if (topicRows.length) appendLayoutRows(settingsPage(c, id, title), topicRows, L.template, true)
  }
  noteSections(settingsPage(c, 'sections', 'מדורי ביאורים'), redraw, ctx)
  const output = settingsPage(c, 'profiles', 'פרופילי הפקה')
  productionProfiles(output, redraw, ctx)
  output.append(el('h4', {}, 'מנוע העימוד'), ...enginePicker(changed, redraw))
}
