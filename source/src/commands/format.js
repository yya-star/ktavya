// עיצוב: תווים, מאפייני פסקה, עיצוב בסיסי כמו ב־Word, הזחה, סגנונות וכותרות
// לידו: clearformat – ניקוי עיצוב · fontsteps – הגדלת הגופן · painter – מברשת העיצוב · changecase – רישיות
export * from './textrange.js'
export * from './clearformat.js'
export * from './fontsteps.js'
export * from './painter.js'
export * from './charkeys.js'
export * from './changecase.js'
import { wordHeadingStyle } from '../ui/styles/stylelist.js'
import { toggleMark } from 'prosemirror-commands'
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { events } from '../ctx/events.js'
import { BOOK_SPACING, applyBookSpacing } from '../doc/model.js'
import { centerHeads, centerLast } from '../doc/docstyles.js'
import { hangOf } from '../doc/hangindent.js'
import { HEADING_LH, lhToWord, lineUnit, wordToLh } from '../doc/spacing.js'
import { V, def, markActive, run } from './registry.js'
import { spansOf } from './textrange.js'
import { selectStyle, styleKeyOf } from '../editor/styleselect.js'
import { fixedFormatOn, toggleFixedFormat } from '../editor/fixedformat.js'
import { remember } from './repeat.js'
import { editDocument } from './metaedit.js'
import { duplicateStyle } from '../doc/stylebook.js'
import { capLines, setWordCap } from '../word/dropcap.js'
import { wordHeadNumber } from '../word/wordlistedit.js'

// ----- עיצוב תווים -----
const M = schema.marks
for (const [id, name, key, icon] of [
  ['bold', 'הדגשה', 'Mod-b', '<b>ב</b>'],
  ['italic', 'נטוי', 'Mod-i', '<i>נ</i>'],
  ['underline', 'קו תחתון', 'Mod-u', '<u>ק</u>'],
  ['strike', 'קו חוצה', 'Mod-Shift-x', '<s>ח</s>'],
  ['sup', 'כתב עילי', 'Mod-.', 'x²'],
  ['sub', 'כתב תחתי', 'Mod-,', 'x₂'],
  ['dibur', 'דיבור המתחיל (סגנון תווים)', 'Alt-d', 'ד״ה'],
  ['source', 'מקור (סגנון תווים)', 'Alt-m', 'מקור'],
  ['quote', 'ציטוט (סגנון תווים)', 'Alt-q', '״ציטוט״'],
  ['spaced', 'הדגשה במרווח אותיות', 'Alt-w', 'מ ר ו ו ח'],
  ['rashi', 'כתב רש״י', 'Alt-r', 'רש״י'],
  ['inline_note', 'ביאור משולב בגוף', 'Alt-b', '(ביאור)'],
  ['hidden', 'טקסט מוסתר (לא מודפס ולא נכנס לעימוד)', null, '<span style="text-decoration:underline dotted">ס</span>']
]) {
  def('mark_' + id, name, 'תווים', run(toggleMark(M[id])), { key, icon, active: s => markActive(s, M[id]) })
}

