// @ts-check
// רשימות ממוספרות ותבליטים במסמך Word – כמו ב־Word:
// רשימה חדשה (או המשך הרשימה שלפניה באותה צורה), Tab / Shift+Tab לרמות, התחלה מחדש / המשך, Enter בפריט ריק מסיים את הרשימה.
// הכול נשמר כמספור Word אמיתי (numPr בפסקה, abstractNum/num חדשים ב־numbering.xml).
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { X } from '../io/export/xmlesc.js' // עותק אחד שמסנן גם תווי בקרה
import { abstractXml } from '../io/export/docxnumbering.js'
import { LEVELS, STEP, bulletLevel, firstRef, kindLevel, toWord } from '../doc/listformat.js'
import { numLevels } from './wordnumbers.js'
import { MetadataStep } from '../editor/metastep.js'

const cycle = (level, ...kinds) => toWord(kindLevel(kinds[level % kinds.length], level))
/** @type {Record<string, (level: number) => import('../doc/listformat.js').ListLevel>} */
const KINDS = {
  alpha: l => cycle(l, 'alpha'),
  'heb-paren': l => cycle(l, 'heb-paren'),
  bullet: l => bulletLevel(l, 3),
  decimal: l => cycle(l, 'decimal', 'heb', 'roman'),
  heb: l => cycle(l, 'heb', 'decimal'),
  hebg: l => cycle(l, 'heb-g', 'decimal-paren')
}
const kindOf = lvl0 =>
  !lvl0
    ? null
    : lvl0.fmt === 'lowerLetter'
      ? 'alpha'
      : lvl0.fmt === 'bullet'
        ? 'bullet'
        : lvl0.fmt === 'hebrew1' || lvl0.fmt === 'hebrew2'
          ? /׳|'/.test(lvl0.text)
            ? 'hebg'
            : /\)/.test(lvl0.text)
              ? 'heb-paren'
              : 'heb'
          : 'decimal'

function wn() {
  const m = docState.meta
  if (!m.wnum) m.wnum = { abs: {}, nums: {}, styleNum: {} }
  m.wnum.added = m.wnum.added || { abs: [], nums: [] }
  return m.wnum
}
const nextId = obj => String(Math.max(0, ...Object.keys(obj).map(Number).filter(Number.isFinite)) + 1)

export function effNum(node, meta = docState.meta) {
  const w = meta.wnum
  if (!w) return null
  const e = node.attrs.wnum || w.styleNum?.[node.attrs.style || meta.settings.defaultStyle] || null
  if (!e || e === '0') return null
  const [numId, l] = e.split(':')
  const num = w.nums[numId],
    lv = numLevels(w, numId)
  return lv ? { numId, ilvl: +l || 0, num, lv } : null
}

/** תבנית חדשה ומופע שלה. ערכים שלא נקבעו מקבלים את ברירת המחדל
 * @param {(level: number) => any} make התבנית של כל רמה @param {Record<string, number>} [starts] */
export function newList(make, starts = {}) {
  const w = wn()
  const absId = String(Math.max(999, ...Object.keys(w.abs).map(Number).filter(Number.isFinite)) + 1)
  const lv = {}
  for (let l = 0; l < LEVELS; l++) {
    const f = make(l)
    lv[l] = {
      start: 1,
      suff: 'tab',
      restart: null,
      bold: null,
      font: '',
      size: null,
      legal: false,
      ...f,
      ind: { start: STEP * (l + 1), first: 0, hang: STEP, ...f.ind }
    }
  }
  w.abs[absId] = lv
  w.added.abs.push(absId)
  return newNum(absId, starts)
}
/** מופע נוסף של אותה תבנית. starts – רמה → המספר שממנו היא מתחילה @param {string} abs @param {Record<string, number>} starts */
export function newNum(abs, starts) {
  const w = wn(),
    numId = nextId(w.nums)
  w.nums[numId] = { abs, starts }
  w.added.nums.push(numId)
  return numId
}

