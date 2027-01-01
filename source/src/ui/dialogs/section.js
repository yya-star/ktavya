// חלון מעבר מקטע – איפה המקטע מתחיל, כמה טורים, רווח בין טורים, הדף, השוליים ומספור העמודים שלו (ריק = כמו בחיבור).
// pos = מיקום מעבר מקטע קיים (עריכה, גם בלחיצה כפולה עליו), או null להוספה במקום הסמן.
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { el, newId } from '../../util.js'
import { schema } from '../../doc/schema.js'
import { SECTION_ATTRS, SECTION_STARTS, colsActive } from '../../doc/sections.js'
import { dialog } from '../dom.js'
import { chk, sel, num, row } from './controls.js'
import { draftGap, gapSyncRow } from './gapsync.js'
import { editorHooks } from '../../ctx/editor.js'
import { insertBlock } from '../../commands/insert.js'
import { formatSelect, startRow } from './numberfields.js'

export function sectionAt(state, pos) {
  const n = pos != null ? state.doc.nodeAt(pos) : null
  return n && n.type.name === 'section_break' ? n : null
}

export function sectionDialog(pos = null) {
  const view = docState.view,
    tab = docState.tab,
    doc0 = view.state.doc // החלון שייך לחיבור ולמצב שבהם נפתח
  const cur = sectionAt(view.state, pos)
  if (pos != null && !cur) return
  const st = { ...SECTION_ATTRS, ...(cur ? cur.attrs : {}) }
  const L = docState.meta.layout,
    P = L.page
  const regular = colsActive(docState.meta), // גם בפריסת הדפסה
    noteGap = draftGap(docState.meta)
  const margin = (k, name) =>
    row(
      name,
      el(
        'span',
        {},
        num(
          st[k],
          v => {
            st[k] = v
          },
          0.5,
          0,
          80
        ),
        ' מ״מ ',
        el('span', { class: 'hint' }, '(בחיבור: ' + (P[k] ?? '') + ')')
      )
    )
  const body = el(
    'div',
    { class: 'frm' },
    ...row(
      'המקטע מתחיל',
      sel(SECTION_STARTS, st.start, v => {
        st.start = v
      })
    ),
    ...row(
      'טורים',
      sel(
        [
          ['', 'כמו בחיבור (' + (L.body.columns || 1) + ')'],
          ['1', 'טור אחד'],
          ['2', 'שני טורים'],
          ['3', 'שלושה טורים'],
          ['4', 'ארבעה טורים'],
          ['5', 'חמישה טורים'],
          ['6', 'שישה טורים']
        ],
        st.cols ?? '',
        v => {
          st.cols = v ? +v : null
        }
      )
    ),
    ...row(
      'קו בין הטורים',
      sel(
        [
          ['', 'כמו בחיבור'],
          ['1', 'עם קו'],
          ['0', 'בלי קו']
        ],
        st.colRule == null ? '' : st.colRule ? '1' : '0',
        v => {
          st.colRule = v === '' ? null : v === '1'
        }
      )
    ),
    ...row(
      'רווח בין טורים',
      el(
        'span',
        {},
        num(
          st.colGap,
          v => {
            st.colGap = v
          },
          0.5,
          0,
          30
        ),
        ' מ״מ ',
        el('span', { class: 'hint' }, '(ריק = ' + (L.body.colGap || 4) + ')')
      )
    ),
    ...gapSyncRow(noteGap),
    regular
      ? null
      : el(
          'div',
          { class: 'hint', style: { gridColumn: '1 / -1', color: '#9a6200' } },
          'הטורים יישמרו בחיבור ויופיעו בעימוד בסיסי ובפריסת הדפסה. בעימוד הנוכחי ישתנו רק השוליים.'
        ),
    el('h4', { class: 'frm-sec' }, 'הדף של המקטע (ריק = כמו בחיבור)'),
    ...row('כיוון', orientSelect()),
    ...margin('top', 'עליון'),
    ...margin('bottom', 'תחתון'),
    ...margin('inner', 'פנימי'),
    ...margin('outer', 'חיצוני'),
    el('h4', { class: 'frm-sec' }, 'מספרי העמודים מכאן והלאה'),
    ...row(
      'צורת המספר',
      formatSelect(st.pnFmt, v => (st.pnFmt = v), P.pageNumFmt || 'heb')
    ),
    ...startRow(st.pnStart, v => (st.pnStart = v), 'sect-start'),
    ...row(
      'בלי מספר עמוד',
      chk(!!st.pnHide, v => (st.pnHide = v || null), 'במקטע הזה')
    )
  )
  // דף, שוליים ומספור משלו יש רק למקטע שמתחיל בעמוד חדש
  function orientSelect() {
    const wide = st.w && st.h ? st.w > st.h : null,
      docWide = P.w > P.h
    return sel(
      [
        ['', 'כמו בחיבור (' + (docWide ? 'לרוחב' : 'לאורך') + ')'],
        ['portrait', 'לאורך'],
        ['landscape', 'לרוחב']
      ],
      wide == null ? '' : wide ? 'landscape' : 'portrait',
      v => {
        const [a, b] = [st.w || P.w, st.h || P.h].sort((x, y) => x - y)
        if (!v) st.w = st.h = null
        else [st.w, st.h] = v === 'landscape' ? [b, a] : [a, b]
      }
    )
  }
  const ok = () => {
    // אם הלשונית התחלפה או שהחיבור השתנה מאז שהחלון נפתח – לא מחילים על מקום אחר
    if (docState.tab !== tab || docState.view !== view || view.state.doc !== doc0) {
      services.toast('החיבור השתנה מאז שהחלון נפתח. יש לפתוח שוב את הגדרות המקטע.')
      return
    }
    const v = view
    const attrs = { ...st, id: cur ? cur.attrs.id : newId() }
    if (cur) {
      const tr = v.state.tr.setNodeMarkup(pos, null, attrs)
      tr.setSelection(NodeSelection.create(tr.doc, pos))
      v.dispatch(tr.scrollIntoView())
    } else {
      insertBlock(schema.nodes.section_break.create(attrs)) // אחרי הפסקה שבה הסמן
    }
    if (noteGap.dirty()) {
      noteGap.apply()
      editorHooks.metaChanged()
    }
    v.focus()
  }
  dialog({
    title: cur ? 'מאפייני המקטע' : 'מעבר מקטע',
    size: 'small layout-section',
    body,
    buttons: [
      { label: cur ? 'עדכון' : 'הוספה', cls: 'pri', click: ok },
      cur && {
        label: 'כותרות המקטע…',
        click: () => {
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))
          import('./headers.js').then(m => m.headersDialog(undefined, undefined, { scope: 'section' }))
        }
      },
      { label: 'ביטול' }
    ].filter(Boolean)
  })
}
