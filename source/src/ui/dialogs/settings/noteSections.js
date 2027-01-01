import { el, clone, newId } from '../../../util.js'
import { services } from '../../../ctx/services.js'
import { makeSortable, moveItem } from '../../sortable.js'
import { renameSystem, templateLayout } from '../../../doc/model.js'
import { fontOptsReq, num, scope, sel, txt } from '../controls.js'
import { SECTION_PLACES, sectionFields, sectionAccordion, shareGroup } from './sectiongroups.js'
import { commentaryFields, markFields } from './commentary.js'
import { bottomGroups } from './notegroups.js'
import { groupsOff, sectionOff } from './layoutitems.js'
import { groupsOf, holderOf, placeFor, setPosition, sharesSide } from '../../../doc/notegroups.js'
import { gapSynced, notesInCols } from '../../../doc/notecolgap.js'
import { GAP_LABEL, docGap, gapSyncRow } from '../gapsync.js'
import { leadChars } from '../../styles/leadfield.js'
import { LEAD_CHOICES, leadOfSection, setLeadTo, setSectionLead } from '../../styles/bodynotes.js'
const charsOf = (s, update) =>
  leadChars(
    sel(LEAD_CHOICES, 'until', () => {}),
    s.leadTo,
    v => {
      setLeadTo(s, v)
      update()
    }
  )