export function setMarkAttr(type, attrs) {
  remember(() => setMarkAttr(type, attrs))
  const v = V()
  const { state } = v
  const { empty } = state.selection
  if (empty) {
    v.dispatch(state.tr.addStoredMark(type.create(attrs)))
    return true
  }
  let tr = state.tr
  for (const [from, to] of spansOf(state.selection)) {
    tr = tr.removeMark(from, to, type)
    if (attrs) tr = tr.addMark(from, to, type.create(attrs))
  }
  v.dispatch(tr)
  return true
}
// סגנון תו אחד על כל מילה, כמו ב־Word: סגנון טקסט מחליף סגנון טקסט אחר ואת סגנונות התו הקבועים
const FIXED_CHARS = ['dibur', 'source', 'quote', 'spaced', 'rashi', 'inline_note']
export function applyTextStyle(tr, from, to, id) {
  for (const k of FIXED_CHARS) tr.removeMark(from, to, M[k])
  return tr.addMark(from, to, M.wchar.create({ id }))
}
/** החלה על הטקסט המסומן (או על ההקלדה הבאה); אם כולו כבר בסגנון – הסרה */
export function toggleTextStyle(id) {
  remember(() => toggleTextStyle(id))
  const v = V(),
    { state } = v,
    { selection } = state,
    mark = M.wchar.create({ id })
  if (selection.empty) {
    const on = mark.isInSet(state.storedMarks || selection.$from.marks())
    v.dispatch(on ? state.tr.removeStoredMark(M.wchar) : state.tr.addStoredMark(mark))
    return true
  }
  const spans = spansOf(selection)
  let all = true
  for (const [from, to] of spans)
    state.doc.nodesBetween(from, to, n => {
      if (n.isText && !mark.isInSet(n.marks)) all = false
    })
  const tr = state.tr
  for (const [from, to] of spans)
    if (all) tr.removeMark(from, to, M.wchar)
    else applyTextStyle(tr, from, to, id)
  v.dispatch(tr)
  return true
}
export function removeMarkType(type) {
  remember(() => removeMarkType(type))
  const v = V()
  let tr = v.state.tr
  for (const [from, to] of spansOf(v.state.selection)) tr = tr.removeMark(from, to, type)
  v.dispatch(tr)
  return true
}
// בלי בחירה – הסימון שהסמן עומד בתוכו מוסר כולו
def(
  'mark_clear',
  'הסרת סימון (מקור, ציטוט, כתב רש״י…)',
  'תווים',
  () => {
    const v = V(),
      { selection } = v.state,
      { $from, empty } = selection
    const types = [...FIXED_CHARS.map(k => M[k]), M.wchar]
    let tr = v.state.tr
    for (const type of types) {
      tr = tr.removeStoredMark(type)
      if (!empty) {
        for (const [from, to] of spansOf(selection)) tr = tr.removeMark(from, to, type)
        continue
      }
      let index = $from.parent.childCount && Math.min($from.index(), $from.parent.childCount - 1)
      const has = i => i >= 0 && i < $from.parent.childCount && type.isInSet($from.parent.child(i).marks)
      if (!has(index) && $from.textOffset === 0 && has(index - 1)) index--
      if (!has(index)) continue
      let first = index,
        last = index
      while (has(first - 1)) first--
      while (has(last + 1)) last++
      let from = $from.start()
      for (let i = 0; i < first; i++) from += $from.parent.child(i).nodeSize
      let to = from
      for (let i = first; i <= last; i++) to += $from.parent.child(i).nodeSize
      tr = tr.removeMark(from, to, type)
    }
    v.dispatch(tr)
    return true
  },
  { short: 'הסרת סימון', icon: '⌫', desc: 'הטקסט המסומן, או הסימון שהסמן בתוכו, חוזר לכתב הרגיל' }
)

// ----- מאפייני פסקה -----
export function eachTextblock(state, f) {
  const seen = new Set()
  for (const [from, to] of spansOf(state.selection))
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === 'note') return false
      if (node.isTextblock) {
        if (!seen.has(pos)) {
          seen.add(pos)
          f(node, pos)
        }
        return false
      }
      return true
    })
}
export function setParaAttrs(attrs, toggle = false) {
  remember(() => setParaAttrs(attrs, toggle))
  const v = docState.view
  const state = v.state
  const tr = state.tr
  let any = false
  eachTextblock(state, (node, pos) => {
    const a = { ...node.attrs }
    for (const [k, val] of Object.entries(attrs)) {
      if (!(k in a)) continue
      a[k] = toggle && effective(node, k) === val ? (val === true ? false : null) : val
    }
    tr.setNodeMarkup(pos, null, a)
    any = true
  })
  if (any) v.dispatch(tr)
  v.focus()
  return any
}
// ערך אפקטיבי של מאפיין (מקומי או מהסגנון)
export function effective(node, key) {
  if (node.attrs[key] != null) return node.attrs[key]
  const meta = docState.meta
  if (node.type.name === 'paragraph') {
    const st = meta.styles.para[node.attrs.style || meta.settings.defaultStyle || 'body'] || meta.styles.para.body
    if (key === 'lastCenter' && !st.lastCenter && st.align === 'justify' && centerLast(meta)) return true
    return st[key] != null ? st[key] : null
  }
  if (node.type.name === 'heading') {
    const st = meta.styles.heading[node.attrs.level] || {}
    if (key === 'deco') return node.attrs.deco || st.deco
    if (key === 'lastCenter') return !!st.lastCenter || centerHeads(meta)
    return st[key] ?? null
  }
  return null
}
export function curBlock() {
  const $f = docState.view.state.selection.$from
  for (let d = $f.depth; d >= 0; d--) if ($f.node(d).isTextblock) return $f.node(d)
  return null
}

