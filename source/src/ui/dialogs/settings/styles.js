// הגדרות › סגנונות וטיפוגרפיה
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { bodyStyle } from '../../../doc/bodylook.js'
import { el, clone, HEADING_FORMATS } from '../../../util.js'
import { promptDlg } from '../../dom.js'
import { headInk } from '../../../ornaments/looks.js'
import { headLooks, lookField } from '../../looks/lookgrid.js'
import { chk, fontOpts, fontOptsReq, linkCells, num, scope, sel, txt } from '../controls.js'
import { specialIndentCtl } from '../paragraph.js'
import { headingNumberDialog } from '../../styles/headingnumber.js'
import { settingsPage } from './pages.js'
import { rememberStyle, stylePrefs } from './styleprefs.js'

export function tStyles(c, redraw, ctx) {
  const { meta, changed, organized } = ctx
  c.append(
    el(
      'div',
      { class: 'sm-launch' + (organized ? ' style-pref-launch' : '') },
      el(
        'div',
        {},
        organized ? null : el('strong', {}, 'מנהל הסגנונות'),
        el(
          'div',
          { class: 'hint' },
          organized
            ? 'פתיחת המנהל שומרת את השינויים.'
            : 'עריכה עם תצוגה מקדימה. פתיחת המנהל תסגור את ההגדרות ותשמור את השינויים.'
        )
      ),
      el(
        'button',
        { class: 'btn pri sm', type: 'button', onclick: ctx.openStyleManager },
        organized ? 'מנהל הסגנונות…' : 'פתיחת מנהל הסגנונות'
      )
    )
  )
  const P = meta.styles.para
  const paraPage = organized ? settingsPage(c, 'para-styles', 'סגנונות פסקה') : c
  if (!organized) c.append(el('h4', { style: { margin: '4px 0' } }, 'סגנונות פסקה ', scope('doc')))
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
              s.indent2 = ch.indent2 || false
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
  paraPage.append(
    organized
      ? stylePrefs(
          t,
          meta,
          'para',
          Object.entries(P).map(([id, style]) => ({ id, style, name: () => style.name }))
        )
      : linkCells(t)
  )
  paraPage.append(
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
            const id = 'u' + Math.random().toString(36).slice(2, 6)
            P[id] = { ...clone(bodyStyle(meta)), name }
            delete P[id].word // סגנון חדש אינו הסגנון של Word שהועתק
            if (organized) rememberStyle(meta, 'para', id)
            changed()
            redraw()
          }
        },
        '+ סגנון פסקה חדש'
      )
    )
  )
  const headingPage = organized ? settingsPage(c, 'heading-styles', 'כותרות') : c
  if (!organized) c.append(el('h4', { style: { margin: '4px 0' } }, 'כותרות ', scope('doc')))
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
          lookField(
            () => headLooks(headInk(s)),
            s.deco || 'plain',
            v => {
              s.deco = v
              changed()
            },
            'עיצוב כותרת ' + lv
          )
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
              if (v === 'custom') return headingNumberDialog(lv, redraw)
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
  headingPage.append(
    organized
      ? stylePrefs(
          h,
          meta,
          'heading',
          [1, 2, 3, 4].map(lv => ({
            id: String(lv),
            style: meta.styles.heading[lv],
            name: () => 'כותרת ' + lv
          }))
        )
      : h
  )
  headingPage.append(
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
  const charPage = organized ? settingsPage(c, 'char-styles', 'סגנונות תווים') : c
  if (!organized) c.append(el('h4', { style: { margin: '4px 0' } }, 'סגנונות תווים ', scope('doc')))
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
  charPage.append(
    organized
      ? stylePrefs(
          ct,
          meta,
          'char',
          Object.entries(meta.styles.chars).map(([id, style]) => ({ id, style, name: () => style.name }))
        )
      : linkCells(ct)
  )
}
