import { el, clone, newId } from '../../../util.js'
import { services } from '../../../ctx/services.js'
import { makeSortable, moveItem } from '../../sortable.js'
import { templateLayout } from '../../../doc/model.js'
import { fontOptsReq, linkGrid, num, scope, sel, txt } from '../controls.js'
import { LEAD_CHOICES, leadOfSection, setSectionLead } from '../../styles/bodynotes.js'
export function noteSections(c, redraw, { meta, changed }) {
  const L = meta.layout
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
        linkGrid(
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
            sel(LEAD_CHOICES, leadOfSection(s), v => {
              setSectionLead(s, v)
              changed()
            }),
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
}