/** מופע שמתחיל מחדש. מופע שמגדיר רמות בעצמו נשאר איתן @param {any} e effNum @param {Record<string, number>} starts */
export const restartedNum = (e, starts) => (e.num.own ? newList(l => e.lv[l], starts) : newNum(e.num.abs, starts))

/** @returns {[any, number][]} */
export function selectedBlocks(state) {
  const out = /** @type {[any, number][]} */ ([]),
    { from, to } = state.selection
  state.doc.nodesBetween(from, to, (n, pos) => {
    if (n.isTextblock) {
      out.push([n, pos])
      return false
    }
    return true
  })
  return out
}

// tr0 – טרנזקציה שכבר התחילה (מספור אוטומטי: מחיקת "1." וההמרה לרשימה הן צעד ביטול אחד, כמו בחיבור רגיל)
export function wordToggleList(kind, tr0 = null) {
  const v = docState.view,
    state = tr0 ? { doc: tr0.doc, selection: tr0.selection } : v.state,
    blocks = selectedBlocks(state)
  if (!blocks.length) return false
  const all = blocks.every(([n]) => {
    const e = effNum(n)
    return e && kindOf(e.lv[0]) === kind
  })
  const tr = tr0 || v.state.tr
  if (all) {
    for (const [n, pos] of blocks) tr.setNodeMarkup(pos, null, withoutNumber(n))
  } else {
    // המשך הרשימה שלפני הבחירה אם היא באותה צורה (כמו Word), אחרת רשימה חדשה
    let numId = null
    const first = blocks[0][1]
    let prev = /** @type {any} */ (null)
    state.doc.nodesBetween(0, first, (n, pos) => {
      if (n.isTextblock && pos < first) {
        prev = n
        return false
      }
      return true
    })
    const pe = prev && effNum(prev)
    if (pe && kindOf(pe.lv[0]) === kind) numId = pe.numId
    if (!numId) numId = newList(KINDS[kind])
    for (const [n, pos] of blocks) {
      const e = effNum(n)
      tr.setNodeMarkup(pos, null, {
        ...n.attrs,
        wnum: numId + ':' + (e ? e.ilvl : pe && pe.numId === numId ? pe.ilvl : 0)
      })
    }
  }
  return commitNumbering(tr)
}
/** שינוי הגדרות המספור נכנס לאותה טרנזקציה (צעד ביטול אחד), ולא כטרנזקציה נפרדת לפניה */
export function commitNumbering(tr) {
  const v = docState.view,
    next = JSON.stringify(docState.meta),
    old = docState.tab.metaSnapshot || next
  if (old !== next) tr.step(new MetadataStep(old, next))
  v.dispatch(tr.setMeta('metaChanged', true).scrollIntoView())
  v.focus()
  return true
}
/** פסקה שיוצאת מהמספור: גם אם המספור בא מהסגנון שלה */
export function withoutNumber(node) {
  const byStyle = docState.meta.wnum?.styleNum?.[node.attrs.style || docState.meta.settings.defaultStyle]
  return { ...node.attrs, wnum: byStyle ? '0' : null }
}

// Tab / Shift+Tab: רמה בתוך הרשימה
export function wordLevel(delta, state = docState.view.state, dispatch = docState.view.dispatch) {
  const blocks = selectedBlocks(state).filter(([n]) => effNum(n))
  if (!blocks.length) return false
  const tr = state.tr
  for (const [n, pos] of blocks) {
    const e = effNum(n)
    const l = Math.max(0, Math.min(8, e.ilvl + delta))
    if (l === e.ilvl) continue
    tr.setNodeMarkup(pos, null, { ...n.attrs, wnum: e.numId + ':' + l })
  }
  if (dispatch) dispatch(tr.setMeta('metaChanged', true))
  return true
}