/** off(field, sec) – ביוצר התבניות בלבד: למה שדה לא פועל בצורת הדף (הוא נעול, עם ההסבר), או ריק */
export function noteSections(c, redraw, { meta, changed, draft = false, off = () => '', organized = false, nameOf }) {
  const L = meta.layout
  const sorted = !groupsOff(L) && !!groupsOf(L)
  // צד שכבר עומד בו פירוש: הבחירה מחליפה ביניהם, וכתוב לאן עובר מי שהיה שם
  const placeName = (s, [id, name]) => {
    const holder = holderOf(L, s, id)
    return [id, holder ? `${name} – במקום "${holder.title}", שיעבור ל${SECTION_PLACES[placeFor(L, s, id)]}` : name]
  }
  const accordion = organized ? sectionAccordion(meta) : null
  if (!organized) c.append(el('h4', { style: { margin: '14px 0 6px' } }, 'מדורים ', scope('doc')))
  c.append(
    el(
      'div',
      { class: 'hint' },
      organized
        ? 'בחרו מדור לעריכה. לחיצה על סוג הערה משייכת אותו למדור הזה.'
        : 'כל מדור מקבל מערכת אחת או יותר. מיקום: תחתית העמוד, צד פנימי/חיצוני, שוליים (כותרות צד), סוף החיבור, בתוך הטקסט, או מוסתר. ״רציף״ = ההערות זו אחר זו בפסקה אחת כמו במשנה ברורה.'
    )
  )
  // צורת המפרשים נקבעת לחיבור הפתוח ולא לתבנית
  if (!draft)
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
  const panel = bottomGroups(L, { nameOf, changed, redraw })
  if (panel) c.append(panel)
  // גרירה בידית ⠿ לסידור המדורים (וגם ▲/▼)
  const secList = el('div', { class: 'sec-list' + (organized ? ' sec-accordion' : '') })
  c.append(secList)
  if (!off('order', null))
    makeSortable(secList, {
      handle: '.sc-drag',
      onMove: (a, b) => {
        moveItem(L.sections, a, b)
        changed()
        redraw()
      }
    })
  L.sections.forEach((s, i) => {
    let refresh = () => {}
    const update = () => {
      changed()
      refresh()
    }
    const locked = off('order', s)
    const field = (id, name, ctrl) => {
      const why = off(id, s)
      if (why) {
        ctrl.disabled = true
        ctrl.title = why
      }
      const label = el('label', why ? { class: 'lm-off', title: why } : {}, name)
      if (organized) {
        label.classList.add('l')
        label.dataset.noteField = ctrl.dataset.noteField = id
      }
      return [label, ctrl]
    }
    // שדות של פירוש אחד מוצגים רק במקום שבו הם פועלים; שינוי של אחד יכול להוסיף או להסיר אחרים
    const own = () =>
      Object.entries(
        commentaryFields(
          s,
          L,
          () => {
            update()
            redraw()
          },
          gapSynced(meta)
        )
      ).flatMap(([id, [name, ctrl]]) =>
        (id === 'sep' && s.position !== 'margin' && !(sorted && s.position === 'bottom')) || sectionOff(id, s, L)
          ? []
          : field(id, name, ctrl)
      )
    const chips = el('div', { class: 'chips' })
    for (const sy of meta.systems) {
      chips.append(
        el(
          organized ? 'button' : 'span',
          {
            type: organized ? 'button' : null,
            'aria-pressed': organized ? String(s.systems.includes(sy.id)) : null,
            'data-system-id': organized ? sy.id : null,
            class: 'chip' + (s.systems.includes(sy.id) ? ' on' : ''),
            onclick: e => {
              const dialog = organized && e.detail === 0 ? c.closest('.dlg') : null
              accordion?.select(s.id)
              for (const o of L.sections) o.systems = o.systems.filter(x => x !== sy.id)
              s.systems.push(sy.id)
              update()
              redraw()
              dialog
                ?.querySelector(
                  '[data-section-card="' + CSS.escape(s.id) + '"] .chip[data-system-id="' + CSS.escape(sy.id) + '"]'
                )
                ?.focus()
            }
          },
          sy.name
        )
      )
    }
    const children = [
      el(
        'div',
        { class: 'sc-head' },
        locked || organized ? null : el('span', { class: 'sc-drag', title: 'גרירה לשינוי הסדר' }, '⠿'),
        txt(s.title, v => {
          // בחיבור עצמו זה השם של סוג ההערות, והוא נשאר גם בתבניות האחרות; בתבנית – רק שלה
          if (!draft && v && s.systems.length === 1) renameSystem(meta, s.systems[0], v)
          else Object.assign(s, { title: v, titleSet: true })
          update()
        }),
        el(
          'button',
          {
            class: 'btn sm',
            disabled: !!locked || (organized && i === 0),
            title: locked || (organized ? 'הזזה למעלה' : null),
            onclick: () => {
              if (i > 0) {
                L.sections.splice(i - 1, 0, L.sections.splice(i, 1)[0])
                update()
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
            disabled: !!locked || (organized && i === L.sections.length - 1),
            title: locked || (organized ? 'הזזה למטה' : null),
            onclick: () => {
              if (i < L.sections.length - 1) {
                L.sections.splice(i + 1, 0, L.sections.splice(i, 1)[0])
                update()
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
            title: organized ? 'מחיקת מדור ריק' : null,
            onclick: () => {
              if (s.systems.length) {
                services.toast('העבר תחילה את המערכות למדור אחר')
                return
              }
              L.sections.splice(i, 1)
              update()
              redraw()
            }
          },
          '✕'
        )
      ),
      el('div', { style: { margin: '2px 0 6px' } }, el('span', { class: 'hint' }, 'מערכות: '), chips),
      sharesSide(L, s)
        ? el('div', { class: 'hint' }, 'בצד הזה עומד עוד מדור, ושניהם מוצגים בטור אחד. אפשר להעביר אחד מהם למקום אחר.')
        : null,
      sectionFields(
        el(
          'div',
          { class: 'sec-grid' },
          ...field(
            'position',
            'מיקום',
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
              ].map(x => placeName(s, x)),
              s.position,
              v => {
                setPosition(L, s, v)
                update()
                redraw()
              }
            )
          ),
          ...field(
            'columns',
            'טורים',
            num(
              s.columns,
              v => {
                s.columns = Math.max(1, Math.min(4, v || 1))
                s.colsManual = true
                update()
              },
              1,
              1,
              4
            )
          ),
          // במדור שעומד לבדו בכמה טורים יש פקד משלו (commentary.js)
          ...(draft || s.position !== 'bottom' || !notesInCols(L) || !sectionOff('colGap', s, L)
            ? []
            : field('noteGapSync', GAP_LABEL, gapSyncRow(docGap(meta), changed).at(-1))),
          ...field(
            'widthFrac',
            'רוחב',
            num(
              s.widthFrac,
              v => {
                s.widthFrac = v || 1
                update()
              },
              0.05,
              0.2,
              1
            )
          ),
          ...field(
            'sideBySide',
            'לצד הקודם',
            el('input', {
              type: 'checkbox',
              checked: s.sideBySide || null,
              onchange: e => {
                s.sideBySide = e.target.checked
                update()
              }
            })
          ),
          ...field(
            'runIn',
            'צורה',
            sel(
              [
                ['1', 'רציף'],
                ['0', 'כל הערה בשורה חדשה']
              ],
              s.runIn ? '1' : '0',
              v => {
                s.runIn = v === '1'
                update()
              }
            )
          ),
          ...field(
            'font',
            'גופן',
            sel(fontOptsReq, s.font, v => {
              s.font = v
              update()
            })
          ),
          ...field(
            'fontSize',
            'גודל',
            num(s.fontSize, v => {
              s.fontSize = v || 10
              update()
            })
          ),
          ...field(
            'lh',
            'ריווח',
            num(
              s.lh,
              v => {
                s.lh = v || 1.4
                update()
              },
              0.05,
              1,
              2.5
            )
          ),
          ...field(
            'align',
            'יישור',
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
                update()
              }
            )
          ),
          ...field(
            'showTitle',
            'כותרת המדור',
            el('input', {
              type: 'checkbox',
              checked: s.showTitle || null,
              onchange: e => {
                s.showTitle = e.target.checked
                update()
              }
            })
          ),
          ...field(
            'lead',
            'דיבור המתחיל',
            sel(LEAD_CHOICES, leadOfSection(s), v => {
              setSectionLead(s, v)
              update()
              redraw()
            })
          ),
          ...(leadOfSection(s) === 'until' ? field('leadTo', 'עד אילו תווים', charsOf(s, update)) : []),
          ...field(
            'indent2',
            'הזחת שורה שנייה',
            sel(
              [
                ['', 'ללא'],
                ['word', 'עד המילה השנייה'],
                ['label', 'מתחת למילה שאחרי אות הביאור']
              ],
              s.indent2 === 'label' ? 'label' : s.indent2 ? 'word' : '',
              v => {
                s.indent2 = v === 'label' ? v : !!v || undefined
                update()
              }
            )
          ),
          ...field(
            'lastCenter',
            'שורה אחרונה במרכז',
            sel(
              [
                ['', 'לא'],
                ['note', 'בכל ביאור'],
                ['run', 'בסוף הרצף (ביאורים ברצף)']
              ],
              s.lastCenter === 'run' ? 'run' : s.lastCenter ? 'note' : '',
              v => {
                s.lastCenter = v === 'run' ? v : !!v || undefined
                update()
              }
            )
          ),
          ...field(
            'labelBold',
            'סימון מודגש',
            el('input', {
              type: 'checkbox',
              checked: s.labelBold || null,
              onchange: e => {
                s.labelBold = e.target.checked
                update()
              }
            })
          ),
          ...field(
            'contMark',
            '״המשך״ בעמוד הבא',
            el('input', {
              type: 'checkbox',
              checked: s.contMark || null,
              onchange: e => {
                s.contMark = e.target.checked
                update()
              }
            })
          ),
          ...own(),
          ...(draft
            ? Object.entries(
                markFields(
                  meta.systems.filter(x => s.systems.includes(x.id)),
                  update
                )
              ).flatMap(([id, [name, ctrl]]) => field(id, name, ctrl))
            : [])
        ),
        organized,
        group => {
          shareGroup(L, s, group)
          update()
          redraw()
        }
      )
    ]
    if (accordion) {
      const card = accordion.card(s, children, locked)
      refresh = card.refresh
      secList.append(card.details)
    } else secList.append(el('div', { class: 'sec-card' }, ...children))
  })
  c.append(
    el(
      'button',
      {
        class: 'btn sm',
        onclick: () => {
          const id = 'x' + newId()
          L.sections.push({
            ...clone(templateLayout('regular', []).sections[3]),
            id,
            title: 'מדור חדש',
            systems: []
          })
          accordion?.select(id)
          changed()
          redraw()
        }
      },
      '+ מדור חדש'
    )
  )
}
