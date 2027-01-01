// @ts-check
// "חשיפת עיצוב" בחלונית המאפיינים: מה בא מהסגנון ומה נקבע ישירות על הפסקה ועל הטקסט. לכל עיצוב ישיר כפתור שמסיר רק אותו
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { attrToLine } from '../../commands/format.js'
import { spansOf } from '../../commands/textrange.js'
import { baseStyle, directAttrs, lookMarks } from '../../doc/textlook.js'
import { hangName } from '../styles/styleparts.js'
import { describe, displayName } from '../styles/stylelist.js'
import { HEADING_DECOS } from '../../doc/model.js'
import { capLook } from '../../shared/ornaments/data/caps.js'

const ALIGN = { justify: 'לשני הצדדים', right: 'לימין', left: 'לשמאל', center: 'למרכז' }
const DIR = { rtl: 'מימין לשמאל', ltr: 'משמאל לימין', auto: 'לפי הטקסט' }
const points = v => v + ' נק׳',
  em = v => Math.round(v * 100) / 100 + ' em',
  onOff = v => (v ? 'כן' : 'לא')
/** שם המאפיין, ואיך מציגים את הערך שלו @type {Record<string, [string, (v: any) => string]>} */
const ATTRS = {
  align: ['יישור', v => ALIGN[v] || v],
  font: ['גופן', String],
  size: ['גודל', points],
  indent: ['כניסה', em],
  indentEnd: ['כניסה מהסוף', em],
  firstIndent: ['שורה ראשונה', em],
  indent2: ['הזחת שורה שנייה', v => hangName(v) || onOff(v)],
  lastCenter: ['שורה אחרונה במרכז', onOff],
  spaceBefore: ['רווח לפני', points],
  spaceAfter: ['רווח אחרי', points],
  lineHeight: ['ריווח שורות', v => String(attrToLine(v))],
  lineExact: ['ריווח שורות בדיוק', points],
  lineMin: ['ריווח שורות לפחות', points],
  wordSpace: ['רווח בין מילים', v => v + '%'],
  lead: ['מילים ראשונות מודגשות', String],
  leadEnd: ['הדגשה עד', String],
  dropcap: ['אות פתיחה', v => (v === true ? 'כן' : v + ' שורות')],
  capLook: ['מסגרת לאות', v => capLook(v)?.name || v],
  border: ['גבולות', () => ''],
  edges: ['גבולות', () => ''],
  borderColor: ['צבע הגבול', String],
  shade: ['הצללה', String],
  tabs: ['תחנות טאב', v => String(v.split(';').length)],
  dir: ['כיוון', v => DIR[v] || v],
  cols: ['טורים', String],
  keepNext: ['שמירה עם הפסקה הבאה', onOff],
  keepTogether: ['שורות הפסקה יחד', onOff],
  widow: ['לפחות 2 שורות בעמוד', onOff],
  ctxSpace: ['בלי רווח באותו סגנון', onOff],
  mirror: ['הזחות מראה', onOff],
  outline: ['רמת חלוקה', String],
  noLineNum: ['בלי מספרי שורות', onOff],
  ending: ['סיום בצורת כוס', () => ''],
  deco: ['צורת הכותרת', v => HEADING_DECOS[v] || v]
}
/** @type {Record<string, [string, (a: any) => string]>} */
const MARKS = {
  font: ['גופן', a => a.family],
  size: ['גודל', a => points(a.pt)],
  scale: ['גודל', a => a.pct + '%'],
  bold: ['מודגש', () => ''],
  italic: ['נטוי', () => ''],
  underline: ['קו תחתון', () => ''],
  strike: ['קו חוצה', () => ''],
  sup: ['כתב עילי', () => ''],
  sub: ['כתב תחתי', () => ''],
  color: ['צבע', a => a.color],
  highlight: ['סימון בצבע', a => a.color],
  hidden: ['טקסט מוסתר', () => ''],
  raise: ['הגבהה או הנמכה', a => points(a.pt)],
  letterspace: ['ריווח אותיות', a => points(a.pt)],
  caps: ['אותיות לועזיות', a => (a.kind === 'all' ? 'גדולות' : 'גדולות מוקטנות')],
  textborder: ['מסגרת לטקסט', () => ''],
  textshade: ['הצללת טקסט', a => a.color],
  textoutline: ['קו מתאר', () => ''],
  textshadow: ['צל', () => ''],
  dibur: ['דיבור המתחיל', () => ''],
  source: ['מקור', () => ''],
  quote: ['ציטוט', () => ''],
  spaced: ['הדגשה במרווח', () => ''],
  rashi: ['כתב רש״י', () => ''],
  inline_note: ['ביאור משולב', () => '']
}

