// @ts-check
// קטעים מוכנים (AutoText ב־Word): קטע מעוצב שנשמר בשם ומוסיפים אותו בכל חיבור. נשמר במחשב, במפתח אחסון משלו.
// ביאורים שבקטע נכנסים עם מזהים חדשים, ומערכות וסגנונות טקסט מותאמים לחיבור שמוסיפים אליו, כמו בהדבקה מחיבור אחר.
// הקטעים הקבועים של "כלי כתיבה" (extensions/tools.js) מופיעים באותה רשימה כל עוד הם פעילים שם.
import { Fragment, Slice } from 'prosemirror-model'
import { TextSelection } from 'prosemirror-state'
import { schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { newId } from '../../util.js'
import { ls } from '../../io/disk.js'
import { slimJSON } from '../../doc/lateattrs.js'
import { textStyleOf } from '../../doc/textstyles.js'
import { PasteFilters } from '../paste.js'
import { insertSlice } from '../pastecells.js'

const KEY = 'ktav-studio-autotext'
export const LIMITS = { name: 60, one: 400000, all: 2000000 }

/** @typedef {{ id: string, name: string, slice: any, systems?: any[], wchars?: any, tool?: boolean }} Block */

const isBlock = (/** @type {any} */ b) =>
  !!b && typeof b.id === 'string' && typeof b.name === 'string' && !!b.name.trim() && Array.isArray(b.slice?.content)

/** @returns {Block[]} */
export function savedBlocks() {
  try {
    const list = JSON.parse(ls.getItem(KEY) || '[]')
    return Array.isArray(list) ? list.filter(isBlock) : []
  } catch {
    return []
  }
}

/** @returns {Block[]} */
const toolBlocks = () => {
  const { recipes = [], enabled = [] } = userPrefs.prefs.tools || {}
  return recipes
    .filter(r => r.action === 'insert' && r.text && enabled.includes(r.id))
    .map(r => ({ id: 'tool:' + r.id, name: r.name, tool: true, slice: { content: [{ type: 'text', text: r.text }] } }))
}

/** כל הקטעים לפי שם @returns {Block[]} */
export const allBlocks = () => [...savedBlocks(), ...toolBlocks()].sort((a, b) => a.name.localeCompare(b.name, 'he'))

/** @param {Block[]} list @returns {string} מה מנע את השמירה, או '' */
function write(list) {
  const json = JSON.stringify(list)
  if (json.length > LIMITS.all) return 'הקטעים המוכנים תופסים יותר מדי מקום. מחקו קטע ישן ונסו שוב.'
  try {
    ls.setItem(KEY, json)
    return ''
  } catch {
    return 'אין מקום לשמור את הקטע (האחסון מלא). מחקו קטע ישן ונסו שוב.'
  }
}

/** שומר את הבחירה; קטע קיים באותו שם מוחלף
 * @param {any} selection @param {string} name @returns {string} מה מנע את השמירה, או '' */
export function saveBlock(selection, name) {
  const slice = selection.content(),
    { meta } = docState
  const json = slimJSON(slice.content.toJSON())
  if (!json) return 'אין מה לשמור: הבחירה ריקה.'
  if (JSON.stringify(json).length > LIMITS.one) return 'הקטע גדול מדי. אפשר לשמור קטע קצר יותר, או תמונה קטנה יותר.'
  const used = { notes: new Set(), styles: new Set() }
  slice.content.descendants(node => {
    if (node.type.name === 'note') used.notes.add(node.attrs.sys)
    if (node.isText) used.styles.add(textStyleOf(node.marks))
  })
  const block = {
    id: newId('at'),
    name: name.trim().slice(0, LIMITS.name),
    slice: { content: json, openStart: slice.openStart, openEnd: slice.openEnd },
    systems: meta.systems.filter(s => used.notes.has(s.id)).map(({ id, name, role }) => ({ id, name, role })),
    wchars: Object.fromEntries(Object.entries(meta.styles.wchars || {}).filter(([id]) => used.styles.has(id)))
  }
  return write([...savedBlocks().filter(b => b.name !== block.name), block])
}

export const renameBlock = (id, name) =>
  write(savedBlocks().map(b => (b.id === id ? { ...b, name: name.trim().slice(0, LIMITS.name) } : b)))
export const deleteBlock = id => write(savedBlocks().filter(b => b.id !== id))

/** התוכן של קטע, או null כשהוא נשמר בגרסה שיש בה תוכן לא מוכר @param {Block} block @returns {Slice | null} */
export function sliceOf(block) {
  try {
    const { content, openStart = 0, openEnd = 0 } = block.slice
    const fragment = Fragment.fromJSON(schema, content)
    fragment.forEach(node => node.check())
    return new Slice(fragment, openStart, openEnd)
  } catch {
    return null
  }
}

// סגנון פסקה שאין בחיבור הזה – הפסקה מקבלת את הסגנון הרגיל
function knownStyles(slice, meta) {
  const fix = node => {
    if (node.isText) return node
    const { style } = node.attrs,
      attrs = style && node.isTextblock && !meta.styles.para[style] ? { ...node.attrs, style: null } : node.attrs
    return node.type.create(attrs, Fragment.from(node.children.map(fix)), node.marks)
  }
  return new Slice(Fragment.from(slice.content.content.map(fix)), slice.openStart, slice.openEnd)
}

/** מוסיף קטע במקום הבחירה @param {any} view @param {Block} block @param {{from: number, to: number}} [range] */
export function insertBlockText(view, block, range) {
  const { meta } = docState,
    found = sliceOf(block)
  if (!found) return false
  const styleIds = PasteFilters.textStyleMap(found, meta, block.wchars || {})
  const slice = PasteFilters.regenIds(knownStyles(found, meta), null, meta.systems, styleIds, block.systems || [])
  const tr = view.state.tr
  if (range) tr.setSelection(TextSelection.create(tr.doc, range.from, range.to))
  if (!replaceParagraph(tr, slice.content)) insertSlice(tr, slice)
  view.dispatch(tr.scrollIntoView())
  return true
}

// קטע של כמה פסקאות במקום פסקה ריקה (או שיש בה רק השם): הפסקאות נכנסות שלמות, עם היישור והסגנון של כל אחת
function replaceParagraph(tr, content) {
  const { $from, $to } = tr.selection
  if (content.childCount < 2 || $from.depth !== 1 || !$from.sameParent($to)) return false
  if ($from.parentOffset || $to.parentOffset < $to.parent.content.size) return false
  const at = $from.before()
  if (!tr.doc.canReplace($from.index(0), $from.index(0) + 1, content)) return false
  tr.replaceWith(at, $to.after(), content)
  tr.setSelection(TextSelection.near(tr.doc.resolve(at + content.size), -1))
  return true
}

const same = name => name.trim().toLocaleLowerCase('he')
/** השם שלפני הסמן (או המסומן) כשיש קטע בשם הזה: מה להוסיף ואיפה @param {any} state
 * @returns {{ block: Block, range: {from: number, to: number} } | null} */
export function blockAtCaret(state) {
  const { selection } = state
  if (!(selection instanceof TextSelection) || !selection.$from.sameParent(selection.$to)) return null
  const { $from, $to, from, to, empty } = selection,
    text = empty
      ? $from.parent.textBetween(
          Math.max(0, $from.parentOffset - LIMITS.name - 1),
          $from.parentOffset,
          '\ufffc',
          '\ufffc'
        )
      : $from.parent.textBetween($from.parentOffset, $to.parentOffset, '\ufffc', '\ufffc')
  const blocks = allBlocks().sort((a, b) => b.name.length - a.name.length)
  for (const block of blocks) {
    const { name } = block
    if (!empty) {
      if (same(text) === same(name)) return { block, range: { from, to } }
    } else if (same(text.slice(-name.length)) === same(name) && !/[\p{L}\p{N}]/u.test(text.at(-name.length - 1) || ''))
      return { block, range: { from: from - name.length, to: from } }
  }
  return null
}
