// חלון "עיצוב מספרי עמודים", כמו ב־Word: צורת המספר, הקישוט, מספר הפרק, ומאיזה מספר מתחילים – בחיבור או במקטע
import { applyScoped, currentSection, scopesNow } from '../../commands/sectionscope.js'
import { docState } from '../../ctx/doc.js'
import { pageLabel, pageNumText } from '../../doc/pagenumbers.js'
import { el } from '../../util.js'
import { box, hint } from './actionForm.js'
import { chk, num, row, sel } from './controls.js'
import { formatSelect, startRow } from './numberfields.js'

const ORNAMENTS = [
  ['', 'ללא'],
  ['dash', '– א –'],
  ['dots', '• א •'],
  ['diamond', '◆ א ◆'],
  ['leaf', '❦ א ❧'],
  ['star', '✶ א ✶'],
  ['tilde', '~ א ~'],
  ['paren', '(א)'],
  ['bracket', '[א]']
]
const SEPARATORS = [
  ['-', 'מקף: ב-5'],
  ['.', 'נקודה: ב.5'],
  [':', 'נקודתיים: ב:5'],
  ['–', 'קו מפריד: ב–5']
]

export function pageNumberDialog() {
  const { meta } = docState,
    P = meta.layout.page,
    section = currentSection(),
    own = section?.node.attrs || {},
    draft = {
      fmt: P.pageNumFmt || 'heb',
      orn: P.pageNumOrn || '',
      first: P.firstPage || 1,
      daf: P.firstDaf || 2,
      chapter: P.pageNumChap || 0,
      sep: P.pageNumSep || '-'
    },
    part = { pnFmt: own.pnFmt || null, pnStart: own.pnStart ?? null, pnHide: !!own.pnHide }
  const scopes = scopesNow()
  let scope = scopes.length > 1 && (section || own.pnFmt) ? 'section' : 'doc'

  const sample = el('div', { class: 'pn-sample', 'aria-live': 'polite' })
  const draw = () => {
    const page = { ...P, pageNumFmt: draft.fmt, pageNumOrn: draft.orn, firstPage: draft.first, firstDaf: draft.daf }
    if (scope === 'section') {
      if (part.pnFmt) page.pageNumFmt = part.pnFmt
      page.firstPage = part.pnStart ?? page.firstPage
    }
    const M = { layout: { page } },
      chapter = draft.chapter ? 'א' + draft.sep : ''
    sample.replaceChildren(
      ...(scope === 'section' && part.pnHide
        ? [el('span', { class: 'hint' }, 'בלי מספר בעמודים של המקטע')]
        : [0, 1, 2].map(i => el('span', {}, pageNumText(M, i).replace(pageLabel(M, i), chapter + pageLabel(M, i)))))
    )
  }
  const firstRow = row(
      'מתחיל במספר',
      num(
        draft.first,
        v => {
          draft.first = Math.max(1, Math.round(v || 1))
          draw()
        },
        1,
        1,
        9999
      )
    ),
    dafRow = row(
      'מתחיל בדף',
      num(
        draft.daf,
        v => {
          draft.daf = Math.max(2, Math.min(400, Math.round(v || 2)))
          draw()
        },
        1,
        2,
        400
      )
    )
  const sepRow = row(
    'בין הפרק למספר',
    sel(SEPARATORS, draft.sep, v => {
      draft.sep = v
      draw()
    })
  )
  const show = () => {
    dafRow.forEach(e => (e.hidden = draft.fmt !== 'daf'))
    sepRow.forEach(e => (e.hidden = !draft.chapter))
    whole.hidden = scope !== 'doc'
    partial.hidden = scope === 'doc'
    draw()
  }
  const whole = el(
    'div',
    { class: 'frm' },
    ...row(
      'צורת המספר',
      formatSelect(draft.fmt, v => {
        draft.fmt = v || 'heb'
        show()
      })
    ),
    ...row(
      'קישוט',
      sel(ORNAMENTS, draft.orn, v => {
        draft.orn = v
        draw()
      })
    ),
    ...firstRow,
    ...dafRow,
    ...row(
      'מספר הפרק',
      sel(
        [
          ['0', 'בלי מספר הפרק'],
          ['1', 'לפי כותרת 1'],
          ['2', 'לפי כותרת 2']
        ],
        String(draft.chapter),
        v => {
          draft.chapter = +v
          show()
        }
      )
    ),
    ...sepRow
  )
  const partial = el(
    'div',
    { class: 'frm' },
    ...row(
      'צורת המספר',
      formatSelect(
        part.pnFmt,
        v => {
          part.pnFmt = v
          draw()
        },
        P.pageNumFmt || 'heb'
      )
    ),
    ...startRow(
      part.pnStart,
      v => {
        part.pnStart = v
        draw()
      },
      'pn-start'
    ),
    ...row(
      'בלי מספר עמוד',
      chk(
        part.pnHide,
        v => {
          part.pnHide = v
          draw()
        },
        'במקטע הזה'
      )
    )
  )
  const body = el(
    'div',
    { class: 'pn-dlg' },
    scopes.length > 1
      ? el(
          'div',
          { class: 'frm' },
          ...row(
            'החלה על',
            sel(scopes, scope, v => {
              scope = v
              show()
            })
          )
        )
      : null,
    whole,
    partial,
    sample,
    hint('המספר מוצג כך גם בתוכן העניינים, במפתח ובהפניות. מספר הפרק מוצג רק כשהכותרות ממוספרות.')
  )
  show()
  box('עיצוב מספרי עמודים', body, 'אישור', () => {
    if (docState.meta !== meta) return true
    if (scope === 'section') return applyScoped('section', { ...part, pnHide: part.pnHide || null }, () => {})
    Object.assign(P, { pageNumFmt: draft.fmt, pageNumOrn: draft.orn, firstPage: draft.first })
    if (draft.fmt === 'daf') P.firstDaf = draft.daf
    if (draft.chapter) Object.assign(P, { pageNumChap: draft.chapter, pageNumSep: draft.sep })
    else delete P.pageNumChap
    return applyScoped('doc', {}, () => {})
  })
}
