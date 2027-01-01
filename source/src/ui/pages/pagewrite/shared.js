// @ts-check
import { isShownOut } from '../../../editor/track/display.js'
import { tableHeaderCount } from '../../../doc/tableheaders.js'
// חלקים משותפים לתצוגת הדפים לכתיבה (תוסף ProseMirror, קבועים ועזרים). הועבר כמות שהוא מ־pagewrite.js
import { Plugin, PluginKey } from 'prosemirror-state'
import { DecorationSet } from 'prosemirror-view'
import { services } from '../../../ctx/services.js'
import { RULE_STYLES } from '../../../doc/notelook.js'
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { noteColsOf } from '../../../doc/model.js'
import { noteGaps, PRINT_NOTE_GAP } from '../../../doc/notecolgap.js'
import { colsFor } from '../../../doc/sections.js'
import { printLayoutOn } from '../printlayout.js'

// בכל ציור העורך שואל על כל פסקה אילו סימונים נכנסים אליה, ועובר בשביל זה על כל גבולות העמודים: פסקאות כפול עמודים.
// גבול שבין פסקאות וסימון של פסקה שלמה לא נכנסים לפסקה, ולכן השאלה עוברת לקבוצה שאין בה הגבולות האלה
const quick = new WeakSet()
/** @param {any} set @returns {any} */
function quickChildren(set) {
  if (quick.has(set) || !set.local?.length || set.local.some(d => d.inline)) return set
  quick.add(set)
  const inside = new set.constructor([], set.children)
  set.forChild = (offset, node) => inside.forChild(offset, node)
  return set
}

export const pwKey = new PluginKey('pagewrite')
export const pageWritePlugin = new Plugin({
  key: pwKey,
  // set: הגבולות; dirty: הטווח (במסמך הנוכחי) שהשתנה מאז מעבר העימוד האחרון
  state: {
    init: () => ({ set: DecorationSet.empty, dirty: null }),
    apply(tr, v) {
      const m = tr.getMeta(pwKey)
      if (m) return { set: m.set, dirty: null }
      if (!tr.docChanged) return v
      // תקלה בתצוגת הדפים לעולם לא עוצרת את הכתיבה – הגבולות מתאפסים ומחושבים מחדש
      try {
        return pwApply(tr, v)
      } catch (e) {
        services.logError?.(e, 'pagewrite.apply')
        return { set: DecorationSet.empty, dirty: { from: 0, to: tr.doc.content.size } }
      }
    }
  },
  props: {
    decorations: state => quickChildren(pwKey.getState(state).set),
    // בחיבור גדול המקום יכול להיות מחוץ לסידור (near.js)
    handleScrollToSelection: view => {
      if (view === docState.view) services.pageWrite?.near.reveal(view.state.selection.head)
      return false
    },
    handleKeyDown: (view, e) => {
      try {
        return !!services.pageWrite?.vertical(view, e)
      } catch (e2) {
        services.logError?.(e2, 'pagewrite.key')
        return false
      }
    }
  }
})
function pwApply(tr, v) {
  {
    let from = Infinity,
      to = -Infinity
    tr.mapping.maps.forEach((map, i) =>
      map.forEach((oS, oE, nS, nE) => {
        const rest = tr.mapping.slice(i + 1)
        from = Math.min(from, rest.map(nS, -1))
        to = Math.max(to, rest.map(nE, 1))
      })
    )
    // שינוי של מאפיין בלבד (setNodeAttribute) לא מזיז כלום, ולכן אינו במיפוי
    tr.steps.forEach((step, i) => {
      const { attr, pos } = /** @type {any} */ (step)
      if (attr == null || pos == null) return
      const at = tr.mapping.slice(i + 1).map(pos, -1)
      from = Math.min(from, at)
      to = Math.max(to, at + (tr.doc.nodeAt(at)?.nodeSize || 1))
    })
    if (v.dirty) {
      from = Math.min(from, tr.mapping.map(v.dirty.from, -1))
      to = Math.max(to, tr.mapping.map(v.dirty.to, 1))
    }
    return { set: v.set.map(tr.mapping, tr.doc), dirty: from <= to ? { from, to } : v.dirty }
  }
}

