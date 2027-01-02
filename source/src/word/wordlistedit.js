// @ts-check
// הגלריות וחלונות הרשימה במסמך Word: תבנית, רשימה מרובת רמות, ערך מספור והזחה. תבנית שבאה מהקובץ לא משתנה בו;
// לרשימה נוצרים abstractNum ו־num חדשים (wordlists.js), והפסקאות שלה עוברות אליהם. המקבילה ברושם – editor/listedit.js
import { docState } from '../ctx/doc.js'
import { bulletLevel, cleanLevels, labelText, sameFormat, shiftLevel, toWord } from '../doc/listformat.js'
import { computeLabels } from './wordnumbers.js'
import { commitNumbering, effNum, newList, restartedNum, selectedBlocks, withoutNumber } from './wordlists.js'

/** @typedef {import('../doc/listformat.js').ListLevel} ListLevel */
/** @typedef {import('../editor/listedit.js').ListFormat} ListFormat */

const NO_LIST = 'הסמן אינו בפסקה ממוספרת'
const view = () => docState.view
/** @param {ListLevel} spec @param {number} level */
const concrete = (spec, level) =>
  spec.fmt === 'bullet' && !spec.text ? { ...spec, ...bulletLevel(level, 3) } : toWord(shiftLevel(spec, level))

/** כל הפסקאות של מופע המספור, או רק אלה שבתוך chosen @param {string} numId @param {[any, number][] | null} [chosen] */
function members(numId, chosen) {
  if (chosen) return chosen.filter(([n]) => effNum(n)?.numId === numId)
  /** @type {[any, number][]} */
  const out = []
  view().state.doc.descendants((n, pos) => {
    if (n.isTextblock && effNum(n)?.numId === numId) out.push([n, pos])
    return !n.isTextblock
  })
  return out
}
/** @param {any} tr @param {[any, number][]} blocks @param {string} numId @param {number} [level] */
function assign(tr, blocks, numId, level) {
  for (const [n, pos] of blocks)
    tr.setNodeMarkup(pos, null, { ...n.attrs, wnum: numId + ':' + (effNum(n)?.ilvl ?? level ?? 0) })
  return tr
}
/** הרמות של רשימה קיימת, אחרי שינוי של אחת מהן @param {any} e @param {number} level @param {(spec: ListLevel) => ListLevel} change
 * @returns {(level: number) => ListLevel} */
const withLevel = (e, level, change) => l => {
  const old = e.lv[l] || concrete(bulletLevel(l), 0)
  if (l !== level) return old
  const { ind = old.ind, ...next } = change(old)
  return ind ? { ...next, ind } : next
}

/** הבחירה כבר בתבנית הזאת @param {any} e @param {ListFormat} format */
const already = (e, { spec, levels }) =>
  levels ? levels.every((s, l) => sameFormat(e.lv[l], toWord(s))) : sameFormat(e.lv[e.ilvl], concrete(spec, e.ilvl))

/** @param {ListFormat} format @param {{ toggle?: boolean }} [opts] */
export function wordApplyList({ spec, levels, start }, { toggle = true } = {}) {
  const { state } = view(),
    blocks = selectedBlocks(state),
    format = { spec: spec && cleanLevels([spec])?.[0], levels: cleanLevels(levels) || undefined }
  if (!blocks.length) return false
  const nums = blocks.map(([n]) => effNum(n))
  if (toggle && nums.every(e => e && already(e, format))) return wordUnlist()
  const { tr } = state,
    chosen = state.selection.empty ? null : blocks,
    all = l => ({
      ...toWord(format.levels[l]),
      ...(l || start == null ? {} : { start })
    })
  if (nums.every(Boolean)) {
    for (const numId of new Set(nums.map(e => e.numId))) {
      const e = nums.find(x => x?.numId === numId),
        kept = l => (l || start != null ? all(l) : { ...all(l), start: e.lv[0]?.start ?? 1 }),
        make = format.levels ? kept : withLevel(e, e.ilvl, () => concrete(format.spec, e.ilvl))
      assign(tr, members(numId, chosen), newList(make, start == null ? { ...e.num.starts } : {}))
    }
    return commitNumbering(tr)
  }
  // פסקה שאחרי רשימה באותה תבנית מצטרפת אליה, כמו ב־Word
  const before = state.doc.resolve(blocks[0][1]).nodeBefore,
    previous = before?.isTextblock ? effNum(before) : null,
    numId =
      previous && already({ ...previous, ilvl: format.levels ? 0 : previous.ilvl }, format)
        ? previous.numId
        : newList(l => (format.levels ? all(l) : l ? followUp(format.spec, l) : concrete(format.spec, 0)))
  return commitNumbering(assign(tr, blocks, numId, previous?.numId === numId ? previous.ilvl : 0))
}
/** הרמות שמתחת לתבנית שנבחרה @param {ListLevel} top @param {number} level @returns {ListLevel} */
const followUp = (top, level) =>
  top.fmt === 'bullet'
    ? bulletLevel(level, 3)
    : { fmt: ['decimal', 'hebrew1', 'lowerRoman'][level % 3], text: `%${level + 1}.` }

