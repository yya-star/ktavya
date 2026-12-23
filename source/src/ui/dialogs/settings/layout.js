import { pageSizePicker, marginButtons } from './pageControls.js'
import { noteSections } from './noteSections.js'
import { productionProfiles } from './productionProfiles.js'
// הגדרות › עימוד ומדורים
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el } from '../../../util.js'
import { services } from '../../../ctx/services.js'
import { userPrefs } from '../../../ctx/prefs.js'
import {
  RULE_STYLES,
  TORANI_RULES,
  ruleStyle,
  setRuleStyle,
  SIDE_PLACES,
  sideConf,
  setSideConf,
  PAIR_GAP
} from '../../../doc/notelook.js'
import { sideHeadsDialog } from '../../notes/sideheads.js'
import { TEMPLATES, setBottomColumns } from '../../../doc/model.js'
import { chk, num, row, sel } from '../controls.js'
import { hfEdges } from '../../../doc/hfedges.js'
import { myLayoutCards } from '../mylayouts.js'
import { bookAlignDefault, bookAlignOn } from '../../pages/bookalign.js'

// העדפה של המשתמש ולא של החיבור: אותו חיבור ואותה תבנית אפשר לעמד בכל אחד מהמנועים
function enginePicker(changed, redraw) {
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

export function tLayout(c, redraw, ctx) {
  const { meta, changed, ux } = ctx
  const L = meta.layout,
    P = L.page
  c.append(
    el(
      'div',
      { class: 'hint' },
      'כל הגדרות העימוד נשמרות בחיבור. החלפת תבנית שומרת את ההגדרות של התבנית הקודמת, כך שאפשר לחזור אליה.'
    )
  )
  const cards = el('div', { class: 'tplcards' })
  for (const [k, t] of Object.entries(TEMPLATES)) {
    cards.append(
      el(
        ux ? 'button' : 'div',
        {
          class: 'tplcard' + (!L.mine && L.template === k ? ' on' : ''),
          type: ux ? 'button' : null,
          'aria-pressed': ux ? String(!L.mine && L.template === k) : null,
          'data-template-name': ux ? t.name : null,
          'data-template': ux ? k : null,
          style: ux ? { color: 'inherit', font: 'inherit' } : null,
          onclick: e => {
            services.ui.setTemplate(k)
            redraw()
            if (ux && !e.detail) document.querySelector('.dlg.settings [data-template="' + k + '"]')?.focus()
          }
        },
        el('div', { class: 'tp-ic' }, { regular: '▭', mb: '▤', sa: '▥', gemara: '▦' }[k]),
        el('div', {}, t.name),
        el('div', { class: 'tp-d' }, t.desc)
      )
    )
  }
  c.append(
    cards,
    myLayoutCards(meta, k => services.ui.setTemplate(k), redraw)
  )
  c.append(...enginePicker(changed, redraw))
  c.append(
    el(
      'div',
      { class: 'frm' },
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
      ),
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
      ),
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
      ),
      ...((userPrefs.prefs.layoutEngine === 'lines' || userPrefs.prefs.bookPair !== 'off') && L.template === 'mb'
        ? row(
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
          )
        : []),
      ...row(
        'שורות פתיחה בדף גמרא',
        num(
          L.body.crownLines ?? 4,
          v => {
            L.body.crownLines = Math.max(0, Math.min(10, Math.round(v || 0)))
            changed()
          },
          1,
          0,
          10
        )
      ),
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
      ),
      ...row(
        'טורים בעימוד רגיל',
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
      // נשמר בתבנית: כל תבנית ("העימודים שלי") יכולה להיות שונה. בלי ערך – לפי התבנית (בסיסי ומשנה ברורה – כן)
      ...(bookAlignOn() && !meta.word && !meta.leaflet
        ? row(
            'יישור טורי הגוף',
            chk(
              L.body.alignCols ?? bookAlignDefault(meta),
              v => {
                L.body.alignCols = v
                changed()
              },
              'בעימוד הספר סוף הטורים באותו גובה בכל עמוד'
            ),
            'doc'
          )
        : []),
      ...row('גודל עמוד', pageSizePicker(P, changed), 'doc'),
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
      ),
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
      ),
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
      ),
      ...row('שוליים מוכנים', marginButtons(P, changed, redraw)),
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
      ),
      // מרחק הכותרת העליונה ומספר העמוד מקצה הדף (בפריסת הדפסה כמו ב־Word: כותרת גבוהה דוחפת את הטקסט)
      ...(!meta.word && !meta.leaflet
        ? row(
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
        : row(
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
          )),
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
          sel(
            [
              ['heb', 'אותיות'],
              ['num', 'ספרות']
            ],
            P.pageNumFmt,
            v => {
              P.pageNumFmt = v
              changed()
            }
          ),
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
        )
      ),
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
      ),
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
      ),
      ...row(
        'רוחב פירושי צד (חלק מהטור)',
        num(
          L.body.sideWidth,
          v => {
            L.body.sideWidth = v || 0.26
            changed()
          },
          0.01,
          0.1,
          0.45
        )
      ),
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
              L.chapterStart = { mode: L.chapterStart?.mode || 'none', level: +v }
              changed()
            }
          )
        )
      ),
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
      ),
      ...row(
        'רווח בין הגוף להערות (מ״מ)',
        num(L.notesGap, v => {
          L.notesGap = v || 0
          changed()
        })
      ),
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
      ),
      ...row(
        'מילוי עמודים',
        chk(
          L.fillPage !== false,
          v => {
            L.fillPage = v
            changed()
          },
          'בלי רווח ריק בין הגוף לביאורים (ביאור אחרון רשאי להתחיל בשורה אחת; תמיד מתחיל בעמוד של הציון)'
        )
      ),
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
      ),
      ...row(
        'מפריד מעל ההערות',
        sel(RULE_STYLES, ruleStyle(meta), v => {
          setRuleStyle(meta, v)
          changed()
        })
      ),
      ...row(
        'מפריד בעימוד התורני',
        sel(TORANI_RULES, meta.settings.toraniRule || '', v => {
          if (v) meta.settings.toraniRule = v
          else delete meta.settings.toraniRule
          changed()
        })
      ),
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
  )
  noteSections(c, redraw, ctx)
  productionProfiles(c, redraw, ctx)
}