// סמלי יישור והזחה כמו ב־Word – קווים שמראים את צורת הפסקה (במקום ⇥ ≡ ⇤ ☰ שלא היו מובנים)
// rows: [x, רוחב] לכל שורה בתיבה של 16; arrow: חץ הזחה (in/out)
export function paraIcon(rows, arrow) {
  const ln = rows.map(([x, w], i) => `<rect x="${x}" y="${2 + i * 3.6}" width="${w}" height="1.6" rx=".5"/>`).join('')
  const ar =
    arrow === 'in'
      ? '<path d="M0 6.5 L3.6 8.6 L0 10.7 Z"/>'
      : arrow === 'out'
        ? '<path d="M3.6 6.5 L0 8.6 L3.6 10.7 Z"/>'
        : ''
  return `<svg class="pico" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">${ln}${ar}</svg>`
}
export const PARA_ICONS = {
  right: paraIcon([
    [1, 15],
    [6, 10],
    [1, 15],
    [8, 8]
  ]),
  center: paraIcon([
    [1, 14],
    [4, 8],
    [2, 12],
    [5, 6]
  ]),
  left: paraIcon([
    [0, 15],
    [0, 10],
    [0, 15],
    [0, 8]
  ]),
  justify: paraIcon([
    [0, 16],
    [0, 16],
    [0, 16],
    [0, 16]
  ]),
  lastCenter: paraIcon([
    [0, 16],
    [0, 16],
    [0, 16],
    [5, 6]
  ]),
  indentMore: paraIcon(
    [
      [6, 10],
      [6, 10],
      [6, 10],
      [6, 10]
    ],
    'in'
  ),
  indentLess: paraIcon(
    [
      [6, 10],
      [6, 10],
      [6, 10],
      [6, 10]
    ],
    'out'
  )
}
for (const [al, name, key, icon] of [
  ['right', 'יישור לימין', 'Mod-r', PARA_ICONS.right],
  ['center', 'מרכוז', 'Mod-e', PARA_ICONS.center],
  ['left', 'יישור לשמאל', 'Mod-l', PARA_ICONS.left],
  ['justify', 'יישור לשני הצדדים', 'Mod-j', PARA_ICONS.justify]
]) {
  def('align_' + al, name, 'פסקה', () => setParaAttrs({ align: al }), {
    key,
    icon,
    active: () => {
      const b = curBlock()
      return b && effective(b, 'align') === al
    }
  })
}
def(
  'last_center',
  'שורה אחרונה במרכז',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ lastCenter: !(b && effective(b, 'lastCenter')) })
  },
  {
    key: 'Mod-Shift-e',
    icon: PARA_ICONS.lastCenter,
    active: () => {
      const b = curBlock()
      return !!(b && effective(b, 'lastCenter'))
    }
  }
)
def(
  'select_style',
  'בחירת כל הטקסט בסגנון של הפסקה הזו',
  'פסקה',
  () => {
    const n = V().state.selection.$from.parent
    return selectStyle(styleKeyOf(n)) > 0
  },
  { icon: '¶⊞', desc: 'כל הפסקאות בחיבור באותו סגנון נבחרות, ועיצוב שתבחרו (גופן, גודל, יישור, הזחה...) יחול על כולן' }
)
// רק השורה השנייה מוזחת, השאר מלאות (בלי חץ – שלא יתבלבל עם הגדלת ההזחה)
const INDENT2_ICON = paraIcon([
  [0, 16],
  [0, 10],
  [0, 16],
  [0, 16]
])
def(
  'indent2',
  'הזחת שורה שנייה עד המילה השנייה',
  'פסקה',
  () => {
    const b = curBlock()
    const on = !(b && effective(b, 'indent2') === true)
    return setParaAttrs(on ? { indent2: true, firstIndent: 0 } : { indent2: false })
  },
  {
    key: 'Mod-Shift-i',
    icon: INDENT2_ICON,
    active: () => {
      const b = curBlock()
      return !!(b && effective(b, 'indent2') === true)
    }
  }
)
// הדגשת מילים ראשונות: המילה הראשונה כמלבן מלא בראש הפסקה, והסימן שלידו אומר מה הפקודה עושה
const leadIcon = (width, sign = '') =>
  `<svg class="pico" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">` +
  (width ? `<rect x="${16 - width}" y="1" width="${width}" height="4.4" rx=".8"/>` : '') +
  `<rect y="8" width="16" height="1.6" rx=".5"/><rect x="5" y="12" width="11" height="1.6" rx=".5"/>${sign}</svg>`