// התחלת המספור מחדש מהפסקה הנוכחית / המשך הרשימה הקודמת
export function wordRestart() {
  const v = docState.view,
    { state } = v,
    blocks = selectedBlocks(state)
  const e = blocks.length && effNum(blocks[0][0])
  if (!e) {
    services.toast('הסמן אינו בפסקה ממוספרת')
    return false
  }
  const w = wn(),
    from = blocks[0][1]
  // פריטים מכאן ואילך עם אותו numId עוברים למופע חדש של אותה רשימה
  const restarted = Object.keys(w.nums[e.numId].starts || {}).length && w.added.nums.includes(e.numId)
  let target
  if (restarted) {
    // המשך: חזרה ל־numId של הפריט הקודם באותה רשימה מופשטת
    let prev = /** @type {any} */ (null)
    state.doc.nodesBetween(0, from, (n, pos) => {
      if (n.isTextblock && pos < from) {
        const pe = effNum(n)
        if (pe && pe.num.abs === e.num.abs && pe.numId !== e.numId) prev = pe
        return false
      }
      return true
    })
    if (!prev) {
      services.toast('אין רשימה קודמת להמשיך')
      return false
    }
    target = prev.numId
  } else {
    target = restartedNum(e, { [e.ilvl]: e.lv[e.ilvl]?.start ?? 1 })
  }
  const tr = state.tr
  state.doc.nodesBetween(from, state.doc.content.size, (n, pos) => {
    if (!n.isTextblock) return true
    const pe = effNum(n)
    if (pe && pe.numId === e.numId) tr.setNodeMarkup(pos, null, { ...n.attrs, wnum: target + ':' + pe.ilvl })
    return false
  })
  editorHooks.metaChanged()
  v.dispatch(tr.setMeta('metaChanged', true))
  services.toast(restarted ? 'הרשימה ממשיכה את המספור הקודם' : 'המספור מתחיל מחדש מכאן')
  return true
}

// Enter בפריט ריק / Backspace בתחילת פריט: יציאה מהרשימה (כמו Word)
export function wordListKey(key, state, dispatch) {
  if (!docState.meta?.word) return false
  const sel = state.selection
  if (!sel.empty) return false
  const $f = sel.$from,
    n = $f.parent
  if (!n.isTextblock || $f.parentOffset !== 0) return false
  const e = effNum(n)
  if (!e) return false
  if (key === 'Enter' && n.content.size > 0) return false
  if (e.ilvl > 0 && key === 'Enter') return wordLevel(-1, state, dispatch)
  if (dispatch) dispatch(state.tr.setNodeMarkup($f.before(), null, withoutNumber(n)).setMeta('metaChanged', true))
  return true
}

// ---------- שמירה: abstractNum / num חדשים ל־numbering.xml ----------
export function numberingAdditions(meta) {
  const w = meta.wnum
  if (!w?.added || (!w.added.abs.length && !w.added.nums.length)) return null
  const abs = w.added.abs
    .filter(id => w.abs[id])
    .map(id => {
      const levels = /** @type {any[]} */ (Object.values(w.abs[id]))
      return abstractXml(
        id,
        levels,
        false,
        levels.some((spec, l) => firstRef(spec, l) < l)
      )
    })
    .join('')
  const nums = w.added.nums
    .filter(id => w.nums[id])
    .map(id => {
      const n = w.nums[id]
      const ov = Object.entries(n.starts || {})
        .map(([l, s]) => `<w:lvlOverride w:ilvl="${l}"><w:startOverride w:val="${s}"/></w:lvlOverride>`)
        .join('')
      return `<w:num w:numId="${X(id)}"><w:abstractNumId w:val="${X(n.abs)}"/>${ov}</w:num>`
    })
    .join('')
  return { abs, nums }
}
export function patchNumbering(xml, add) {
  if (!add) return xml
  if (!xml)
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${add.abs}${add.nums}</w:numbering>`
  // abstractNum חייבים לבוא לפני num
  const firstNum = xml.search(/<w:num\b/)
  let out =
    firstNum >= 0
      ? xml.slice(0, firstNum) + add.abs + xml.slice(firstNum)
      : xml.replace('</w:numbering>', add.abs + '</w:numbering>')
  out = out.replace('</w:numbering>', add.nums + '</w:numbering>')
  return out
}
