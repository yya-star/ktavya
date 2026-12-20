// חלון "כותרת עליונה ותחתונה": לכל כותרת שלושה אזורים – ימין, מרכז, שמאל – ובכל אזור טקסט ושדות
// (מספר העמוד, הכותרת הנוכחית, שם החיבור…; doc/headers.js). זוגי ואי־זוגי, עמוד ראשון שונה, קו מתחת לכותרת.
// "חזרה לכותרת הרגילה" מוחק את האזורים ומחזיר את הכותרת ומספר העמוד שהיו.
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { el } from '../../util.js'
import { ZONE_FIELDS, zonesFromClassic, setZones, clearZones, fillZone } from '../../doc/headers.js'
import { dialog } from '../dom.js'
import { chk } from './controls.js'

const ZONE_NAMES = ['ימין', 'מרכז', 'שמאל']
const SAMPLE = { page: 'ז', pages: 'קכ', chapter: 'פרק שני', h1: 'פרק שני', h2: 'סימן ג', title: 'שם החיבור' }

export function headersDialog() {
  const P = docState.meta.layout.page
  const Z = JSON.parse(JSON.stringify(P.hfZones || zonesFromClassic(P)))
  const st = { diff: !!P.hdrDiffOddEven, first: !!P.hdrFirst, rule: P.headerRule !== false }
  let lastInput = null
  const inputs = []
  const zoneRow = (part, kind, label) =>
    el(
      'div',
      { class: 'hfz-row' },
      el('span', { class: 'hfz-label' }, label),
      ...ZONE_NAMES.map((name, i) => {
        const inp = el('input', {
          type: 'text',
          dir: 'rtl',
          value: Z[part][kind][i] || '',
          placeholder: name,
          'aria-label': label + ' – ' + name
        })
        inp.addEventListener('focus', () => (lastInput = inp))
        inp.addEventListener('input', () => {
          Z[part][kind][i] = inp.value
          paint()
        })
        inp._zone = [part, kind, i]
        inputs.push(inp)
        return inp
      })
    )
  const block = (kind, title) =>
    el(
      'fieldset',
      { class: 'hfz-block', 'data-kind': kind },
      el('legend', {}, title),
      zoneRow('top', kind, 'כותרת עליונה'),
      zoneRow('bottom', kind, 'כותרת תחתונה')
    )
  const oddBlock = block('odd', 'עמוד אי־זוגי'),
    evenBlock = block('even', 'עמוד זוגי')
  // הוספת שדה לאזור האחרון שהסמן היה בו
  const fieldSel = el(
    'select',
    { 'aria-label': 'הוספת שדה' },
    el('option', { value: '' }, 'הוספת שדה…'),
    ...ZONE_FIELDS.map(([tok, name]) => el('option', { value: tok }, name))
  )
  fieldSel.onchange = () => {
    const tok = fieldSel.value
    fieldSel.value = ''
    const inp = lastInput || inputs[0]
    if (!tok || !inp) return
    const a = inp.selectionStart ?? inp.value.length,
      b = inp.selectionEnd ?? a
    inp.value = inp.value.slice(0, a) + tok + inp.value.slice(b)
    const [part, kind, i] = inp._zone
    Z[part][kind][i] = inp.value
    inp.focus()
    inp.setSelectionRange(a + tok.length, a + tok.length)
    paint()
  }
  // תצוגה: העמוד האי־זוגי עם הדוגמה
  const zone = z =>
    el('div', { class: 'hfz-prev-line' }, ...z.map((t, i) => el('span', { class: 'hfz hfz' + i }, fillZone(t, SAMPLE))))
  const prev = el('div', { class: 'hfz-prev', 'aria-hidden': 'true' })
  const paint = () => {
    const top = zone(Z.top.odd)
    top.classList.toggle('rule', st.rule)
    prev.replaceChildren(top, el('div', { class: 'hfz-prev-body' }), zone(Z.bottom.odd))
  }
  const showEven = () => {
    evenBlock.hidden = !st.diff
    oddBlock.querySelector('legend').textContent = st.diff ? 'עמוד אי־זוגי' : 'כל העמודים'
  }
  const body = el(
    'div',
    { class: 'hfz-dlg' },
    el('div', { class: 'hfz-tools' }, fieldSel, el('span', { class: 'hint' }, 'השדה נכנס לאזור שהסמן היה בו.')),
    oddBlock,
    evenBlock,
    el(
      'div',
      { class: 'hfz-opts' },
      chk(
        st.diff,
        v => {
          st.diff = v
          showEven()
        },
        'שונה בעמודים זוגיים ואי־זוגיים'
      ),
      chk(
        st.first,
        v => {
          st.first = v
        },
        'עמוד ראשון שונה – בלי כותרות בעמוד הראשון של החיבור ושל כל מקטע'
      ),
      chk(
        st.rule,
        v => {
          st.rule = v
          paint()
        },
        'קו מתחת לכותרת העליונה'
      )
    ),
    prev,
    el(
      'div',
      { class: 'hint' },
      'בקובץ Word: כותרות עליונות ותחתונות עם טאב במרכז ובקצה, ומספר העמוד והכותרת הנוכחית כשדות.'
    )
  )
  showEven()
  paint()
  dialog({
    title: 'כותרת עליונה ותחתונה',
    size: 'mid',
    body,
    focus: () => inputs[1],
    buttons: [
      {
        label: 'החלה',
        cls: 'pri',
        click: () => {
          Object.assign(P, { hdrDiffOddEven: st.diff, hdrFirst: st.first, headerRule: st.rule })
          setZones(P, Z)
          editorHooks.metaChanged()
        }
      },
      {
        label: 'חזרה לכותרת הרגילה',
        click: () => {
          clearZones(P)
          for (const k of ['hdrOdd', 'hdrEven', 'hdrDiffOddEven', 'hdrFirst']) delete P[k]
          editorHooks.metaChanged()
        }
      },
      { label: 'ביטול' }
    ]
  })
}