const isFirstOnly = () => {
  const b = curBlock()
  return !!b && !b.attrs.leadEnd && effective(b, 'lead') === 1
}
// לחיצה שנייה מבטלת, כמו בהדגשה רגילה
const leadFirst = () => setParaAttrs({ lead: isFirstOnly() ? 0 : 1, leadEnd: null })
def('lead_first', 'הדגשת המילה הראשונה', 'פסקה', leadFirst, {
  short: 'מילה ראשונה',
  icon: leadIcon(7),
  desc: 'המילה הראשונה בפסקה מודגשת. לכל הפסקאות בסגנון – "גוף וביאורים".',
  active: isFirstOnly
})
def(
  'lead_design',
  'עיצוב מילה ראשונה…',
  'פסקה',
  () => {
    import('../ui/styles/leadword.js').then(m => m.leadWordDialog())
  },
  {
    short: 'עיצוב מילה ראשונה',
    icon: leadIcon(9),
    desc: 'גודל, הדגשה וכמה מילים, בפסקה אחת או בכל הפסקאות בסגנון'
  }
)
def('lead_off', 'בלי הדגשת מילים ראשונות', 'פסקה', () => setParaAttrs({ lead: 0, leadEnd: null }), {
  short: 'בלי הדגשה',
  icon: leadIcon(0, '<path d="M10 1l4 4M14 1l-4 4" stroke="currentColor" stroke-width="1.4"/>')
})
def(
  'lead_more',
  'הדגשת מילה ראשונה נוספת',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ lead: Math.min(12, ((b && effective(b, 'lead')) || 0) + 1) })
  },
  { key: 'Alt-]', icon: leadIcon(9, '<path d="M0 3.2h5M2.5 .7v5" stroke="currentColor" stroke-width="1.4"/>') }
)
def(
  'lead_less',
  'הורדת מילה מההדגשה',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ lead: Math.max(0, ((b && effective(b, 'lead')) || 0) - 1) })
  },
  { key: 'Alt-[', icon: leadIcon(9, '<path d="M0 3.2h5" stroke="currentColor" stroke-width="1.4"/>') }
)
def(
  'lead_until',
  'הדגשה מתחילת הפסקה עד הנקודה',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ leadEnd: b && b.attrs.leadEnd ? null : '.' })
  },
  { icon: leadIcon(11, '<circle cx="2" cy="4.2" r="1.3"/>'), active: () => !!curBlock()?.attrs.leadEnd }
)
/** גובה אות הפתיחה של הפסקה בשורות, או 0 */
export function dropcapHere() {
  if (docState.meta?.word) return capLines()
  const now = curBlock()?.attrs.dropcap
  return now === true ? 3 : +now || 0
}
/** true – בגובה שלוש שורות @param {boolean | number} value */
export function setDropcap(value) {
  if (!docState.meta?.word) return setParaAttrs({ dropcap: value === 3 || value })
  remember(() => setDropcap(value))
  return setWordCap(value)
}
def(
  'dropcap',
  'אות פתיחה מוגדלת (הפעלה / ביטול)',
  'פסקה',
  () => {
    return setDropcap(!dropcapHere())
  },
  { icon: 'א̲', active: () => !!dropcapHere() }
)
def(
  'indent_more',
  'הגדלת הזחה',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ indent: ((b && b.attrs.indent) || 0) + 1.5 })
  },
  { key: 'Mod-m', icon: PARA_ICONS.indentMore }
)
def(
  'indent_less',
  'הקטנת הזחה',
  'פסקה',
  () => {
    const b = curBlock()
    const n = ((b && b.attrs.indent) || 0) - 1.5
    return setParaAttrs({ indent: n > 0 ? n : null })
  },
  { key: 'Mod-Shift-m', icon: PARA_ICONS.indentLess }
)
def(
  'keep_next',
  'שמור עם הפסקה הבאה',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ keepNext: !(b && b.attrs.keepNext) })
  },
  { icon: '⇣¶' }
)
for (const [lh, name] of [
  [1.2, 'ריווח צפוף'],
  [1.55, 'ריווח רגיל'],
  [1.9, 'ריווח רחב'],
  [2.3, 'ריווח כפול']
]) {
  def('lh_' + String(lh).replace('.', '_'), name, 'פסקה', () => setLine(lhToAttr(lh)), {
    icon: '↕' + lh
  })
}

