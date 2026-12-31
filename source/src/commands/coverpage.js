// @ts-check
// דף השער, כמו ב־Word: תמיד בראש החיבור, ואחד בלבד. דפי הקדשה, שער פנימי ועמוד ריק נוספים במקום הסמן (titlepage.js).
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { schema } from '../doc/schema.js'
import { icon } from '../ui/svgicon.js'
import { newId } from '../util.js'
import { closeNote } from '../editor/notes.js'
import { def } from './registry.js'
import { canWrite, commit } from './transaction.js'

const COVERS = new Set(['plain', 'full', 'frame', 'gate'])
/** @param {string} look */
export const isCover = look => COVERS.has(look)

/** @typedef {{ node: import('prosemirror-model').Node, pos: number }} Page */
/** הדף שהמקום בתוכו: שער, הקדשה או עמוד ריק @param {import('prosemirror-model').ResolvedPos} at @returns {Page | null} */
export function pageAround(at) {
  for (let d = at.depth; d > 0; d--)
    if (at.node(d).type === schema.nodes.title_page) return { node: at.node(d), pos: at.before(d) }
  return null
}

/** השער של החיבור, או null. בחיבור ישן עם כמה שערים – זה שהמקום בתוכו. דף הקדשה או עמוד ריק אינם שער
 * @param {import('prosemirror-model').Node} doc @param {import('prosemirror-model').ResolvedPos} at @returns {Page | null} */
export function findCover(doc, at) {
  const around = pageAround(at)
  if (around && isCover(around.node.attrs.look)) return around
  /** @type {Page | null} */
  let found = null
  doc.forEach((node, pos) => {
    if (!found && node.type === schema.nodes.title_page && isCover(node.attrs.look)) found = { node, pos }
  })
  return found
}

function removeCover() {
  const view = docState.view
  if (!canWrite(view)) return false
  if (docState.activeInner) closeNote(docState.activeInner)
  const { state } = view,
    cover = findCover(state.doc, state.selection.$from)
  if (!cover) {
    services.toast('אין בחיבור דף שער')
    return false
  }
  const { tr } = state,
    end = cover.pos + cover.node.nodeSize
  // חיבור שיש בו רק שער נשאר עם פסקה ריקה
  if (state.doc.childCount === 1) tr.replaceWith(cover.pos, end, schema.nodes.paragraph.create({ id: newId() }))
  else tr.delete(cover.pos, end)
  return commit(view, tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(cover.pos, tr.doc.content.size)))))
}

def('cover_remove', 'הסרת דף השער', 'הוספה', removeCover, {
  icon: icon('<rect x="4.5" y="2.5" width="15" height="19" rx="1"/><path d="M9 9l6 6M15 9l-6 6"/>'),
  desc: 'מוחק את דף השער שבראש החיבור, או את השער שהסמן בתוכו'
})
