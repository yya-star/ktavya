// @ts-check
// "עדכון הסגנון לפי הבחירה" ו"סגנון חדש": העיצוב הישיר של פסקה ושל הטקסט שבה עובר לסגנון, ומוסר מהפסקה.
// בסגנון של מסמך Word הגבולות וההצללה נשמרים בצורה של קורא ה־Word (word/wordimport.js)
import { cssStyle, edgesOf, formatEdges } from './paraborders.js'
import { lineToStyle } from './spacing.js'

const SHARED = ['align', 'indent', 'indentEnd', 'spaceBefore', 'spaceAfter', 'wordSpace', 'font', 'size', 'tabs']
const PARA_ONLY = ['lastCenter', 'indent2', 'lead', 'leadEnd', 'firstIndent', 'ctxSpace']
const FRAME = ['border', 'borderColor', 'edges', 'shade']
const LINE = ['lineHeight', 'lineExact', 'lineMin']
/** המאפיינים שעוברים לסגנון @param {boolean} heading */
export const takenAttrs = heading => [
  ...SHARED,
  ...FRAME,
  ...(heading ? ['deco', 'lineHeight', 'lineExact'] : [...PARA_ONLY, ...LINE])
]

/** סימון על הטקסט → השדה שלו בסגנון */
const MARKS = /** @type {Record<string, (attrs: any) => Record<string, any>>} */ ({
  font: a => ({ font: a.family }),
  size: a => ({ size: a.pt }),
  color: a => ({ color: a.color }),
  bold: () => ({ bold: true }),
  italic: () => ({ italic: true }),
  underline: () => ({ underline: true })
})
export const TAKEN_MARKS = Object.keys(MARKS)

/** הסימונים שעל כל הטקסט בלי יוצא מן הכלל
 * @param {import('prosemirror-model').Node} doc @param {ReadonlyArray<readonly [number, number]>} spans */
export function commonMarks(doc, spans) {
  /** @type {import('prosemirror-model').Mark[] | null} */
  let common = null
  for (const [from, to] of spans)
    doc.nodesBetween(from, to, node => {
      if (node.type.name === 'note') return false
      if (node.isText && node.text?.trim())
        common = (common || [...node.marks]).filter(m => TAKEN_MARKS.includes(m.type.name) && m.isInSet(node.marks))
    })
  return common || []
}

/** מעביר את העיצוב הישיר לסגנון. מאפיין שהפסקה לא קובעת נשאר כמו שהיה בסגנון
 * @param {any} st @param {any} attrs @param {readonly any[]} marks @param {any} meta @param {boolean} heading */
export function takeLook(st, attrs, marks, meta, heading) {
  const keys = heading ? [...SHARED, 'deco'] : [...SHARED, ...PARA_ONLY]
  for (const k of keys) if (attrs[k] != null) st[k] = attrs[k]
  if (attrs.lead != null && !attrs.leadEnd) delete st.leadEnd
  takeFrame(st, attrs)
  for (const m of marks) Object.assign(st, MARKS[m.type.name](m.attrs))
  lineToStyle(st, attrs, meta) // אחרי הגודל: ריווח בנקודות הופך למכפיל שלו
  if (st.word) st.wordDirty = true
}

function takeFrame(st, attrs) {
  if (attrs.border || attrs.edges) {
    delete st.edges
    delete st.border
    delete st.borderColor
    if (st.word) st.border = wordSides(edgesOf(attrs))
    else if (!attrs.edges)
      Object.assign(st, { border: attrs.border, ...(attrs.borderColor ? { borderColor: attrs.borderColor } : {}) })
    else if (attrs.edges !== 'none') st.edges = attrs.edges
  }
  if (attrs.shade) st[st.word ? 'bg' : 'shade'] = attrs.shade
  // מה שנקבע ברושם, ולכן ייכתב מחדש לקובץ (word/wordmode/styles.js)
  if (st.word && (attrs.border || attrs.edges || attrs.shade))
    st.wordFrame = {
      border: !!(st.wordFrame?.border || attrs.border || attrs.edges),
      shade: !!(st.wordFrame?.shade || attrs.shade)
    }
}

/** גבולות לפי צד, כמו שקורא ה־Word שומר אותם בסגנון @param {import('./paraborders.js').Edges} edges */
const wordSides = edges =>
  Object.fromEntries(
    Object.entries(edges)
      .filter(([side]) => side !== 'between')
      .map(([side, { style, width, color, space }]) => {
        const css = cssStyle(style)
        return [
          side,
          { w: width, style: css === 'wave' ? 'solid' : css, color: color === 'auto' ? '#000' : color, space }
        ]
      })
  )

/** סגנון של מסמך Word בשדות של רושם, כדי להעתיק אותו לחיבור רושם @param {any} st */
export function fromWordStyle(st) {
  const { word, wordNew, wordDirty, wordFrame, basedOn, border, bg, runBox, caps, outline, ctx, lineExact, ...own } = st
  const edges = edgesOf({}, st)
  if (Object.keys(edges).length) own.edges = formatEdges(edges)
  if (bg) own.shade = bg
  if (ctx) own.ctxSpace = true
  if (lineExact && own.size) own.lh = Math.round((lineExact / own.size) * 1000) / 1000
  return own
}
/** סגנון חדש למסמך Word @param {any} st סגנון של רושם, או של מסמך Word @param {string} id המזהה שלו בקובץ */
export function toWordStyle(st, id) {
  const { edges, border, borderColor, shade, ctxSpace, num, numReset, numBefore, numForm, numAfter, key, ...own } = st
  const sides = border && typeof border === 'object' ? border : wordSides(edgesOf({ edges, border, borderColor }))
  if (Object.keys(sides).length) own.border = sides
  if (shade) own.bg = shade
  if (ctxSpace) own.ctx = true
  return { ...own, word: id, wordNew: true, wordFrame: { border: !!own.border, shade: !!own.bg } }
}
