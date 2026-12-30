// @ts-check
// "בחירת טקסט בעיצוב דומה" כמו ב־Word: כל הטקסט בחיבור שנראה כמו הטקסט שבסמן – אותו גופן, גודל, צבע והדגשות
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { textLook } from '../doc/textlook.js'
import { selectSpans } from '../editor/styleselect.js'
import { def } from './registry.js'

/** הקטעים שנראים כמו הטקסט שבסמן, בגוף החיבור בלי ההערות @param {import('prosemirror-state').EditorState} state @param {any} meta */
export function similarSpans(state, meta) {
  const { $from, empty } = state.selection
  if (!$from.parent.isTextblock) return []
  const same = (marks, block) => JSON.stringify(textLook(marks, block, meta))
  const marks = empty ? state.storedMarks || $from.marks() : $from.nodeAfter?.marks || $from.marks(),
    wanted = same(marks, $from.parent)
  /** @type {number[][]} */
  const spans = []
  state.doc.descendants((node, pos, parent) => {
    if (node.type.name === 'note') return false
    if (!node.isText || !parent || same(node.marks, parent) !== wanted) return true
    const last = spans.at(-1)
    if (last?.[1] === pos) last[1] = pos + node.nodeSize
    else spans.push([pos, pos + node.nodeSize])
    return true
  })
  return spans
}

def(
  'select_similar',
  'בחירת טקסט בעיצוב דומה',
  'עריכה',
  () => {
    const view = docState.view
    if (docState.activeInner || docState.meta.leaflet) {
      services.toast('בחירה לפי עיצוב פועלת בגוף החיבור. הציבו שם את הסמן.')
      return false
    }
    const spans = similarSpans(view.state, docState.meta)
    if (!spans.length) {
      services.toast('יש להציב את הסמן בטקסט שהעיצוב שלו מחפשים')
      return false
    }
    selectSpans(view, spans, 'similar')
    services.toast(
      `נבחרו ${spans.length} קטעים באותו עיצוב. עיצוב שתבחרו יחול על כולם. הקלדה או לחיצה מבטלות את הבחירה.`
    )
    return true
  },
  {
    short: 'טקסט בעיצוב דומה',
    icon: '<svg class="ki" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 5h-9M20 12h-5M20 19H8"/><rect x="3" y="3" width="6" height="4" rx="1"/><rect x="3" y="10" width="10" height="4" rx="1"/></svg>',
    desc: 'כל הטקסט בחיבור באותו גופן, גודל, צבע והדגשות כמו במקום הסמן, גם אם נקבעו ישירות ולא בסגנון'
  }
)