export const MM = 96 / 25.4
/** גובה השורה של פסקה: בפיקסלים, ויחסית לגודל האות (לאות גדולה בתוך הפסקה); גובה קבוע בנקודות – בלי יחס
 * @param {Element | null} dom @param {any} node */
export function lineOf(dom, node) {
  if (!dom) return null
  const cs = getComputedStyle(dom),
    px = parseFloat(cs.lineHeight)
  if (!px) return null
  const { lineExact, lineMin } = node.attrs
  return { px, ratio: lineExact || lineMin ? 0 : px / parseFloat(cs.fontSize) }
}
export const noteCols = sysId => (printLayoutOn() ? noteColsOf(docState.meta, sysId) : 1)
/** הרווח בין טורי ההערות בפיקסלים, לפי מספר הטורים (doc/notecolgap.js) */
export function noteGapsPx() {
  const { meta, view } = docState,
    gaps = printLayoutOn() && view ? noteGaps(view.state.doc, meta, { colsOf: colsFor }) : () => null
  return cols => (gaps(cols) ?? PRINT_NOTE_GAP) * MM
}
export const ORPHANS = 2,
  WIDOWS = 2
// אותה רשימה ואותה הגדרה כמו המפריד בעמודים (ברירת מחדל: תורני)
export const PW_SEPS = RULE_STYLES

// ביאור בתוך ביאור שיש לו שורה משלו במדור של הסוג שלו. "ביאור פנימי" וכותרת צד – לא
export const ownRow = sysId => {
  const s = docState.sys(sysId)
  return userPrefs.prefs?.noteInNote !== 'off' && !docState.meta.word && !s?.nestedOnly && s?.role !== 'side'
}

// הביאורים שמוצגים בדפים, לפי הסדר. pos – הציון שבגוף, ולביאור בתוך ביאור – הציון של הביאור החיצון, כי לפיו נקבע
// העמוד; at – המקום של הביאור עצמו במסמך; parent – הביאור שהציון נמצא בו
export function topNotes(doc) {
  const out = [],
    // סוג שנספר יחד עם אחר עומד יחד איתו: הסגנונות של הערות השוליים במסמך Word
    series = new Map(docState.meta?.systems.filter(s => s.series).map(s => [s.id, s.series])),
    areaOf = sys => series.get(sys) || sys
  doc.descendants((n, pos) => {
    if (!n.isTextblock && isShownOut(n)) return false // נמחק במעקב, בתצוגה בלי סימונים
    if (n.type.name === 'note') {
      out.push({ pos, at: pos, id: n.attrs.id, sys: areaOf(n.attrs.sys), node: n })
      n.descendants((c, off, parent) => {
        if (c.type.name !== 'note' || !ownRow(c.attrs.sys)) return c.type.name !== 'note'
        out.push({ pos, at: pos + 1 + off, id: c.attrs.id, sys: areaOf(c.attrs.sys), node: c, parent: parent.attrs.id })
        return true
      })
      return false
    }
    return !n.isLeaf
  })
  return out
}
export const carrySig = c => (c ? '|' + c.n.id + '@' + c.from + (c.more || []).map(n => '+' + n.id).join('') : '')
// חיפוש בינארי: האינדקס הראשון שמיקומו >= pos
export function lowerBound(arr, pos) {
  let a = 0,
    b = arr.length
  while (a < b) {
    const m = (a + b) >> 1
    if (arr[m].pos < pos) a = m + 1
    else b = m
  }
  return a
}

// שורות הכותרת של טבלה (שורות בראש הטבלה שכל התאים בהן table_header), כשהשורה ב־pos אחריהן
export function headRows(doc, pos) {
  let $p
  try {
    $p = doc.resolve(pos)
  } catch {
    return null
  }
  const table = $p.parent
  if (!table || table.type.name !== 'table') return null
  const count = tableHeaderCount(table)
  if (!count || $p.index() < count) return null
  return { count, tablePos: $p.before(), sig: headerSignature(table, count) }
}

// A replacement of equal length, or a change to a cell fill, also invalidates
// the displayed copy. Immutable tables share this value across their pages.
const signatures = new WeakMap()
function headerSignature(table, count) {
  if (!signatures.has(table))
    signatures.set(table, JSON.stringify([table.attrs, table.content.cutByIndex(0, count).toJSON()]))
  return signatures.get(table)
}