// ----- עיצוב בסיסי כמו ב־Word -----
// ריווח שורות בערכים של Word: "יחיד" = 1.2 מגודל הגופן (כמו בייצוא ל־Word, w:line = מכפיל × 200)
export const WORD_SPACING = [
  [1, 'יחיד (1.0)'],
  [1.15, '1.15'],
  [1.5, '1.5'],
  [2, 'כפול (2.0)'],
  [2.5, '2.5'],
  [3, '3.0']
]
export { wordToLh, lhToWord }
/** המכפיל של Word לערך של lineHeight בפסקה, ובחזרה @param {number} w */
export const lineToAttr = w => lhToAttr(wordToLh(w))
const lhToAttr = lh => Math.round((lh / lineUnit(docState.meta)) * 1000) / 1000
export const attrToLine = lh => lhToWord(lh * lineUnit(docState.meta))
/** ריווח השורות של הפסקה או של הסגנון שלה, במכפיל של Word; null – ריווח בנקודות (בדיוק או לפחות) */
export function lineOf(b) {
  const { lineExact, lineMin, lineHeight } = b.attrs
  if (lineExact || lineMin) return null
  if (lineHeight) return attrToLine(lineHeight)
  const { heading, para } = docState.meta.styles,
    st =
      b.type.name === 'heading'
        ? { lh: HEADING_LH, ...heading[b.attrs.level] }
        : para[b.attrs.style || docState.meta.settings.defaultStyle || 'body'] || para.body
  return st.lineExact ? null : lhToWord(st.lh || 0)
}
/** ריווח השורות הוא ערך אחד: בחירה במכפיל מבטלת ריווח בנקודות, ולהפך */
export const LINE_ATTRS = { lineHeight: null, lineExact: null, lineMin: null }
const setLine = lh => setParaAttrs({ ...LINE_ATTRS, lineHeight: lh })
for (const [w, name] of /** @type {Array<[number, string]>} */ (WORD_SPACING)) {
  def('ls_' + String(w).replace('.', '_'), 'ריווח שורות ' + name, 'פסקה', () => setLine(lineToAttr(w)), {
    icon: '↕',
    active: () => {
      const b = curBlock(),
        now = b && lineOf(b)
      return now != null && Math.abs(now - w) < 0.01
    }
  })
}
def('ls_style', 'ריווח שורות לפי הסגנון', 'פסקה', () => setLine(null), { icon: '↕' })
def('ls_options', 'אפשרויות ריווח שורות ופסקה…', 'פסקה', () => services.ui.paraDialog(), { icon: '↕¶' })
// רווח לפני/אחרי פסקה – הוספה או הסרה (כמו "הוסף רווח לפני פסקה" ב־Word)
const SPACE_STEP = 6
function spaceOf(b, k) {
  return effective(b, k) || 0
}
def(
  'space_before',
  'הוספת רווח לפני הפסקה / הסרתו',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ spaceBefore: b && spaceOf(b, 'spaceBefore') > 0 ? 0 : SPACE_STEP })
  },
  {
    icon: '⇡¶',
    active: () => {
      const b = curBlock()
      return !!b && spaceOf(b, 'spaceBefore') > 0
    }
  }
)
def(
  'space_after',
  'הוספת רווח אחרי הפסקה / הסרתו',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ spaceAfter: b && spaceOf(b, 'spaceAfter') > 0 ? 0 : SPACE_STEP })
  },
  {
    icon: '⇣¶',
    active: () => {
      const b = curBlock()
      return !!b && spaceOf(b, 'spaceAfter') > 0
    }
  }
)
def('space_none', 'ללא רווח בין הפסקאות', 'פסקה', () => setParaAttrs({ spaceBefore: 0, spaceAfter: 0 }), { icon: '¶' })
// ארבע צורות ההזחה המיוחדת שוללות זו את זו (כמו "מיוחדת" ב־Word)
def('indent_none', 'ללא הזחה מיוחדת', 'פסקה', () => setParaAttrs({ firstIndent: 0, indent2: false }), {
  icon: '¶',
  active: () => {
    const b = curBlock()
    return !!b && !effective(b, 'indent2') && !(b.attrs.firstIndent ?? effective(b, 'firstIndent'))
  }
})
def(
  'first_indent',
  'הזחת שורה ראשונה (מתחלף)',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ firstIndent: b && b.attrs.firstIndent > 0 ? null : 1.5, indent2: false })
  },
  {
    icon: paraIcon([
      [0, 12],
      [0, 16],
      [0, 16],
      [0, 16]
    ]),
    active: () => {
      const b = curBlock()
      return !!b && b.attrs.firstIndent > 0
    }
  }
)
def(
  'hanging_indent',
  'הזחה תלויה (מתחלף)',
  'פסקה',
  () => {
    const b = curBlock()
    // הזחה תלויה לפי הטקסט (doc/hangindent.js) נבחרת בחלון הפסקה, ומכאן היא רק מתבטלת
    if (b && hangOf(effective(b, 'indent2'))) return setParaAttrs({ indent2: false })
    const on = b && b.attrs.firstIndent < 0
    return setParaAttrs(
      on
        ? { firstIndent: null, indent: null }
        : { firstIndent: -1.5, indent2: false, indent: Math.max(1.5, (b && b.attrs.indent) || 0) }
    )
  },
  {
    icon: paraIcon([
      [0, 16],
      [0, 12],
      [0, 12],
      [0, 12]
    ]),
    active: () => {
      const b = curBlock()
      return !!b && (b.attrs.firstIndent < 0 || !!hangOf(effective(b, 'indent2')))
    }
  }
)

