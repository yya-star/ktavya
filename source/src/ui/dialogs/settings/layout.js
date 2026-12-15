// הגדרות › עימוד ומדורים
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el, clone, newId } from '../../../util.js'
import { services } from '../../../ctx/services.js'
import {
  RULE_STYLES,
  TORANI_RULES,
  ruleStyle,
  setRuleStyle,
  SIDE_PLACES,
  sideConf,
  setSideConf
} from '../../../doc/notelook.js'
import { sideHeadsDialog } from '../../notes/sideheads.js'
import { makeSortable, moveItem } from '../../sortable.js'
import { TEMPLATES, pageSizes, templateLayout, setBottomColumns } from '../../../doc/model.js'
import { MARGIN_PRESETS, chk, fontOptsReq, num, row, scope, sel, txt } from '../controls.js'
import { hfEdges } from '../../../doc/hfedges.js'

export function tLayout(c, redraw, ctx) {
  const { meta, changed } = ctx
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
        'div',
        {
          class: 'tplcard' + (L.template === k ? ' on' : ''),
          onclick: () => {
            services.ui.setTemplate(k)
            redraw()
          }
        },
        el('div', { class: 'tp-ic' }, { regular: '▭', mb: '▤', sa: '▥', gemara: '▦' }[k]),
        el('div', {}, t.name),
        el('div', { class: 'tp-d' }, t.desc)
      )
    )
  }
  c.append(cards)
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
      ...row(
        'גודל עמוד',
        sel(
          Object.keys(pageSizes(P)).map(k => [k, k]),
          P.size,
          v => {
            const [w, h] = pageSizes(P)[v]
            Object.assign(P, { size: v, w, h })
            changed()
          }
        ),
        'doc'
      ),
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
      ...row(
        'שוליים מוכנים',
        el(
          'div',
          { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
          ...MARGIN_PRESETS.map(([name, m]) =>
            el(
              'button',
              {
                class: 'btn sm',
                title: `עליון ${m.top} · תחתון ${m.bottom} · פנימי ${m.inner} · חיצוני ${m.outer} מ״מ`,
                onclick: () => {
                  Object.assign(P, m)
                  changed()
                  redraw()
                }
              },
              name
            )
          )
        )
      ),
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
  c.append(el('h4', { style: { margin: '14px 0 6px' } }, 'מדורים ', scope('doc')))
  c.append(
    el(
      'div',
      { class: 'hint' },
      'כל מדור מקבל מערכת אחת או יותר. מיקום: תחתית העמוד, צד פנימי/חיצוני, שוליים (כותרות צד), סוף החיבור, בתוך הטקסט, או מוסתר. ״רציף״ = ההערות זו אחר זו בפסקה אחת כמו במשנה ברורה.'
    )
  )
  c.append(
    el(
      'div',
      { style: { margin: '4px 0 8px' } },
      el(
        'button',
        { class: 'btn sm', onclick: () => services.ui.notesForm() },
        '☷ צורת המפרשים: רציף, ללא ציון, דיבור המתחיל…'
      )
    )
  )
  // גרירה בידית ⠿ לסידור המדורים (וגם ▲/▼)
  const secList = el('div', { class: 'sec-list' })
  c.append(secList)
  makeSortable(secList, {
    handle: '.sc-drag',
    onMove: (a, b) => {
      moveItem(L.sections, a, b)
      changed()
      redraw()
    }
  })
  L.sections.forEach((s, i) => {
    const chips = el('div', { class: 'chips' })
    for (const sy of meta.systems) {
      chips.append(
        el(
          'span',
          {
            class: 'chip' + (s.systems.includes(sy.id) ? ' on' : ''),
            onclick: () => {
              for (const o of L.sections) o.systems = o.systems.filter(x => x !== sy.id)
              s.systems.push(sy.id)
              changed()
              redraw()
            }
          },
          sy.name
        )
      )
    }
    secList.append(
      el(
        'div',
        { class: 'sec-card' },
        el(
          'div',
          { class: 'sc-head' },
          el('span', { class: 'sc-drag', title: 'גרירה לשינוי הסדר' }, '⠿'),
          txt(s.title, v => {
            s.title = v
            changed()
          }),
          el(
            'button',
            {
              class: 'btn sm',
              onclick: () => {
                if (i > 0) {
                  L.sections.splice(i - 1, 0, L.sections.splice(i, 1)[0])
                  changed()
                  redraw()
                }
              }
            },
            '▲'
          ),
          el(
            'button',
            {
              class: 'btn sm',
              onclick: () => {
                if (i < L.sections.length - 1) {
                  L.sections.splice(i + 1, 0, L.sections.splice(i, 1)[0])
                  changed()
                  redraw()
                }
              }
            },
            '▼'
          ),
          el(
            'button',
            {
              class: 'btn sm danger',
              onclick: () => {
                if (s.systems.length) {
                  services.toast('העבר תחילה את המערכות למדור אחר')
                  return
                }
                L.sections.splice(i, 1)
                changed()
                redraw()
              }
            },
            '✕'
          )
        ),
        el('div', { style: { margin: '2px 0 6px' } }, el('span', { class: 'hint' }, 'מערכות: '), chips),
        el(
          'div',
          { class: 'sec-grid' },
          el('label', {}, 'מיקום'),
          sel(
            [
              ['bottom', 'תחתית העמוד'],
              ['inner', 'צד פנימי'],
              ['outer', 'צד חיצוני'],
              ['right', 'צד ימין'],
              ['left', 'צד שמאל'],
              ['margin', 'כותרות צד בשוליים'],
              ['end', 'סוף החיבור'],
              ['inline', 'בתוך הטקסט בסוגריים'],
              ['hidden', 'מוסתר']
            ],
            s.position,
            v => {
              s.position = v
              changed()
            }
          ),
          el('label', {}, 'טורים'),
          num(
            s.columns,
            v => {
              s.columns = Math.max(1, Math.min(4, v || 1))
              s.colsManual = true
              changed()
            },
            1,
            1,
            4
          ),
          el('label', {}, 'רוחב'),
          num(
            s.widthFrac,
            v => {
              s.widthFrac = v || 1
              changed()
            },
            0.05,
            0.2,
            1
          ),
          el('label', {}, 'לצד הקודם'),
          el('input', {
            type: 'checkbox',
            checked: s.sideBySide || null,
            onchange: e => {
              s.sideBySide = e.target.checked
              changed()
            }
          }),
          el('label', {}, 'צורה'),
          sel(
            [
              ['1', 'רציף'],
              ['0', 'כל הערה בשורה חדשה']
            ],
            s.runIn ? '1' : '0',
            v => {
              s.runIn = v === '1'
              changed()
            }
          ),
          el('label', {}, 'גופן'),
          sel(fontOptsReq, s.font, v => {
            s.font = v
            changed()
          }),
          el('label', {}, 'גודל'),
          num(s.fontSize, v => {
            s.fontSize = v || 10
            changed()
          }),
          el('label', {}, 'ריווח'),
          num(
            s.lh,
            v => {
              s.lh = v || 1.4
              changed()
            },
            0.05,
            1,
            2.5
          ),
          el('label', {}, 'יישור'),
          sel(
            [
              ['justify', 'לשני הצדדים'],
              ['right', 'לימין'],
              ['left', 'לשמאל'],
              ['center', 'למרכז']
            ],
            s.align || 'justify',
            v => {
              s.align = v === 'justify' ? undefined : v
              changed()
            }
          ),
          el('label', {}, 'כותרת המדור'),
          el('input', {
            type: 'checkbox',
            checked: s.showTitle || null,
            onchange: e => {
              s.showTitle = e.target.checked
              changed()
            }
          }),
          el('label', {}, 'דיבור המתחיל'),
          sel(
            [
              ['none', 'ללא'],
              ['until', 'עד הנקודה'],
              ['words', 'מילים ראשונות']
            ],
            s.lead,
            v => {
              s.lead = v
              changed()
            }
          ),
          el('label', {}, 'הזחת שורה שנייה'),
          el('input', {
            type: 'checkbox',
            checked: s.indent2 || null,
            title: 'בכל ביאור במדור – השורה השנייה ואילך עד המילה השנייה',
            onchange: e => {
              s.indent2 = e.target.checked || undefined
              changed()
            }
          }),
          el('label', {}, 'שורה אחרונה במרכז'),
          el('input', {
            type: 'checkbox',
            checked: s.lastCenter || null,
            onchange: e => {
              s.lastCenter = e.target.checked || undefined
              changed()
            }
          }),
          el('label', {}, 'סימון מודגש'),
          el('input', {
            type: 'checkbox',
            checked: s.labelBold || null,
            onchange: e => {
              s.labelBold = e.target.checked
              changed()
            }
          }),
          el('label', {}, '״המשך״ בעמוד הבא'),
          el('input', {
            type: 'checkbox',
            checked: s.contMark || null,
            onchange: e => {
              s.contMark = e.target.checked
              changed()
            }
          })
        )
      )
    )
  })
  c.append(
    el(
      'button',
      {
        class: 'btn sm',
        onclick: () => {
          L.sections.push({
            ...clone(templateLayout('regular', []).sections[3]),
            id: 'x' + newId(),
            title: 'מדור חדש',
            systems: []
          })
          changed()
          redraw()
        }
      },
      '+ מדור חדש'
    )
  )
  // פרופילים
  c.append(el('h4', { style: { margin: '14px 0 6px' } }, 'פרופילי הפקה ', scope('doc')))
  c.append(el('div', { class: 'hint' }, 'פרופיל מסתיר מדורים בתצוגה ובהדפסה בלבד – התוכן נשאר בקובץ.'))
  for (const p of meta.profiles) {
    const chips = el('div', { class: 'chips' })
    for (const s of L.sections)
      chips.append(
        el(
          'span',
          {
            class: 'chip' + (p.hide.includes(s.id) ? '' : ' on'),
            title: 'לחיצה: הצגה/הסתרה',
            onclick: () => {
              p.hide = p.hide.includes(s.id) ? p.hide.filter(x => x !== s.id) : [...p.hide, s.id]
              changed()
              redraw()
            }
          },
          s.title
        )
      )
    c.append(
      el(
        'div',
        { class: 'sec-card' },
        el(
          'div',
          { class: 'sc-head' },
          el('input', {
            type: 'radio',
            name: 'prof',
            checked: meta.profile === p.id || null,
            onchange: () => {
              meta.profile = p.id
              changed()
            }
          }),
          txt(p.name, v => {
            p.name = v
            changed()
          })
        ),
        chips
      )
    )
  }
  c.append(
    el(
      'button',
      {
        class: 'btn sm',
        onclick: () => {
          meta.profiles.push({ id: 'p' + newId(), name: 'דף לשיעור', hide: [] })
          changed()
          redraw()
        }
      },
      '+ פרופיל'
    )
  )
}
