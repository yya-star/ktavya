// חלון "כותרת עליונה ותחתונה": לכל כותרת שלושה אזורים – ימין, מרכז, שמאל – ובכל אזור טקסט, שדות (מספר העמוד, הכותרת
// הנוכחית, תאריך…; doc/headerzones.js), עיצוב ותמונה. זוגי ואי־זוגי, עמוד ראשון שונה, מרחק מקצה הדף, וכותרות אחרות במקטע.
// "חזרה לכותרת הרגילה" מוחק את האזורים ומחזיר את הכותרת ומספר העמוד שהיו. הגופן והגודל – לכותרות ולמספר העמוד, בכל מקרה.
import { applyScoped, currentSection, scopesNow } from '../../commands/sectionscope.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { editorHooks } from '../../ctx/editor.js'
import { documentFields } from '../../doc/headerfields.js'
import { copyRow, editableZones } from '../../doc/headerlooks.js'
import { propsOf, setProps } from '../../doc/docprops.js'
import { ZONE_FIELDS, authorOf, clearZones, fillZone, hfFontStyle, setZones, threeOf } from '../../doc/headers.js'
import { bookFoot, bookHead, hfEdges } from '../../doc/hfedges.js'
import { sectionPage } from '../../doc/pagenumbers.js'
import { zoneSpans } from '../../layout/hfzones.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { printLayoutOn } from '../pages/printlayout.js'
import { chk, num, sel } from './controls.js'
import { zoneTools } from './headercell.js'
import { headerRow } from './headerrow.js'

const SAMPLE = { page: 'ז', pages: 'קכ', chapter: 'פרק שני', h1: 'פרק שני', h2: 'סימן ג', title: 'שם החיבור' }
const PARTS = /** @type {('top' | 'bottom')[]} */ (['top', 'bottom'])

/** הכותרות שבתוקף במקטע שבו הסמן: שלו, או של המקטע האחרון שלפניו שיש לו משלו */
function inherited() {
  const at = currentSection()
  let hf = null
  docState.view.state.doc.forEach((n, pos) => {
    if (at && pos <= at.pos && n.type.name === 'section_break') hf = n.attrs.hf || hf
  })
  return hf
}

/** @param {any} [P] הגדרות העמוד: של החיבור, או של טיוטת תבנית @param {() => void} [changed]
 * @param {{ scope?: 'doc' | 'section', focus?: { part: string, kind?: string, i?: number } }} [open] */
