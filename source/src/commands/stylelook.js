// @ts-check
// העיצוב של הפסקה והטקסט שבבחירה כסגנון: עדכון של סגנון קיים, או בסיס לסגנון חדש (ui/styles/stylenew.js)
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { schema } from '../doc/schema.js'
import { isHeadingKey, styleAt } from '../doc/stylebook.js'
import { TAKEN_MARKS, commonMarks, takeLook, takenAttrs } from '../doc/styletake.js'
import { HEADING_LH } from '../doc/docstyles.js'
import { styleKeyOf } from '../editor/styleselect.js'
import { eachTextblock, spansOf, styleBlock } from './format.js'
import { editDocument } from './metaedit.js'

/** הפסקה הראשונה שבבחירה, הסגנון שלה, והסימונים שעל כל הטקסט המסומן (בלי בחירה – על כל הפסקה) */
export function selectionLook() {
  const { state } = docState.view
  /** @type {{ node: import('prosemirror-model').Node, pos: number } | null} */
  let first = null
  eachTextblock(state, (node, pos) => (first ||= { node, pos }))
  if (!first) return null
  const { node, pos } = first,
    /** @type {ReadonlyArray<readonly [number, number]>} */
    spans = state.selection.empty ? [[pos + 1, pos + 1 + node.content.size]] : spansOf(state.selection)
  return { node, spans, key: styleKeyOf(node), marks: commonMarks(state.doc, spans) }
}

// שדות שאינם מראה: שם, קשרים, ומה שמתנהג אחרת בכותרת
const NOT_LOOK = [
  'name',
  'next',
  'key',
  'word',
  'wordNew',
  'wordDirty',
  'wordFrame',
  'basedOn',
  'offGallery',
  'outline'
]
const HEADING_ONLY = ['num', 'numReset', 'numBefore', 'numForm', 'numAfter', 'deco', 'startOn', 'keepLines', 'dropTop']

/** המראה המלא של הבחירה: הסגנון שלה, ומעליו העיצוב הישיר. heading – האם היעד הוא כותרת
 * @param {NonNullable<ReturnType<typeof selectionLook>>} from @param {boolean} heading */
export function effectiveLook({ node, key, marks }, heading) {
  const { meta } = docState,
    source = structuredClone(styleAt(meta, key) || meta.styles.para.body),
    wasHeading = isHeadingKey(key)
  for (const k of [...NOT_LOOK, ...(heading === wasHeading ? [] : HEADING_ONLY)]) delete source[k]
  if (wasHeading !== heading) {
    source.bold = source.bold ?? wasHeading
    source.lh = source.lh || (wasHeading ? HEADING_LH : 1.4)
    source.align = source.align || (wasHeading ? 'center' : 'justify')
  }
  takeLook(source, node.attrs, marks, meta, heading)
  delete source.wordDirty
  return source
}

/** מחיל סגנון על הפסקאות שבבחירה, ומוריד מהן את העיצוב הישיר שעבר אליו
 * @param {import('prosemirror-state').Transaction} tr @param {NonNullable<ReturnType<typeof selectionLook>>} from @param {string} key */
export function settleStyle(tr, from, key) {
  const keys = takenAttrs(isHeadingKey(key))
  eachTextblock(docState.view.state, (node, pos) => {
    if (styleKeyOf(node) !== key) styleBlock(tr, node, pos, key)
    const now = tr.doc.nodeAt(pos)
    if (now && keys.some(k => now.attrs[k] != null))
      tr.setNodeMarkup(pos, null, { ...now.attrs, ...Object.fromEntries(keys.map(k => [k, null])) })
  })
  const taken = from.marks.map(m => m.type.name)
  for (const [a, b] of from.spans)
    for (const name of TAKEN_MARKS) if (taken.includes(name)) tr.removeMark(a, b, schema.marks[name])
}

/** "עדכון הסגנון לפי הבחירה". סגנון אחר מזה של הפסקה מקבל את כל המראה שלה, והיא עוברת אליו
 * @param {string} [key] */
export function updateStyle(key) {
  if (docState.activeInner) {
    services.toast('הסמן נמצא בתוך הערה. עדכון סגנון נעשה לפי פסקה בגוף החיבור.')
    return false
  }
  const from = selectionLook()
  if (!from || docState.meta.leaflet) {
    services.toast('יש להציב את הסמן בפסקה')
    return false
  }
  const target = key || from.key
  const done = editDocument((meta, tr) => {
    const st = styleAt(meta, target),
      heading = isHeadingKey(target)
    if (target === from.key) takeLook(st, from.node.attrs, from.marks, meta, heading)
    else {
      const kept = Object.fromEntries([...NOT_LOOK, ...HEADING_ONLY].filter(k => k in st).map(k => [k, st[k]])),
        look = effectiveLook(from, heading)
      for (const k of Object.keys(st)) delete st[k]
      Object.assign(st, look, kept)
      if (st.word) st.wordDirty = true
    }
    settleStyle(tr, from, target)
  })
  const name = styleTitle(target)
  services.toast(done ? `הסגנון "${name}" עודכן בכל החיבור (Ctrl+Z מבטל)` : `הבחירה כבר נראית כמו הסגנון "${name}"`)
  docState.view.focus()
  return true
}

/** @param {string} key */
export const styleTitle = key => (isHeadingKey(key) ? 'כותרת ' + key[1] : styleAt(docState.meta, key)?.name || key)
