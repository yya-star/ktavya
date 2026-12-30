// @ts-check
// המספור והעריכה של פריטים בלי עטיפה (doc/flatlist.js), על רשימה של שורות: כל שורה היא פסקה בתא או שורה בביאור.
// הפעולות מקבלות שורות ומחזירות את הפריט החדש של כל אחת, או הודעה; הקריאה מהחיבור והכתיבה אליו – editor/flatedit.js
import { LEVELS, bulletLevel, cleanLevels, kindOf, labelText, sameFormat, shiftLevel } from './listformat.js'
import { BULLET, isBullet, placeOf, specAt } from './flatlist.js'

/** @typedef {import('./listformat.js').ListLevel} ListLevel */
/** @typedef {import('./flatlist.js').FlatItem} FlatItem */
/** @typedef {{ li: FlatItem | null, scope: any, table?: any, on?: boolean }} Row scope – התא או הביאור; on – השורה נבחרה */
/** @typedef {{ li: FlatItem, key: string, n: number, counts: (number | undefined)[], chain: number, label: string }} Resolved
 * counts – המספר בכל רמה; chain – השורה שפתחה את הרצף */
/** @typedef {(FlatItem | null)[]} Items */

export const NO_LIST = 'יש להציב את הסמן בתוך רשימה ממוספרת.'
export const NO_PREVIOUS = 'אין לפני הרשימה הזאת רשימה ממוספרת שאפשר להמשיך.'

/** @type {WeakMap<object, string>} */
const keys = new WeakMap()
/** מה שמבדיל בין רשימות: אותו מפתח – אותו רצף מספרים. הכניסות אינן חלק ממנו @param {FlatItem} li */
function keyOf({ kind, levels }) {
  if (!levels) return kind || ''
  let key = keys.get(levels)
  if (key == null) {
    key =
      (levels.length === 1 && kindOf(levels[0], 0)) ||
      JSON.stringify(levels, (name, v) => (name === 'ind' ? undefined : v))
    keys.set(levels, key)
  }
  return key
}

/** סופר פריטים לפי הסדר. פסקה רגילה וגבול של תא מפסיקים את הרצף (gap) */
export class FlatCounter {
  /** @type {Map<string, { counts: (number | undefined)[], chain: number }>} */
  runs = new Map() // הרצפים הפתוחים
  /** @type {Map<string, { counts: (number | undefined)[], chain: number }>} */
  before = new Map() // לאן הגיעה כל תבנית, לפריט שממשיך את הרשימה הקודמת

  /** @type {Map<string, { counts: (number | undefined)[], chain: number }>} */
  inTable = new Map() // כמו before, בטבלה הזאת בלבד

  gap() {
    this.runs.clear()
  }
  /** מתחילה טבלה חדשה */
  newTable() {
    this.gap()
    this.inTable.clear()
  }
  /** המספר שהפריט יקבל כאן, בלי לספור אותו @param {FlatItem} li */
  peek(li) {
    const key = keyOf(li),
      { level } = li,
      run =
        this.runs.get(key) ||
        (li.flow ? this.inTable.get(key) : undefined) ||
        (li.cont ? this.before.get(key) : undefined),
      /** @type {(number | undefined)[]} */
      counts = (run?.counts || []).map((n, l) => (l > level && specAt(li, l).restart !== '0' ? undefined : n)),
      n = li.start ?? (counts[level] ?? (specAt(li).start ?? 1) - 1) + 1
    counts[level] = n
    return { key, n, counts, chain: li.start == null ? run?.chain : undefined }
  }
  /** @param {FlatItem} li @param {number} index @returns {Resolved} */
  next(li, index) {
    const { key, n, counts, chain = index } = this.peek(li),
      /** @type {ListLevel[]} */
      levels = []
    for (let l = 0; l <= li.level; l++) levels[l] = specAt(li, l)
    // פריט ברמה גבוהה מתחיל מחדש את הרמות שמתחתיו, גם ברשימות אחרות
    for (const run of this.runs.values()) run.counts = run.counts.slice(0, li.level + 1)
    for (const place of [this.runs, this.inTable, this.before]) place.set(key, { counts, chain })
    return { li, key, n, counts, chain, label: labelText(levels, li.level, counts) }
  }
}
/** @param {Row[]} rows @returns {(Resolved | null)[]} */
export function resolveRows(rows) {
  const counter = new FlatCounter()
  return rows.map(({ li, scope, table }, i) => {
    if (i && rows[i - 1].table !== table) counter.newTable()
    if (!li || (i && rows[i - 1].scope !== scope)) counter.gap()
    return li && counter.next(li, i)
  })
}

/** @param {FlatItem} li @param {Partial<FlatItem>} change @returns {FlatItem} ערך undefined מוריד את השדה */
const alter = (li, change) =>
  /** @type {FlatItem} */ (
    Object.fromEntries(Object.entries({ ...li, ...change }).filter(([, v]) => v != null && v !== false))
  )