export function wordUnlist() {
  const { state } = view(),
    { tr } = state,
    blocks = selectedBlocks(state).filter(([n]) => effNum(n))
  if (!blocks.length) return false
  for (const [n, pos] of blocks) tr.setNodeMarkup(pos, null, withoutNumber(n))
  return commitNumbering(tr)
}

/** כותרת בלי המספר של הסגנון שלה, ולחיצה נוספת מחזירה אותו */
export function wordHeadNumber() {
  const { state } = view(),
    { tr } = state,
    heads = selectedBlocks(state).filter(([n]) => n.type.name === 'heading'),
    numbered = heads.filter(([n]) => effNum(n))
  for (const [n, pos] of numbered) tr.setNodeMarkup(pos, null, withoutNumber(n))
  if (!numbered.length)
    for (const [n, pos] of heads) if (n.attrs.wnum === '0') tr.setNodeAttribute(pos, 'wnum', null)
  return tr.docChanged && commitNumbering(tr)
}

/** הפסקה הממוספרת שהסמן בה: הרמה, התבנית והמספר @returns {any} */
export function wordCurrent() {
  const block = selectedBlocks(view().state)[0],
    e = block && effNum(block[0])
  if (!e) return null
  let counts = []
  computeLabels(view().state.doc, docState.meta, (pos, all) => {
    if (pos === block[1]) counts = all.slice(0, e.ilvl + 1)
  })
  const label = labelText(e.lv, e.ilvl, counts)
  return { ...e, pos: block[1], level: e.ilvl, spec: e.lv[e.ilvl], label, counts, value: counts[e.ilvl] }
}

/** @param {number} from @param {string} numId @param {string} target */
function moveFrom(from, numId, target) {
  const { state } = view(),
    { tr } = state
  state.doc.nodesBetween(from, state.doc.content.size, (n, pos) => {
    if (!n.isTextblock) return true
    const e = pos >= from && effNum(n)
    if (e && e.numId === numId) tr.setNodeMarkup(pos, null, { ...n.attrs, wnum: target + ':' + e.ilvl })
    return false
  })
  return commitNumbering(tr)
}
/** מספר חדש לפסקה, ומכאן הלאה המספור ממשיך ממנו @param {number} value @returns {boolean | string} */
export function wordSetValue(value) {
  const e = wordCurrent()
  if (!e || e.spec.fmt === 'bullet') return NO_LIST
  return moveFrom(e.pos, e.numId, restartedNum(e, { [e.ilvl]: value }))
}
/** המשך הרשימה הממוספרת הקודמת @returns {boolean | string} */
export function wordContinueList() {
  const e = wordCurrent()
  if (!e || e.spec.fmt === 'bullet') return NO_LIST
  /** @type {any} */
  let previous = null
  view().state.doc.nodesBetween(0, e.pos, (n, pos) => {
    if (!n.isTextblock) return true
    const other = pos < e.pos && effNum(n)
    if (other && other.numId !== e.numId && other.lv[other.ilvl]?.fmt !== 'bullet') previous = other
    return false
  })
  return previous ? moveFrom(e.pos, e.numId, previous.numId) : 'אין רשימה קודמת להמשיך'
}
/** שינוי של הרמה שהסמן בה, בכל הרשימה @param {Partial<ListLevel>} change @returns {boolean | string} */
export function wordSetIndent(change) {
  const e = wordCurrent()
  if (!e) return NO_LIST
  const make = withLevel(e, e.ilvl, old => ({ ...old, ...change }))
  return commitNumbering(assign(view().state.tr, members(e.numId), newList(make, { ...e.num.starts })))
}
