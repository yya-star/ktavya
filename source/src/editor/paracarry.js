// @ts-check
// כתיבה ברצף.
// 1. Enter בסוף פסקה ממשיך את עיצוב הפסקה (הזחת שורה שנייה, שורה אחרונה במרכז, יישור, הזחות, ריווח, גופן וכו'), כמו ב־Word.
//    ProseMirror (splitBlock) פותח בסוף פסקה פסקה חדשה בלי מאפיינים – ולכן העיצוב הישיר נעלם בכל פסקה.
//    לא עוברים: מה ששייך לפסקה אחת בלבד (אות פתיחה, סיום בצורת כוס, מעבר עמוד, ליטוש עמוד, רמת חלוקה, מספור של Word).
// 2. "שורה אחרונה במרכז" לא מזיזה את השורה בזמן ההקלדה: בפסקה שמקלידים בה השורה האחרונה נשארת במקומה,
//    וממורכזת כשהסמן יוצא מהפסקה (Enter, לחיצה במקום אחר) או כשמחילים את הפקודה. רק על המסך – לא משנה שבירת שורות ולא הדפסה.
import { Plugin, PluginKey, TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { ReplaceStep } from 'prosemirror-transform'
import { newId } from '../util.js'

const NOT_CARRIED = new Set([
  'id',
  'dropcap',
  'cap',
  'capLook',
  'ending',
  'numbered',
  'breakBefore',
  'keepTogether',
  'nudge',
  'keepNext',
  'outline',
  'wnum',
  'wl',
  'li',
  'sect'
])

/** @param {import('prosemirror-model').Node} par */
export function carriedAttrs(par) {
  const attrs = {}
  for (const [k, v] of Object.entries(par.attrs)) if (!NOT_CARRIED.has(k)) attrs[k] = v
  attrs.id = newId()
  return attrs
}

/** Enter בסוף פסקה: פסקה חדשה עם אותו עיצוב. @type {import('prosemirror-state').Command} */
export function carryEnter(state, dispatch) {
  const { $from, empty } = state.selection
  const par = $from.parent
  if (!empty || par.type.name !== 'paragraph' || $from.parentOffset < par.content.size) return false
  if (dispatch) dispatch(state.tr.split($from.pos, 1, [{ type: par.type, attrs: carriedAttrs(par) }]).scrollIntoView())
  return true
}

/** Enter על בחירה שאחרי מחיקתה לא נשארת פסקה לסמן (רשימה שלמה שאחריה תמונה או מפריד): פסקה ריקה באה במקומה.
 * @type {import('prosemirror-state').Command} */
export function enterOverBlocks(state, dispatch) {
  const { selection } = state
  if (selection.empty || !(selection instanceof TextSelection)) return false
  const tr = state.tr.deleteSelection(),
    at = tr.mapping.map(selection.from)
  if (tr.doc.resolve(at).parent.inlineContent) return false
  tr.replaceRangeWith(at, at, state.schema.nodes.paragraph.create({ id: newId() }))
  if (dispatch) dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(at))).scrollIntoView())
  return true
}

/**
 * פריט חדש ברשימה: splitListItem פותח את הפריט החדש בפסקה בלי מאפיינים, ולכן הסגנון חזר לברירת המחדל.
 * כאן הפסקה בפריט החדש מקבלת את העיצוב של הפסקה שבה היה הסמן.
 * @param {import('prosemirror-state').Command} split
 * @returns {import('prosemirror-state').Command}
 */
export function carryInList(split) {
  return (state, dispatch, view) => {
    const par = state.selection.$from.parent
    if (par.type.name !== 'paragraph' || !dispatch) return split(state, dispatch, view)
    return split(
      state,
      tr => {
        const $to = tr.selection.$from
        const now = $to.parent
        if (now !== par && now.type.name === 'paragraph' && now.content.size === 0)
          tr.setNodeMarkup($to.before(), null, { ...now.attrs, ...carriedAttrs(par) })
        dispatch(tr)
      },
      view
    )
  }
}

// הפסקה שמקלידים בה עכשיו (מיקום ההתחלה שלה), או null
const key = new PluginKey('typingAlign')
export const typingAlignPlugin = new Plugin({
  key,
  state: {
    init: () => null,
    apply(tr, prev, _old, state) {
      const { $from, empty } = state.selection
      if (!empty || $from.parent.type.name !== 'paragraph') return null
      const par = $from.before($from.depth)
      // עיצוב שהוחל (פקודה, חלון הפסקה) – רואים את התוצאה מיד. הקלדה, מחיקה ו־Enter הם ReplaceStep בלבד
      if (tr.steps.some(s => !(s instanceof ReplaceStep))) return null
      if (tr.docChanged) return par // הקלדה, מחיקה, Enter (הסמן בפסקה החדשה)
      return prev != null && tr.mapping.map(prev) === par ? par : null // תזוזת סמן: נשאר רק בתוך אותה פסקה
    }
  },
  props: {
    decorations(state) {
      const pos = key.getState(state)
      if (pos == null) return null
      const node = state.doc.nodeAt(pos)
      if (!node || node.type.name !== 'paragraph') return null
      return DecorationSet.create(state.doc, [Decoration.node(pos, pos + node.nodeSize, { class: 'ky-typing' })])
    }
  }
})
