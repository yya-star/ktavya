// חלון "כותרת עליונה" כמו ב־Word: טקסט לעמוד אי־זוגי ולזוגי, "שונה בזוגי ובאי־זוגי", "עמוד ראשון שונה".
// {פרק} = הכותרת הנוכחית, {שם} = שם החיבור (doc/headers.js). "חזרה לרגיל" מוחק את ההגדרות ומחזיר את הבחירה הפשוטה.
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { el } from '../../util.js'
import { HEADER_TOKENS } from '../../doc/headers.js'
import { dialog } from '../dom.js'
import { chk, row, txt } from './controls.js'

export function headersDialog() {
  const P = docState.meta.layout.page
  const st = {
    odd:
      P.hdrOdd ??
      (P.headerText && !['auto', 'book', 'title'].includes(P.headerText) ? P.headerText : HEADER_TOKENS.chapter),
    even: P.hdrEven ?? HEADER_TOKENS.title,
    diff: !!P.hdrDiffOddEven || P.headerText === 'book',
    first: !!P.hdrFirst,
    rule: P.headerRule !== false
  }
  const field = k => {
    const i = txt(
      st[k],
      v => {
        st[k] = v
      },
      { style: { width: '100%' } }
    )
    const tok = t =>
      el(
        'button',
        {
          class: 'btn',
          type: 'button',
          onclick: () => {
            const p = i.selectionStart ?? i.value.length
            i.value = i.value.slice(0, p) + t + i.value.slice(i.selectionEnd ?? p)
            st[k] = i.value
            i.focus()
          }
        },
        t
      )
    return el('div', {}, i, el('div', { class: 'hdr-tokens' }, tok(HEADER_TOKENS.chapter), tok(HEADER_TOKENS.title)))
  }
  const evenRow = row('עמוד זוגי (שמאלי)', field('even'))
  const showEven = () =>
    evenRow.forEach(e => {
      e.style.display = st.diff ? '' : 'none'
    })
  const body = el(
    'div',
    { class: 'frm' },
    ...row('עמוד אי־זוגי (ימני)', field('odd')),
    ...row(
      '',
      chk(
        st.diff,
        v => {
          st.diff = v
          showEven()
        },
        'שונה בעמודים זוגיים ואי־זוגיים'
      )
    ),
    ...evenRow,
    ...row(
      '',
      chk(
        st.first,
        v => {
          st.first = v
        },
        'עמוד ראשון שונה – בלי כותרת ומספר עמוד בעמוד הראשון של החיבור ושל כל מקטע'
      )
    ),
    ...row(
      '',
      chk(
        st.rule,
        v => {
          st.rule = v
        },
        'קו מתחת לכותרת'
      )
    ),
    el(
      'div',
      { class: 'hint', style: { gridColumn: '1 / -1' } },
      '{פרק} – הכותרת הנוכחית בעמוד, {שם} – שם החיבור. בייצוא ל־Word: כותרות עליונות נפרדות לזוגי/אי־זוגי/ראשון, ו־{פרק} כשדה STYLEREF.'
    )
  )
  showEven()
  dialog({
    title: 'כותרת עליונה',
    size: 'small',
    body,
    buttons: [
      {
        label: 'החלה',
        cls: 'pri',
        click: () => {
          Object.assign(P, {
            header: true,
            hdrOdd: st.odd,
            hdrEven: st.diff ? st.even : null,
            hdrDiffOddEven: st.diff,
            hdrFirst: st.first,
            headerRule: st.rule
          })
          editorHooks.metaChanged()
        }
      },
      {
        label: 'חזרה לכותרת הרגילה',
        click: () => {
          for (const k of ['hdrOdd', 'hdrEven', 'hdrDiffOddEven', 'hdrFirst']) delete P[k]
          editorHooks.metaChanged()
        }
      },
      { label: 'ביטול' }
    ]
  })
}