/** הטווח שבו מסירים סימון: הבחירה, ובלי בחירה – כל הקטע הרצוף סביב הסמן שהסימון חל עליו */
function markRange(state, mark) {
  const { selection } = state
  if (!selection.empty) return spansOf(selection)
  const { $from } = selection,
    parent = $from.parent
  let run = null,
    found = null
  parent.forEach((child, offset) => {
    const from = $from.start() + offset,
      to = from + child.nodeSize
    if (!mark.isInSet(child.marks)) return (run = null)
    run = run ? [run[0], to] : [from, to]
    if (run[0] <= $from.pos && to >= $from.pos) found = run
  })
  return found ? [found] : []
}
function resetMark(view, mark) {
  const { state } = view,
    tr = state.tr
  for (const [from, to] of markRange(state, mark)) tr.removeMark(from, to, mark.type)
  view.dispatch(tr.removeStoredMark(mark.type))
  view.focus()
}
function resetAttr(view, key) {
  const { state } = view,
    tr = state.tr,
    keys = key === 'border' ? ['border', 'borderColor'] : [key]
  for (const [from, to] of spansOf(state.selection))
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isTextblock) return node.type.name !== 'note'
      if (keys.some(k => node.attrs[k] != null))
        tr.setNodeMarkup(pos, null, { ...node.attrs, ...Object.fromEntries(keys.map(k => [k, null])) })
      return false
    })
  view.dispatch(tr)
  view.focus()
}

/** @param {string} key @param {string} label @param {string} value @param {() => void} reset */
const item = (key, label, value, reset) =>
  el(
    'li',
    { 'data-origin': key },
    el('span', {}, label),
    /^#[0-9a-f]{6}$/i.test(value)
      ? el('i', { class: 'fo-color', title: value, style: { background: value } })
      : value
        ? el('b', { dir: 'auto' }, value)
        : null,
    el(
      'button',
      {
        type: 'button',
        title: 'הסרה: ' + label,
        'aria-label': 'הסרה: ' + label,
        onmousedown: e => e.preventDefault(),
        onclick: reset
      },
      '✕'
    )
  )
const part = (title, name, ...content) =>
  el('section', { class: 'fo-part', 'data-origin-part': name }, el('h4', {}, title), ...content)

/** @param {any} view העורך הפעיל: הגוף, או הערה פתוחה @returns {HTMLElement[]} */
export function formatOrigin(view) {
  const { state } = view,
    { meta } = docState,
    { $from, empty } = state.selection,
    // בעורך של הערה הצומת החיצוני הוא ההערה עצמה
    block = $from.parent.type.name === 'doc' ? null : $from.parent
  if (!block) return []
  const note = block.type.name === 'note',
    st = baseStyle(block, meta),
    marks = empty ? state.storedMarks || $from.marks() : $from.nodeAfter?.marks || $from.marks(),
    named = marks.find(m => m.type.name === 'wchar')
  const styleName = note
    ? 'גוף הביאורים'
    : block.type.name === 'heading'
      ? 'כותרת ' + block.attrs.level
      : displayName(st, block.attrs.style || meta.settings.defaultStyle)
  const direct = note
      ? []
      : directAttrs(block)
          .filter(k => ATTRS[k])
          .map(k => item(k, ATTRS[k][0], ATTRS[k][1](block.attrs[k]), () => resetAttr(view, k))),
    text = [
      ...(named
        ? [item('wchar', 'סגנון טקסט', meta.styles.wchars?.[named.attrs.id]?.name || '', () => resetMark(view, named))]
        : []),
      ...lookMarks(marks)
        .filter(m => MARKS[m.type.name])
        .map(m => item(m.type.name, MARKS[m.type.name][0], MARKS[m.type.name][1](m.attrs), () => resetMark(view, m)))
    ]
  const none = what => el('p', { class: 'hint' }, what)
  return [
    part('מהסגנון', 'style', el('p', {}, el('b', {}, styleName)), none(describe(st))),
    part(
      'עיצוב ישיר',
      'direct',
      ...(note
        ? []
        : [el('h5', {}, 'בפסקה'), direct.length ? el('ul', {}, ...direct) : none('אין. הפסקה נראית כמו הסגנון שלה.')]),
      el('h5', {}, 'בטקסט'),
      text.length ? el('ul', {}, ...text) : none('אין. הטקסט נראה כמו סגנון הפסקה.')
    )
  ]
}