def(
  'fixed_format',
  'כתיבה בעיצוב קבוע (לא לפי הטקסט שליד)',
  'תווים',
  () => {
    const v = V()
    const on = toggleFixedFormat(v)
    services.toast(
      on
        ? 'כתיבה בעיצוב קבוע: מה שתקלידו יקבל את העיצוב הנוכחי, לא את העיצוב של הטקסט שליד. לחיצה נוספת – כיבוי.'
        : 'הכתיבה חוזרת לקבל את העיצוב של הטקסט שליד'
    )
    v.focus()
    events.emit('selection')
    return true
  },
  { icon: '🔒', short: 'עיצוב קבוע', active: fixedFormatOn }
)

// צורת המפרשים: רציף / בשורה, עם ציון או רק דיבור המתחיל
def('notes_form', 'צורת המפרשים (רציף, ללא ציון, דיבור המתחיל)', 'ביאורים', () => services.ui.notesForm(), {
  icon: '☷',
  short: 'צורת המפרשים'
})

// ריווח הספר: ערכות מוכנות לכל החיבור
for (const [id, v] of Object.entries(BOOK_SPACING))
  def(
    'book_spacing_' + id,
    'ריווח הספר: ' + v.name,
    'פריסה',
    () => {
      applyBookSpacing(docState.meta, id)
      editorHooks.metaChanged()
      services.toast('ריווח הספר: ' + v.name + ' (הסגנונות והמדורים עודכנו; ניתן לביטול)')
      return true
    },
    { icon: '↕' }
  )

