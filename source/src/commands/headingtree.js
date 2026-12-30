// @ts-check
// סידור החיבור לפי הכותרות, כמו חלונית הניווט ותצוגת החלוקה לרמות ב־Word: רמה, העברת פרק שלם, כותרת חדשה, בחירה ומחיקה
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { schema } from '../doc/schema.js'
import { MAX_LEVEL, headingAt, headingTree, stepTarget } from '../doc/headingtree.js'
import { newId } from '../util.js'
import { VIEW_ICONS } from '../ui/view/icons.js'
import { wordHeadingStyle } from '../ui/styles/stylelist.js'
import { def } from './registry.js'

/** @typedef {import('../doc/headingtree.js').Heading} Heading */

const tree = () => headingTree(docState.view.state.doc)
/** @param {string} id */
const find = id => tree().find(h => h.id === id)
const say = text => {
  services.toast(text)
  return false
}
/** @param {import('prosemirror-state').Transaction} tr @param {number} [caret] איפה הסמן אחרי הפעולה */
function send(tr, caret) {
  const { view } = docState
  if (caret != null) tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(caret, tr.doc.content.size)), 1))
  view.dispatch(tr.scrollIntoView())
  return true
}

/** המאפיינים של כותרת ברמה level: במסמך Word גם סגנון הכותרת של המסמך; פסקה עם רמת חלוקה נשארת פסקה */
function levelAttrs(node, level) {
  if (node.type !== schema.nodes.heading) return { ...node.attrs, outline: level }
  const style = docState.meta.word ? wordHeadingStyle(level) || node.attrs.style : node.attrs.style
  return { ...node.attrs, level, style }
}
/** @param {Heading[]} list @param {-1 | 1} by ‎-1 – רמה גבוהה יותר */
function shift(list, by) {
  const { tr } = docState.view.state
  for (const { node, pos, level } of list) {
    const next = Math.max(1, Math.min(MAX_LEVEL, level + by))
    if (next !== level) tr.setNodeMarkup(pos, null, levelAttrs(node, next))
  }
  return tr.docChanged && send(tr)
}

/** הכותרת והכותרות שמתחתיה, רמה אחת למעלה או למטה @param {string} id @param {-1 | 1} by */
export function shiftSection(id, by) {
  const h = find(id)
  if (!h) return false
  if (by < 0 ? h.level === 1 : h.level === MAX_LEVEL)
    return say(by < 0 ? 'הכותרת כבר ברמה הגבוהה ביותר' : 'הכותרת כבר ברמה הנמוכה ביותר')
  return shift(
    tree().filter(x => x.pos >= h.pos && x.pos < h.to),
    by
  )
}

/** מעביר את הכותרת עם כל התוכן שלה אל המיקום to @param {string} id @param {number} to */
export function moveSection(id, to) {
  const h = find(id),
    { state } = docState.view
  if (!h || (to >= h.pos && to <= h.to)) return false
  const { content } = state.doc.slice(h.pos, h.to),
    { tr } = state
  tr.delete(h.pos, h.to)
  const at = tr.mapping.map(to)
  tr.insert(at, content)
  // הביאורים עוברים עם הטקסט ולא נמחקים
  return send(tr.setMeta('explicitDelete', true), at + 1)
}
/** @param {string} id @param {-1 | 1} dir */
export function stepSection(id, dir) {
  const all = tree(),
    h = all.find(x => x.id === id),
    to = h && stepTarget(all, h, dir)
  if (to == null) return say(dir < 0 ? 'זה הפרק הראשון' : 'זה הפרק האחרון')
  return moveSection(id, to)
}

/** כותרת ריקה באותה רמה, לפני הכותרת או אחרי כל התוכן שלה @param {string} id @param {boolean} after */
export function addHeading(id, after) {
  const h = find(id)
  if (!h) return false
  const node = schema.nodes.heading.create({
      id: newId(),
      level: h.level,
      style: h.node.type === schema.nodes.heading ? h.node.attrs.style : null
    }),
    at = after ? h.to : h.pos
  send(docState.view.state.tr.insert(at, node), at + 1)
  docState.view.focus()
  return true
}

/** @param {string} id */
export function selectSection(id) {
  const h = find(id)
  if (!h) return false
  const { view } = docState,
    { doc, tr } = view.state
  view.dispatch(tr.setSelection(TextSelection.between(doc.resolve(h.pos + 1), doc.resolve(h.to), -1)).scrollIntoView())
  view.focus()
  return true
}

/** @param {string} id */
export function deleteSection(id) {
  const h = find(id),
    { state } = docState.view
  if (!h) return false
  const { tr } = state
  // החיבור לא נשאר בלי פסקה
  if (h.pos === 0 && h.to === state.doc.content.size)
    tr.replaceWith(h.pos, h.to, schema.nodes.paragraph.create({ id: newId() }))
  else tr.delete(h.pos, h.to)
  return send(tr, h.pos + 1)
}

// ---------- הפקודות: על הכותרות שבבחירה, ובלי בחירה – על הפרק שהסמן בו ----------
const picked = () => {
  const { from, to } = docState.view.state.selection
  return tree().filter(h => h.pos + h.node.nodeSize > from && h.pos < Math.max(to, from + 1))
}
const current = () => headingAt(tree(), docState.view.state.selection.from)
/** Alt+Shift+חץ על כותרת. false – הסמן לא בכותרת @param {-1 | 1} by */
export function shiftPicked(by) {
  if (docState.activeInner || !docState.meta || docState.meta.leaflet) return false
  const list = picked()
  if (!list.length) return false
  if (list.every(h => h.level === (by < 0 ? 1 : MAX_LEVEL)))
    say(by < 0 ? 'הכותרת כבר ברמה הגבוהה ביותר' : 'הכותרת כבר ברמה הנמוכה ביותר')
  else shift(list, by)
  return true
}
/** @param {(id: string) => boolean | void} action */
const onCurrent = action => () => {
  const h = !docState.meta?.leaflet && current()
  return h ? action(h.id) : say('אין כותרת לפני הסמן')
}
const NEED = 'העמידו את הסמן בכותרת'
def('heading_promote', 'כותרת: העלאה ברמה אחת', 'כותרות', () => shiftPicked(-1) || say(NEED), {
  icon: VIEW_ICONS.promote,
  short: 'העלאת רמה',
  desc: 'למשל מכותרת משנה לכותרת ראשית. בסמן שבכותרת: Alt+Shift+חץ ימינה'
})
def('heading_demote', 'כותרת: הורדה ברמה אחת', 'כותרות', () => shiftPicked(1) || say(NEED), {
  icon: VIEW_ICONS.demote,
  short: 'הורדת רמה',
  desc: 'למשל מכותרת ראשית לכותרת משנה. בסמן שבכותרת: Alt+Shift+חץ שמאלה'
})
for (const [id, name, dir] of /** @type {Array<[string, string, -1 | 1]>} */ ([
  ['section_up', 'העברת הפרק למעלה', -1],
  ['section_down', 'העברת הפרק למטה', 1]
]))
  def(
    id,
    name,
    'כותרות',
    onCurrent(h => stepSection(h, dir)),
    {
      icon: dir < 0 ? VIEW_ICONS.up : VIEW_ICONS.down,
      desc: 'הכותרת שהסמן בפרק שלה עוברת עם כל התוכן ועם הכותרות שמתחתיה'
    }
  )
def('section_select', 'בחירת הפרק', 'כותרות', onCurrent(selectSection), {
  icon: VIEW_ICONS.section,
  desc: 'הכותרת וכל התוכן שלה, עד הכותרת הבאה באותה רמה'
})