const RENUMBER = { start: undefined, cont: undefined, flow: undefined }
/** @param {FlatItem} li */
const ruled = li => (li.levels?.length || 0) > 1

// ---------- החלת תבנית ----------
/** התבנית, כתובה לרמה הראשונה, כפריט @param {ListLevel} spec @param {FlatItem | null} was */
function fromSpec(spec, was) {
  const ind = spec.ind || was?.levels?.[0].ind
  if (spec.fmt === 'bullet' && !ind && (!spec.text || sameFormat(spec, bulletLevel(was?.level || 0))))
    return { kind: BULLET, levels: undefined }
  const own = spec.text || spec.fmt !== 'bullet' ? spec : { ...spec, ...bulletLevel(0) },
    kind = ind || own.start != null ? null : kindOf(own, 0)
  return kind ? { kind, levels: undefined } : { kind: undefined, levels: cleanLevels([{ ...own, ind }]) || undefined }
}
/** @param {FlatItem} li @param {{ spec?: ListLevel, levels?: ListLevel[] }} format */
function already(li, { spec, levels }) {
  if (levels) return JSON.stringify(li.levels) === JSON.stringify(cleanLevels(levels))
  const wanted =
    spec && !spec.text && spec.fmt === 'bullet' ? bulletLevel(li.level) : shiftLevel(spec || bulletLevel(0), li.level)
  return sameFormat(specAt(li), wanted)
}

/** השורות שהשינוי חל עליהן: מה שנבחר, ובסמן בלי בחירה – כל הרצף @param {Row[]} rows @param {boolean} caret
 * @param {(li: FlatItem) => boolean} [fits] @returns {Set<number>} */
function targets(rows, caret, fits = () => true) {
  const on = rows.flatMap((r, i) => (r.on ? [i] : []))
  if (!caret || !rows[on[0]]?.li) return new Set(on)
  const all = resolveRows(rows),
    chain = all[on[0]]?.chain
  return new Set(all.flatMap((r, i) => (r && (i === on[0] || (r.chain === chain && fits(r.li))) ? [i] : [])))
}

/** @param {Row[]} rows @param {{ spec?: ListLevel, levels?: ListLevel[], start?: number }} format
 * @param {{ toggle?: boolean, caret?: boolean }} [opts] @returns {Items} */
export function applyRows(rows, format, { toggle = true, caret = false } = {}) {
  const on = rows.filter(r => r.on)
  if (toggle && on.every(r => r.li && already(r.li, format))) return unlistRows(rows)
  const level = on[0]?.li?.level,
    chosen = targets(rows, caret, li => !!format.levels || ruled(li) || li.level === level),
    first = Math.min(...chosen),
    many = !caret && new Set(on.map(r => r.scope)).size > 1,
    levels = cleanLevels(format.levels) || undefined
  return rows.map(({ li, scope }, i) => {
    if (!chosen.has(i)) return li
    // בחירה של כמה תאים ממוספרת ברצף, כמו ב־Word
    const opens = many && !li && rows[i - 1]?.scope !== scope,
      was = li || { level: 0 },
      own = /** @type {number} */ (level ?? 0)
    /** @type {Partial<FlatItem>} */
    let look
    if (levels) look = { kind: undefined, levels }
    else if (li && ruled(li)) {
      const at = caret ? own : li.level
      look = {
        levels: withLevel(li, at, old => ({
          ...shiftLevel(plainBullet(format.spec, at), at),
          ind: format.spec?.ind || old.ind
        }))
      }
    } else look = fromSpec(/** @type {ListLevel} */ (format.spec), li)
    const next = alter(was, look)
    if (i === first && format.start != null) return alter(next, { ...RENUMBER, start: format.start })
    return opens && !isBullet(next) ? { ...next, flow: true } : next
  })
}
/** @param {ListLevel | undefined} spec @param {number} level @returns {ListLevel} */
const plainBullet = (spec, level) =>
  !spec || (spec.fmt === 'bullet' && !spec.text) ? { ...spec, ...bulletLevel(level) } : spec
/** כל הרמות של הרשימה, ואחת מהן שונה @param {FlatItem} li @param {number} level @param {(old: ListLevel) => any} change */
const withLevel = (li, level, change) =>
  cleanLevels(Array.from({ length: LEVELS }, (_, l) => (l === level ? change(specAt(li, l)) : specAt(li, l)))) ||
  undefined

/** מה שנבחר חוזר להיות פסקה רגילה, והמספור שאחריו ממשיך @param {Row[]} rows @param {Items} [items] הפריטים אחרי השינוי
 * @returns {Items} */