export function headersDialog(P = docState.meta.layout.page, changed = () => editorHooks.metaChanged(), open = {}) {
  const ux = userPrefs.prefs.uxReferences !== false,
    { meta } = docState,
    live = P === meta.layout.page,
    scopes = live ? scopesNow() : [],
    scope = (scopes.length > 1 && open.scope) || 'doc'
  // P0 – ההגדרות שמוצגות: של החיבור, או של המקטע
  const P0 = scope === 'section' ? sectionPage(P, { hf: inherited() }) : P
  const Z = editableZones(P0)
  // כשיסמנו "שונה בעמודים זוגיים" יתחילו ממה שיש עכשיו בכל העמודים
  if (P0.hfZones && !P0.hdrDiffOddEven) for (const part of PARTS) copyRow(Z, part, 'odd', 'even')
  const st = {
    diff: !!P0.hdrDiffOddEven,
    first: !!P0.hdrFirst,
    rule: P0.headerRule !== false,
    font: P.hfFont || '',
    size: P.hfSize || null,
    author: authorOf(meta)
  }
  const edges = printLayoutOn() ? hfEdges(P) : { head: bookHead(P), foot: bookFoot(P) }
  Object.assign(st, edges)
  let lastInput = null
  const rows = new Map()
  const block = (kind, title) => {
    const on = {
      focus: input => {
        lastInput = input
        tools.show()
        if (ux) paint()
      },
      change: () => paint()
    }
    const parts = PARTS.map(part => {
      const row = headerRow(Z, part, kind, on)
      rows.set(part + '.' + kind, row)
      return row.el
    })
    return el('fieldset', { class: 'hfz-block', 'data-kind': kind }, el('legend', {}, title), ...parts)
  }
  const inputOf = ([part, kind, i]) => rows.get(part + '.' + kind).inputs[i]
  const current = () => lastInput || inputOf(['top', 'odd', ux ? 1 : 0])
  const tools = zoneTools(
    Z,
    () => current()._zone,
    () => paint()
  )
  const blocks = {
    first: block('first', 'עמוד ראשון'),
    odd: block('odd', 'עמוד אי־זוגי'),
    even: block('even', 'עמוד זוגי')
  }
  // הוספת שדה לאזור האחרון שהסמן היה בו
  const fieldSel = el(
    'select',
    { 'aria-label': 'הוספת שדה' },
    el('option', { value: '' }, 'הוספת שדה…'),
    ...ZONE_FIELDS.map(([tok, name]) => el('option', { value: tok }, name))
  )
  fieldSel.onchange = () => {
    const tok = fieldSel.value,
      input = current()
    fieldSel.value = ''
    if (!tok) return
    const [part, kind] = input._zone
    rows.get(part + '.' + kind).put(input, tok)
    paint()
  }
  const hint = el('span', { class: 'hint' }, 'השדה נכנס לאזור שהסמן היה בו.')
  const zone = (part, kind, sample) =>
    el(
      'div',
      { class: 'hfz-prev-line' },
      ...zoneSpans(
        threeOf(Z, part, kind).map(t => fillZone(t, sample)),
        { hfZones: Z },
        part,
        kind
      )
    )
  const prev = el('div', { class: 'hfz-prev', 'aria-hidden': 'true' })
  const author = el('input', { type: 'text', value: st.author, maxLength: 80, placeholder: 'שם המחבר' })
  author.addEventListener('input', () => {
    st.author = author.value
    paint()
  })
  const authorRow = el('label', { class: 'hfz-author' }, 'שם המחבר בשדה ״שם המחבר״: ', author)
  const paint = () => {
    const [, focused] = current()._zone,
      kind = ux && ((focused === 'even' && st.diff) || (focused === 'first' && st.first)) ? focused : 'odd'
    const fields = documentFields({ ...meta, settings: { ...meta.settings, author: st.author } }),
      { date, hdate, time, author: by, file } = fields,
      sample = { ...SAMPLE, date, hdate, time, author: by || 'שם המחבר', file, page: kind === 'even' ? 'ח' : 'ז' }
    const top = zone('top', kind, sample),
      bottom = zone('bottom', kind, sample),
      font = hfFontStyle({ hfFont: st.font })
    if (ux) {
      const page = kind === 'first' ? 'בעמוד הראשון' : st.diff ? (kind === 'even' ? 'בעמוד זוגי' : 'בעמוד אי־זוגי') : ''
      // כל חלק לעצמו, כדי שהתרגום יכיר אותו. התווית עצמה כבר יכולה להיות מתורגמת
      hint.replaceChildren(...['השדה יתווסף כאן:', current()._name, page].flatMap(t => [el('span', {}, t), ' ']))
      prev.style.fontSize = (st.size || 10) * 0.9 + 'px'
    }
    top.classList.toggle('rule', st.rule)
    for (const line of [top, bottom]) line.style.fontFamily = font.fontFamily || ''
    prev.replaceChildren(top, el('div', { class: 'hfz-prev-body' }), bottom)
    authorRow.hidden = !JSON.stringify([Z.top, Z.bottom]).includes('{מחבר}')
  }
  const showBlocks = () => {
    blocks.even.hidden = !st.diff
    blocks.first.hidden = !st.first
    // אין להכניס שדה לתיבה מוסתרת לאחר ביטול ההפרדה
    if (ux && lastInput?.closest('.hfz-block')?.hidden) {
      const [part, , i] = lastInput._zone
      lastInput = inputOf([part, 'odd', i])
      tools.show()
    }
    if (ux) paint()
    blocks.odd.querySelector('legend').textContent = st.diff ? 'עמוד אי־זוגי' : st.first ? 'שאר העמודים' : 'כל העמודים'
  }
  const reopen = next => {
    box.close()
    headersDialog(undefined, undefined, { scope: next })
  }
  const edge = (k, label) => {
    const input = num(st[k], v => (st[k] = Math.max(0, v ?? edges[k])), 0.5, 0, 80)
    return el('label', { class: 'hfz-edge' }, label + ' ', input, ' מ״מ')
  }
  const body = el(
    'div',
    { class: 'hfz-dlg' },
    scopes.length > 1
      ? el(
          'label',
          { class: 'hfz-scope' },
          'הכותרות של: ',
          sel(scopes, scope, v => reopen(v)),
          el('span', { class: 'hint' }, scope === 'section' ? 'וגם של המקטעים שאחריו, עד מקטע שיש לו כותרות משלו' : '')
        )
      : null,
    el('div', { class: 'hfz-tools' }, fieldSel, hint),
    tools.el,
    blocks.first,
    blocks.odd,
    blocks.even,
    authorRow,
    el(
      'div',
      { class: 'hfz-font', style: ux ? { flexWrap: 'wrap' } : null },
      el('span', {}, ux ? 'גופן הכותרות ומספר העמוד' : 'גופן:'),
      sel('font-opt', st.font, v => {
        st.font = v
        paint()
      }),
      el('span', {}, 'גודל:'),
      num(
        st.size,
        v => {
          st.size = v
          if (ux) paint()
        },
        0.5,
        6,
        30
      ),
      el('span', { class: 'hint' }, ux ? 'נקודות (ברירת מחדל 10)' : 'נקודות; ריק – 10')
    ),
    el(
      'div',
      { class: 'hfz-opts' },
      chk(
        st.diff,
        v => {
          st.diff = v
          showBlocks()
        },
        'שונה בעמודים זוגיים ואי־זוגיים'
      ),
      chk(
        st.first,
        v => {
          st.first = v
          showBlocks()
        },
        'עמוד ראשון שונה, בתחילת החיבור ובתחילת כל מקטע. ריק – בלי כותרות'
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
    live ? el('div', { class: 'hfz-edges' }, 'מרחק מקצה הדף: ', edge('head', 'מלמעלה'), edge('foot', 'מלמטה')) : null,
    prev,
    el(
      'div',
      { class: 'hint' },
      ux
        ? 'לכותרת רצה בחרו אזור ואז ״הוספת שדה״ ← ״הכותרת הנוכחית״. ב־Word הכותרת ומספר העמוד נשמרים כשדות.'
        : 'בקובץ Word: כותרות עליונות ותחתונות עם טאב במרכז ובקצה, ומספר העמוד והכותרת הנוכחית כשדות.'
    )
  )
  if (ux) {
    body.querySelector('.hfz-font select').setAttribute('aria-label', 'גופן הכותרות ומספר העמוד')
    body.querySelector('.hfz-font input').setAttribute('aria-label', 'גודל בנקודות')
  }
  tools.show()
  showBlocks()
  if (!ux) paint()
  // הגדרות שהן של החיבור גם כשעורכים מקטע
  function writeShared() {
    if (st.font) P.hfFont = st.font
    else delete P.hfFont
    if (st.size > 0) P.hfSize = st.size
    else delete P.hfSize
    if (!live) return
    if (st.head !== edges.head || st.foot !== edges.foot)
      Object.assign(P, { headerEdge: st.head, footerEdge: st.foot, edgesOwn: true })
    if (st.author.trim() !== authorOf(meta)) setProps(meta, { ...propsOf(meta), author: st.author })
  }
  const variants = () => ({ hdrDiffOddEven: st.diff, hdrFirst: st.first, headerRule: st.rule })
  function apply() {
    writeShared()
    if (scope === 'section') {
      const hf = { hfZones: Z, ...variants() }
      setZones(P, P.hfZones || editableZones(P), [hf])
      return applyScoped('section', { hf }, () => {})
    }
    Object.assign(P, variants())
    setZones(P, Z)
    if (scopes.length > 1) applyScoped('doc', { hf: null }, () => {})
    else changed()
  }
  const box = dialog({
    title: scope === 'section' ? 'כותרות המקטע' : 'כותרת עליונה ותחתונה',
    size: 'mid',
    body,
    focus: () => {
      const { part = 'top', kind = 'odd', i = 1 } = open.focus || {}
      return inputOf([part, blocks[kind]?.hidden ? 'odd' : kind, i])
    },
    buttons: [
      { label: 'החלה', cls: 'pri', click: () => void apply() },
      scope === 'section'
        ? { label: 'קישור למקטע הקודם', click: () => void applyScoped('section', { hf: null }, () => {}) }
        : {
            label: 'חזרה לכותרת הרגילה',
            click: () => {
              clearZones(P)
              for (const k of ['hdrOdd', 'hdrEven', 'hdrDiffOddEven', 'hdrFirst']) delete P[k]
              changed()
            }
          },
      { label: 'ביטול' }
    ]
  })
}