// סימני עיצוב (¶) בעורך
def(
  'show_marks',
  'הצגת סימני עיצוב (¶)',
  'תצוגה',
  () => {
    userPrefs.prefs.showMarks = !userPrefs.prefs.showMarks
    userPrefs.savePrefs()
    document.body.classList.toggle('show-marks', !!userPrefs.prefs.showMarks)
    events.emit('marks')
    return true
  },
  { icon: '¶', active: () => !!userPrefs.prefs?.showMarks }
)

// ----- סגנונות פסקה וכותרות -----
// עיצוב פסקה ידני שמתבטל בהחלת סגנון (לא נוגע בדיבור המתחיל, באות פתיחה, בכיוון ובמספור)
export const DIRECT_PARA_KEYS = [
  'align',
  'lastCenter',
  'indent2',
  'indent',
  'firstIndent',
  'spaceBefore',
  'spaceAfter',
  'wordSpace',
  'lineHeight',
  'lineExact',
  'lineMin'
]
export function setStyle(styleId) {
  remember(() => setStyle(styleId))
  const v = docState.view
  const { state } = v
  const apply = tr => {
    let any = false
    eachTextblock(state, (node, pos) => (any = styleBlock(tr, node, pos, styleId) || any))
    return any
  }
  const { tr } = state,
    any = apply(tr),
    level = /^h[1-4]$/.test(styleId) && +styleId[1]
  if (!any) services.toast('בתא של טבלה, בפריט של רשימה ובדף שער אין כותרות. אפשר לעצב את הטקסט עצמו.')
  // כותרת שאין לה סגנון בקובץ Word: הסגנון נוסף לקובץ, כמו ש־Word עצמו עושה
  else if (docState.meta?.word && level && !wordHeadingStyle(level))
    editDocument((meta, tr) => {
      const id = duplicateStyle(meta, styleId, 'heading ' + level)
      meta.styles.para[id].outline = level - 1
      apply(tr)
    })
  else v.dispatch(tr)
  v.focus()
  return any
}
/** פסקה אחת מקבלת סגנון פסקה או כותרת. מחזיר false במקום שאין בו כותרות (תא, פריט ברשימה, דף שער) */
export function styleBlock(tr, node, pos, styleId) {
  let { type, attrs } = styledBlock(node, styleId)
  const $pos = tr.doc.resolve(pos)
  if (!$pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, type)) {
    // בתא של מסמך Word הסגנון של הכותרת חל על פסקה
    if (!attrs.style || type === node.type) return false
    type = schema.nodes.paragraph
    attrs = pickAttrs(attrs, type)
  }
  tr.setNodeMarkup(pos, type, attrs)
  return true
}
/** הפסקה או הכותרת אחרי החלת סגנון @param {import('prosemirror-model').Node} node @param {string} styleId */
export function styledBlock(node, styleId) {
  // במסמך Word, "כותרת N" = סגנון הכותרת של המסמך (כמו ב־Word), כדי שיישמר נכון בקובץ
  if (docState.meta?.word && /^h[1-4]$/.test(styleId)) styleId = wordHeadingStyle(+styleId[1]) || styleId
  if (/^h[1-4]$/.test(styleId)) {
    const attrs = { ...pickAttrs(node.attrs, schema.nodes.heading), level: +styleId[1], style: null, deco: null }
    return { type: schema.nodes.heading, attrs }
  }
  // כמו ב־Word – החלת סגנון פסקה מבטלת את העיצוב הידני של הפסקה (יישור, הזחות, ריווח), כדי שהסגנון ייראה
  const attrs = { ...pickAttrs(node.attrs, schema.nodes.paragraph), style: styleId === 'body' ? null : styleId }
  if (!docState.meta?.word) for (const k of DIRECT_PARA_KEYS) if (k in attrs) attrs[k] = null
  // סגנון עם רמה בקובץ Word הוא כותרת, כמו אחרי פתיחה מחדש: היא מופיעה מיד בחלונית המבנה ובתוכן העניינים
  const outline = docState.meta?.word ? docState.meta.styles.para[styleId]?.outline : null
  if (outline != null && outline < 9) {
    const heading = pickAttrs({ ...node.attrs, ...attrs }, schema.nodes.heading)
    return { type: schema.nodes.heading, attrs: { ...heading, level: Math.min(4, outline + 1), numbered: false } }
  }
  return { type: schema.nodes.paragraph, attrs }
}
function pickAttrs(attrs, type) {
  const out = {}
  for (const k of Object.keys(type.spec.attrs || {})) if (k in attrs) out[k] = attrs[k]
  return out
}
def('style_body', 'סגנון: גוף', 'סגנונות', () => setStyle('body'), { key: 'Alt-0', icon: 'גוף' })
def('style_dibur', 'סגנון: פסקה עם דיבור המתחיל', 'סגנונות', () => setStyle('dibur'), { key: 'Alt-9', icon: 'ד״ה' })
def('style_seif', 'סגנון: סעיף', 'סגנונות', () => setStyle('seif'), { key: 'Alt-8', icon: 'סעיף' })
def('style_source', 'סגנון: מקור / ציטוט', 'סגנונות', () => setStyle('source'), { key: 'Alt-7', icon: 'מקור' })
def('style_summary', 'סגנון: סיכום ממורכז', 'סגנונות', () => setStyle('summary'), { icon: 'סיכום' })
def(
  'style_new',
  'סגנון חדש מהפסקה (שם, והעיצוב נלקח מהפסקה)',
  'סגנונות',
  () => {
    import('../ui/styles/stylenew.js').then(m => m.newStyleFromPara())
    return true
  },
  { icon: '＋ס', short: 'סגנון חדש' }
)
def(
  'text_style_new',
  'סגנון טקסט חדש (למילים בתוך פסקה; העיצוב נלקח מהטקסט המסומן)',
  'סגנונות',
  () => {
    services.ui.textStyle()
    return true
  },
  { icon: '＋ט', short: 'סגנון טקסט' }
)
for (const l of [1, 2, 3, 4])
  def(
    'h' + l,
    'כותרת ' + ['ראשית', 'משנה', 'סעיף', 'קטנה'][l - 1] + ' (רמה ' + l + ')',
    'כותרות',
    () => setStyle('h' + l),
    { key: 'Alt-' + l, icon: 'כ' + l }
  )