export function unlistRows(rows, items = rows.map(r => (r.on ? null : r.li))) {
  const all = resolveRows(rows)
  /** @type {Set<number>} */
  const met = new Set() // הרצפים שכבר יש להם פריט מאז ההפסקה האחרונה
  let cut = false
  return items.map((li, i) => {
    const old = all[i],
      together = i > 0 && rows[i - 1].scope === rows[i].scope
    if (!li || !old || !together || !items[i - 1]) met.clear()
    if (!li || !together) cut = !li && !!old
    if (!li || !old) return li
    const opens = cut && !met.has(old.chain)
    met.add(old.chain)
    if (!opens || li.start != null || isBullet(li)) return li
    return all.some((r, k) => k < i && r?.chain === old.chain && items[k]) ? { ...li, cont: true } : li
  })
}

// ---------- רמה, ערך וכניסות ----------
/** פריט שעבר לרמה אחרת מצטרף לרשימה שכבר יש שם מעליו @param {Row[]} rows @param {Items} items @param {number} at
 * @param {FlatItem} li @returns {FlatItem} */
function joined(rows, items, at, li) {
  for (let i = at - 1; i >= 0 && rows[i].scope === rows[at].scope; i--) {
    const above = items[i]
    if (!above || above.level < li.level) break
    if (above.level === li.level) return alter(li, { kind: above.kind, levels: above.levels })
  }
  return li
}
/** @param {Row[]} rows @param {number} by @returns {Items | null} */
export function levelRows(rows, by) {
  if (!rows.some(r => r.on && r.li)) return null
  /** @type {Items} */
  const items = []
  for (const [i, { li, on }] of rows.entries()) {
    const level = li ? li.level + by : 0
    if (!on || !li || level >= LEVELS) items.push(li)
    else items.push(level < 0 ? null : joined(rows, items, i, alter(li, { ...RENUMBER, level })))
  }
  return unlistRows(rows, items)
}
/** @param {Row[]} rows */
const caretRow = rows => rows.findIndex(r => r.on)

/** @param {Row[]} rows @param {number} value @returns {Items | string} */
export function valueRows(rows, value) {
  const at = caretRow(rows),
    li = rows[at]?.li
  if (!li || isBullet(li)) return NO_LIST
  return rows.map((r, i) => (i === at ? alter(li, { ...RENUMBER, start: value }) : r.li))
}
/** המספור ממשיך את הרשימה הממוספרת הקודמת, גם בתא אחר @param {Row[]} rows @returns {Items | string} */
export function continueRows(rows) {
  const at = caretRow(rows),
    li = rows[at]?.li
  if (!li || isBullet(li)) return NO_LIST
  const previous = rows
    .slice(0, at)
    .filter(r => r.li && r.li.level === li.level && !isBullet(r.li))
    .at(-1)?.li
  if (!previous) return NO_PREVIOUS
  const all = resolveRows(rows),
    { chain } = /** @type {Resolved} */ (all[at]),
    { kind, levels } = previous
  return rows.map((r, i) => {
    if (i < at || !r.li || all[i]?.chain !== chain) return r.li
    return alter(r.li, { kind, levels, ...(i === at ? { ...RENUMBER, cont: true } : {}) })
  })
}
/** @param {Row[]} rows @param {Partial<ListLevel>} change @param {boolean} caret @returns {Items | string} */
export function indentRows(rows, change, caret) {
  const at = rows[caretRow(rows)]?.li
  if (!at) return NO_LIST
  const chosen = targets(rows, caret, li => ruled(li) || li.level === at.level)
  return rows.map(({ li }, i) => {
    if (!li || !chosen.has(i)) return li
    const next = old => ({ ...old, ...change })
    if (ruled(li) || li.level) return alter(li, { kind: undefined, levels: withLevel(li, at.level, next) })
    return alter(li, { kind: undefined, levels: cleanLevels([next(specAt(li))]) || undefined })
  })
}
/** הפריט שהסמן בו @param {Row[]} rows */
export function currentRow(rows) {
  const at = caretRow(rows),
    li = rows[at]?.li
  if (!li) return null
  const { n, counts, label, chain } = /** @type {Resolved} */ (resolveRows(rows)[at]),
    { start, hang } = placeOf(li)
  return { li, spec: specAt(li), ruled: ruled(li), n, counts, label, opens: chain === at, ind: { start, hang } }
}
/** הפריט שנפתח ב־Enter אחרי פריט: אותה רשימה ואותה רמה, במספר הבא @param {FlatItem} li */
export const nextItem = li => alter(li, RENUMBER)
/** שורה חדשה מתחת לתא שכולו פריט אחד ממשיכה את המספור של העמודה, כמו ב־Word @param {any} cell @returns {FlatItem | null} */
export function itemBelow(cell) {
  const { li } = cell.childCount === 1 ? cell.firstChild.attrs : { li: null }
  return li && { ...nextItem(li), ...(isBullet(li) ? {} : { flow: true }) }
}
