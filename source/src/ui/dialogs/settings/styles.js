// הגדרות › סגנונות וטיפוגרפיה
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el, clone, HEADING_FORMATS } from '../../../util.js'
import { promptDlg } from '../../dom.js'
import { HEADING_DECOS } from '../../../doc/model.js'
import { chk, fontOpts, fontOptsReq, linkCells, num, scope, sel, txt } from '../controls.js'
import { specialIndentCtl } from '../paragraph.js'

export function tStyles(c, redraw, ctx) {
  const { meta, changed } = ctx
  c.append(
    el(
      'div',
      { class: 'sm-launch' },
      el(
        'div',
        {},
        el('strong', {}, 'מנהל הסגנונות'),
        el('div', { class: 'hint' }, 'עריכה עם תצוגה מקדימה. פתיחת המנהל תסגור את ההגדרות ותשמור את השינויים.')
      ),
      el('button', { class: 'btn pri sm', type: 'button', onclick: ctx.openStyleManager }, 'פתיחת מנהל הסגנונות')
    )
  )
  const P = meta.styles.para
  c.append(el('h4', { style: { margin: '4px 0' } }, 'סגנונות פסקה ', scope('doc')))
  const t = el('table', { class: 'tbl para-styles' })
  t.append(
    el(
      'tr',
      {},
      ...[
        'שם',
        'גופן',
        'גודל',
        'ריווח',
        'יישור',
        'שורה אחרונה במרכז',
        'הזחה מיוחדת',
        'מילים מודגשות',
        'רווח אחרי',
        'הבא'
      ].map(h => el('th', {}, h))
    )
  )
  for (const [id, s] of Object.entries(P)) {
    t.append(
      el(
        'tr',
        {},
        el(
          'td',
          {},
          txt(s.name, v => {
            s.name = v
            changed()
          })
        ),
        el(
          'td',
          {},
          sel(fontOptsReq, s.font, v => {
            s.font = v
            changed()
          })
        ),
        el(
          'td',
          {},
          num(s.size, v => {
            s.size = v || 12
            changed()
          })
        ),
        el(
          'td',
          {},
          num(
            s.lh,
            v => {
              s.lh = v || 1.5
              changed()
            },
            0.05,
            1,
            3
          )
        ),
        el(
          'td',
          {},
          sel(
            [
              ['justify', 'שני הצדדים'],
              ['right', 'ימין'],
              ['center', 'מרכז'],
              ['left', 'שמאל']
            ],
            s.align,
            v => {
              s.align = v
              changed()
            }
          )
        ),
        el(
          'td',
          {},
          el('input', {
            type: 'checkbox',
            checked: s.lastCenter || null,
            onchange: e => {
              s.lastCenter = e.target.checked
              changed()
            }
          })
        ),
        el(
          'td',
          {},
          specialIndentCtl(
            { firstIndent: s.firstIndent, indent2: s.indent2 },
            ch => {
              s.indent2 = !!ch.indent2
              if (ch.firstIndent) s.firstIndent = ch.firstIndent
              else delete s.firstIndent
              if (ch.hang && !s.indent) s.indent = ch.hang
              changed()
            },
            false
          )
        ),
        el(
          'td',
          {},
          num(
            s.lead,
            v => {
              s.lead = v || 0
              changed()
            },
            1,
            0,
            12
          )
        ),
        el(
          'td',
          {},
          num(s.spaceAfter, v => {
            s.spaceAfter = v || 0
            changed()
          })
        ),
        el(
          'td',
          {},
          sel(
            Object.entries(P).map(([k, x]) => [k, x.name]),
            s.next || id,
            v => {
              s.next = v
              changed()
            }
          )
        )
      )
    )
  }
  c.append(linkCells(t))
  c.append(
    el(
      'div',
      { style: { margin: '6px 0 12px' } },
      el(
        'button',
        {
          class: 'btn sm',
          onclick: async () => {
            const name = await promptDlg('סגנון פסקה חדש', 'שם הסגנון:', 'סגנון חדש')
            if (!name) return
            P['u' + Math.random().toString(36).slice(2, 6)] = { ...clone(P.body), name }
            changed()
            redraw()
          }
        },
        '+ סגנון פסקה חדש'
      )
    )
  )
  c.append(el('h4', { style: { margin: '4px 0' } }, 'כותרות ', scope('doc')))
  const h = el('table', { class: 'tbl' })
  h.append(el('tr', {}, ...['רמה', 'גופן', 'גודל', 'עיצוב', 'מספור', 'יישור'].map(x => el('th', {}, x))))
  for (const lv of [1, 2, 3, 4]) {
    const s = meta.styles.heading[lv]
    h.append(
      el(
        'tr',
        {},
        el('td', {}, 'כותרת ' + lv),
        el(
          'td',
          {},
          sel(fontOptsReq, s.font, v => {
            s.font = v
            changed()
          })
        ),
        el(
          'td',
          {},
          num(s.size, v => {
            s.size = v || 14
            changed()
          })
        ),
        el(
          'td',
          {},
          sel(Object.entries(HEADING_DECOS), s.deco, v => {
            s.deco = v
            changed()
          })
        ),
        el(
          'td',
          {},
          sel(
            Object.entries(HEADING_FORMATS)
              .filter(([k]) => k !== 'hier')
              .map(([k, f]) => [k, f.name]),
            s.num,
            v => {
              s.num = v
              changed()
            }
          )
        ),
        el(
          'td',
          {},
          sel(
            [
              ['center', 'מרכז'],
              ['right', 'ימין'],
              ['justify', 'שני הצדדים']
            ],
            s.align,
            v => {
              s.align = v
              changed()
            }
          )
        )
      )
    )
  }
  c.append(h)
  c.append(
    el(
      'div',
      { style: { margin: '6px 0 12px' } },
      chk(
        meta.styles.headingNumbering.hier,
        v => {
          meta.styles.headingNumbering.hier = v
          changed()
        },
        'מספור היררכי לכל הכותרות (1, 1.1, 1.1.1)'
      )
    )
  )
  c.append(el('h4', { style: { margin: '4px 0' } }, 'סגנונות תווים ', scope('doc')))
  const ct = el('table', { class: 'tbl' })
  ct.append(el('tr', {}, ...['סגנון', 'מודגש', 'גופן', 'קנה מידה'].map(x => el('th', {}, x))))
  for (const s of Object.values(meta.styles.chars)) {
    ct.append(
      el(
        'tr',
        {},
        el('td', {}, s.name),
        el(
          'td',
          {},
          el('input', {
            type: 'checkbox',
            checked: s.bold || null,
            onchange: e => {
              s.bold = e.target.checked
              changed()
            }
          })
        ),
        el(
          'td',
          {},
          sel(fontOpts, s.font, v => {
            s.font = v
            changed()
          })
        ),
        el(
          'td',
          {},
          num(
            s.scale,
            v => {
              s.scale = v || 1
              changed()
            },
            0.05,
            0.5,
            2
          )
        )
      )
    )
  }
  c.append(linkCells(ct))
}