export function setHeadingDeco(deco) {
  const v = docState.view
  const tr = v.state.tr
  let any = false
  eachTextblock(v.state, (node, pos) => {
    if (node.type.name === 'heading') {
      tr.setNodeMarkup(pos, null, { ...node.attrs, deco })
      any = true
    }
  })
  if (any) v.dispatch(tr)
  else services.toast('הצב את הסמן בכותרת')
  v.focus()
  return any
}
def(
  'heading_nonum',
  'כותרת ללא מספור (החלפה)',
  'כותרות',
  () => {
    if (docState.meta.word) return wordHeadNumber()
    const v = docState.view
    const tr = v.state.tr
    eachTextblock(v.state, (node, pos) => {
      if (node.type.name === 'heading')
        tr.setNodeMarkup(pos, null, { ...node.attrs, numbered: node.attrs.numbered === false })
    })
    v.dispatch(tr)
    return true
  },
  { icon: '#̸' }
)

// עיצוב לפי סוג תוכן, והסבר על אפשרויות הדיבור המתחיל
def(
  'format_by_type',
  'עיצוב לפי סוג תוכן (כל הטקסט הראשי / כל הביאורים)',
  'פסקה',
  () => {
    import('../ui/dialogs/bytype.js').then(m => m.formatByType())
    return true
  },
  {
    icon: paraIcon([
      [0, 16],
      [0, 16],
      [3, 10],
      [3, 10]
    ]),
    short: 'לפי סוג תוכן'
  }
)
def(
  'dibur_help',
  'מה זה כל אפשרויות ההדגשה בתחילת הפסקה?',
  'עיצוב תורני',
  () => {
    import('../ui/dialogs/bytype.js').then(m => m.diburHelp())
    return true
  },
  { icon: '?' }
)
