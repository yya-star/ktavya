// רישום הפקודות: שם עברי, קבוצה, קיצור ברירת מחדל ופעולה
import { newStyleFromPara, wordHeadingStyle } from './ui/styles/stylelist.js'
import { wordToggleList, wordLevel, wordRestart, wordListKey } from './word/wordlists.js'
import { toggleMark, selectAll as pmSelectAll } from 'prosemirror-commands'
import { undo, redo } from 'prosemirror-history'
import { wrapInList, splitListItem, liftListItem, sinkListItem } from 'prosemirror-schema-list'
import { TextSelection, NodeSelection } from 'prosemirror-state'
import { keydownHandler } from 'prosemirror-keymap'
import { addRowAfter, addColumnAfter, deleteRow, deleteColumn, deleteTable, mergeCells, splitCell, isInTable } from 'prosemirror-tables'
import { schema } from './doc/schema.js'
import { app } from './ctx.js'
import { addNestedNote, gotoAnchor, toggleNote, gotoNote, noteBackspace, graphemeDelete, closeNote, keyName } from './editor/notes.js'
import { newId, el } from './util.js'
import { BOOK_SPACING, applyBookSpacing } from './doc/model.js'
import { dialog } from './ui/dom.js'
import { WORD_OFF, WORD_SYSTEMS } from './word/wordmode.js'
import { RULE_STYLES, ruleStyle, setRuleStyle, SIDE_PLACES, sideConf, setSideConf } from './doc/notelook.js'
import { sideHeadsDialog } from './ui/notes/sideheads.js'

export const commands = new Map()

function def(id, name, group, run, opts = {}) {
  commands.set(id, { id, name, group, run, ...opts })
}

const V = () => app.activeView()
const run = cmd => () => { const v = V(); return cmd(v.state, v.dispatch, v) }
const markActive = (state, type) => {
  const { from, $from, to, empty } = state.selection
  if (empty) return !!type.isInSet(state.storedMarks || $from.marks())
  return state.doc.rangeHasMark(from, to, type)
}

// ----- עיצוב תווים -----
const M = schema.marks
for (const [id, name, key, icon] of [
  ['bold', 'הדגשה', 'Mod-b', '<b>ב</b>'], ['italic', 'נטוי', 'Mod-i', '<i>נ</i>'], ['underline', 'קו תחתון', 'Mod-u', '<u>ק</u>'],
  ['strike', 'קו חוצה', 'Mod-Shift-x', '<s>ח</s>'], ['sup', 'כתב עילי', 'Mod-.', 'x²'], ['sub', 'כתב תחתי', 'Mod-,', 'x₂'],
  ['dibur', 'דיבור המתחיל (סגנון תווים)', 'Alt-d', 'ד״ה'], ['source', 'מקור (סגנון תווים)', 'Alt-m', 'מקור'], ['quote', 'ציטוט (סגנון תווים)', 'Alt-q', '״ציטוט״'],
  ['spaced', 'הדגשה במרווח אותיות', 'Alt-w', 'מ ר ו ו ח'], ['rashi', 'כתב רש״י', 'Alt-r', 'רש״י'], ['inline_note', 'ביאור משולב בגוף', 'Alt-b', '(ביאור)'],
]) {
  def('mark_' + id, name, 'תווים', run(toggleMark(M[id])), { key, icon, active: s => markActive(s, M[id]) })
}

export function setMarkAttr(type, attrs) {
  const v = V()
  const { state } = v
  const { from, to, empty } = state.selection
  if (empty) { v.dispatch(state.tr.addStoredMark(type.create(attrs))); return true }
  let tr = state.tr.removeMark(from, to, type)
  if (attrs) tr = tr.addMark(from, to, type.create(attrs))
  v.dispatch(tr)
  return true
}
export function removeMarkType(type) {
  const v = V(); const { from, to } = v.state.selection
  v.dispatch(v.state.tr.removeMark(from, to, type)); return true
}

def('clear_format', 'ניקוי עיצוב (תווים ופסקה)', 'תווים', () => {
  const v = V(); const { state } = v; const { from, to } = state.selection
  let tr = state.tr
  for (const m of Object.values(schema.marks)) if (m.name !== 'anchor') tr = tr.removeMark(from, to, m)
  tr = resetLocalTr(tr, from, to)
  v.dispatch(tr); return true
}, { key: 'Mod-Space', icon: '⌫ע' })

def('clear_local', 'איפוס חריגה מקומית בפסקה', 'פסקה', () => {
  const v = V(); const { from, to } = v.state.selection
  v.dispatch(resetLocalTr(v.state.tr, from, to)); return true
}, { icon: '↺¶' })

const LOCAL_KEYS = ['align', 'lastCenter', 'indent2', 'lead', 'leadEnd', 'dropcap', 'indent', 'firstIndent', 'spaceBefore', 'spaceAfter', 'lineHeight', 'lineExact', 'font', 'size']
function resetLocalTr(tr, from, to) {
  tr.doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) {
      const a = { ...node.attrs }
      for (const k of LOCAL_KEYS) if (k in a) a[k] = null
      tr.setNodeMarkup(pos, null, a)
      return false
    }
    return true
  })
  return tr
}

// ----- מאפייני פסקה -----
export function eachTextblock(state, f) {
  const { from, to } = state.selection
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === 'note') return false
    if (node.isTextblock) { f(node, pos); return false }
    return true
  })
}
export function setParaAttrs(attrs, toggle = false) {
  const v = app.view
  const state = v.state
  const tr = state.tr
  let any = false
  eachTextblock(state, (node, pos) => {
    const a = { ...node.attrs }
    for (const [k, val] of Object.entries(attrs)) {
      if (!(k in a)) continue
      a[k] = toggle && effective(node, k) === val ? (val === true ? false : null) : val
    }
    tr.setNodeMarkup(pos, null, a); any = true
  })
  if (any) v.dispatch(tr)
  v.focus()
  return any
}
// ערך אפקטיבי של מאפיין (מקומי או מהסגנון)
export function effective(node, key) {
  if (node.attrs[key] != null) return node.attrs[key]
  const meta = app.meta
  if (node.type.name === 'paragraph') {
    const st = meta.styles.para[node.attrs.style || meta.settings.defaultStyle || 'body'] || meta.styles.para.body
    return st[key] != null ? st[key] : null
  }
  if (node.type.name === 'heading') {
    const st = meta.styles.heading[node.attrs.level] || {}
    if (key === 'align') return st.align
    if (key === 'deco') return node.attrs.deco || st.deco
  }
  return null
}
function curBlock() {
  const $f = app.view.state.selection.$from
  for (let d = $f.depth; d >= 0; d--) if ($f.node(d).isTextblock) return $f.node(d)
  return null
}

for (const [al, name, key, icon] of [['right', 'יישור לימין', 'Mod-r', '⇥'], ['center', 'מרכוז', 'Mod-e', '≡'], ['left', 'יישור לשמאל', 'Mod-l', '⇤'], ['justify', 'יישור לשני הצדדים', 'Mod-j', '☰']]) {
  def('align_' + al, name, 'פסקה', () => setParaAttrs({ align: al }), { key, icon, active: () => { const b = curBlock(); return b && effective(b, 'align') === al } })
}
def('last_center', 'שורה אחרונה במרכז', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ lastCenter: !(b && effective(b, 'lastCenter')) }) }, { key: 'Mod-Shift-e', icon: '⏚', active: () => { const b = curBlock(); return !!(b && effective(b, 'lastCenter')) } })
def('indent2', 'הזחת שורה שנייה עד המילה השנייה', 'פסקה', () => { const b = curBlock(); const on = !(b && effective(b, 'indent2')); return setParaAttrs(on ? { indent2: true, firstIndent: 0 } : { indent2: false }) }, { key: 'Mod-Shift-i', icon: '⤷', active: () => { const b = curBlock(); return !!(b && effective(b, 'indent2')) } })
def('lead_more', 'דיבור המתחיל: מילה נוספת', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ lead: Math.min(12, ((b && effective(b, 'lead')) || 0) + 1) }) }, { key: 'Alt-]', icon: 'ד״ה+' })
def('lead_less', 'דיבור המתחיל: מילה אחת פחות', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ lead: Math.max(0, ((b && effective(b, 'lead')) || 0) - 1) }) }, { key: 'Alt-[', icon: 'ד״ה−' })
def('lead_until', 'דיבור המתחיל עד הנקודה', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ leadEnd: b && b.attrs.leadEnd ? null : '.' }) }, { icon: 'ד״ה.' })
def('dropcap', 'אות פתיחה מוגדלת', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ dropcap: !(b && b.attrs.dropcap) }) }, { icon: 'א̲' })
def('indent_more', 'הגדלת הזחה', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ indent: ((b && b.attrs.indent) || 0) + 1.5 }) }, { key: 'Mod-]', icon: '→¶' })
def('indent_less', 'הקטנת הזחה', 'פסקה', () => { const b = curBlock(); const n = ((b && b.attrs.indent) || 0) - 1.5; return setParaAttrs({ indent: n > 0 ? n : null }) }, { key: 'Mod-[', icon: '¶←' })
def('keep_next', 'שמור עם הפסקה הבאה', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ keepNext: !(b && b.attrs.keepNext) }) }, { icon: '⇣¶' })
for (const [lh, name] of [[1.2, 'ריווח צפוף'], [1.55, 'ריווח רגיל'], [1.9, 'ריווח רחב'], [2.3, 'ריווח כפול']]) {
  def('lh_' + String(lh).replace('.', '_'), name, 'פסקה', () => setParaAttrs({ lineHeight: lh }), { icon: '↕' + lh })
}

// ----- 2.6: עיצוב בסיסי כמו ב־Word -----
// ריווח שורות בערכים של Word: "יחיד" = 1.2 מגודל הגופן (כמו בייצוא ל־Word, w:line = מכפיל × 200)
export const WORD_SPACING = [[1, 'יחיד (1.0)'], [1.15, '1.15'], [1.5, '1.5'], [2, 'כפול (2.0)'], [2.5, '2.5'], [3, '3.0']]
export const wordToLh = w => Math.round(w * 1.2 * 1000) / 1000
export const lhToWord = lh => Math.round(lh / 1.2 * 100) / 100
for (const [w, name] of WORD_SPACING) {
  const lh = wordToLh(w)
  def('ls_' + String(w).replace('.', '_'), 'ריווח שורות ' + name, 'פסקה', () => setParaAttrs({ lineHeight: lh, lineExact: null }), {
    icon: '↕', active: () => { const b = curBlock(); return !!b && !b.attrs.lineExact && Math.abs((effective(b, 'lineHeight') || effLh(b)) - lh) < 0.01 },
  })
}
function effLh(b) {
  if (b.type.name !== 'paragraph') return 0
  const st = app.meta.styles.para[b.attrs.style || app.meta.settings.defaultStyle || 'body'] || app.meta.styles.para.body
  return st.lh || 0
}
def('ls_style', 'ריווח שורות לפי הסגנון', 'פסקה', () => setParaAttrs({ lineHeight: null, lineExact: null }), { icon: '↕' })
def('ls_options', 'אפשרויות ריווח שורות ופסקה…', 'פסקה', () => app.ui.paraDialog(), { icon: '↕¶' })
// רווח לפני/אחרי פסקה – הוספה או הסרה (כמו "הוסף רווח לפני פסקה" ב־Word)
const SPACE_STEP = 6
function spaceOf(b, k) { return effective(b, k) || 0 }
def('space_before', 'הוספת רווח לפני הפסקה / הסרתו', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ spaceBefore: b && spaceOf(b, 'spaceBefore') > 0 ? 0 : SPACE_STEP }) }, {
  icon: '⇡¶', active: () => { const b = curBlock(); return !!b && spaceOf(b, 'spaceBefore') > 0 },
})
def('space_after', 'הוספת רווח אחרי הפסקה / הסרתו', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ spaceAfter: b && spaceOf(b, 'spaceAfter') > 0 ? 0 : SPACE_STEP }) }, {
  icon: '⇣¶', active: () => { const b = curBlock(); return !!b && spaceOf(b, 'spaceAfter') > 0 },
})
def('space_none', 'ללא רווח בין הפסקאות', 'פסקה', () => setParaAttrs({ spaceBefore: 0, spaceAfter: 0 }), { icon: '¶' })
// 2.14: ארבע צורות ההזחה המיוחדת שוללות זו את זו (כמו "מיוחדת" ב־Word)
def('indent_none', 'ללא הזחה מיוחדת', 'פסקה', () => setParaAttrs({ firstIndent: 0, indent2: false }), { icon: '¶', active: () => { const b = curBlock(); return !!b && !effective(b, 'indent2') && !(b.attrs.firstIndent ?? effective(b, 'firstIndent')) } })
def('first_indent', 'הזחת שורה ראשונה (מתחלף)', 'פסקה', () => { const b = curBlock(); return setParaAttrs({ firstIndent: b && b.attrs.firstIndent > 0 ? null : 1.5, indent2: false }) }, {
  icon: '⇤¹', active: () => { const b = curBlock(); return !!b && b.attrs.firstIndent > 0 },
})
def('hanging_indent', 'הזחה תלויה (מתחלף)', 'פסקה', () => { const b = curBlock(); const on = b && b.attrs.firstIndent < 0; return setParaAttrs(on ? { firstIndent: null, indent: null } : { firstIndent: -1.5, indent2: false, indent: Math.max(1.5, (b && b.attrs.indent) || 0) }) }, {
  icon: '⇤²', active: () => { const b = curBlock(); return !!b && b.attrs.firstIndent < 0 },
})

// הגדלה והקטנה של הגופן בשלבים (Ctrl+Shift+> / <)
export const FONT_STEPS = [7, 8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 72]
function curFontSize(state) {
  const { $from } = state.selection
  const marks = state.selection.empty ? (state.storedMarks || $from.marks()) : $from.marks()
  const m = marks.find(x => x.type === M.size)
  if (m) return m.attrs.pt
  for (let d = $from.depth; d >= 0; d--) {
    const n = $from.node(d)
    if (!n.isTextblock) continue
    if (n.attrs.size) return n.attrs.size
    if (n.type.name === 'heading') return (app.meta.styles.heading[n.attrs.level] || {}).size || 13
    if (app.activeInner) return (app.meta.styles.para.note || {}).size || 10.5
    return (app.meta.styles.para[n.attrs.style || app.meta.settings.defaultStyle || 'body'] || app.meta.styles.para.body).size || 13
  }
  return 13
}
function stepFont(dir) {
  const v = V(); const cur = curFontSize(v.state)
  const next = dir > 0 ? (FONT_STEPS.find(z => z > cur + 0.01) || cur) : ([...FONT_STEPS].reverse().find(z => z < cur - 0.01) || cur)
  setMarkAttr(M.size, { pt: next })
  app.toast?.('גודל ' + next)
  return true
}
def('font_grow', 'הגדלת הגופן', 'תווים', () => stepFont(1), { key: 'Mod-Shift-.', icon: 'א<sup>+</sup>' })
def('font_shrink', 'הקטנת הגופן', 'תווים', () => stepFont(-1), { key: 'Mod-Shift-,', icon: 'א<sup>−</sup>' })

// מברשת עיצוב: מעתיקה את עיצוב התווים והפסקה ומחילה על הבחירה הבאה
export const painter = { fmt: null, sticky: false }
const PAINT_PARA = ['style', 'align', 'lastCenter', 'indent2', 'lead', 'leadEnd', 'indent', 'firstIndent', 'spaceBefore', 'spaceAfter', 'lineHeight', 'lineExact', 'font', 'size', 'dir']
export function copyFormat() {
  const v = V(); const { state } = v; const { $from } = state.selection
  const marks = (state.selection.empty ? (state.storedMarks || $from.marks()) : $from.marks()).filter(m => m.type.name !== 'anchor' && m.type.name !== 'link')
  let para = null
  for (let d = $from.depth; d >= 0; d--) { const n = $from.node(d); if (n.isTextblock) { para = n.type.name === 'paragraph' ? Object.fromEntries(PAINT_PARA.map(k => [k, n.attrs[k]])) : null; break } }
  painter.fmt = { marks, para }
  return painter.fmt
}
export function pasteFormat() {
  if (!painter.fmt) { app.toast('אין עיצוב מועתק. סמנו טקסט מעוצב ולחצו על מברשת העיצוב (Ctrl+Shift+C)'); return false }
  const v = V(); const { state } = v; const { from, to, empty } = state.selection
  let tr = state.tr
  if (!empty) {
    for (const m of Object.values(M)) if (m.name !== 'anchor' && m.name !== 'link') tr = tr.removeMark(from, to, m)
    for (const m of painter.fmt.marks) tr = tr.addMark(from, to, m)
  } else tr = tr.setStoredMarks(painter.fmt.marks)
  // עיצוב הפסקה מועבר כשמסמנים פסקה שלמה או לוחצים בתוכה בלי בחירה
  if (painter.fmt.para && v === app.view) {
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === 'note') return false
      if (!node.isTextblock) return true
      const whole = empty || (from <= pos + 1 && to >= pos + node.nodeSize - 1)
      if (whole && node.type.name === 'paragraph') tr = tr.setNodeMarkup(pos, null, { ...node.attrs, ...painter.fmt.para })
      return false
    })
  }
  v.dispatch(tr); v.focus()
  return true
}
def('format_painter', 'מברשת עיצוב (העתקת עיצוב לטקסט אחר)', 'תווים', () => {
  if (app.painterOn) { app.painterOn = false; document.body.classList.remove('painter-on'); app.emit('selection'); return true }
  copyFormat(); app.painterOn = true; document.body.classList.add('painter-on')
  app.toast('מברשת עיצוב: סמנו את הטקסט שיקבל את העיצוב (Esc לביטול)')
  app.emit('selection'); return true
}, { icon: '🖌', active: () => !!app.painterOn })
def('format_copy', 'העתקת עיצוב', 'תווים', () => { copyFormat(); app.toast('העיצוב הועתק. Ctrl+Shift+V מחיל אותו על הבחירה'); return true }, { key: 'Mod-Shift-c', icon: '🖌' })
def('format_paste', 'הדבקת עיצוב', 'תווים', () => pasteFormat(), { key: 'Mod-Shift-v', icon: '🖌' })

// צורת המפרשים: רציף / בשורה, עם ציון או רק דיבור המתחיל
def('notes_form', 'צורת המפרשים (רציף, ללא ציון, דיבור המתחיל)', 'ביאורים', () => app.ui.notesForm(), { icon: '☷', short: 'צורת המפרשים' })

// ריווח הספר: ערכות מוכנות לכל החיבור
for (const [id, v] of Object.entries(BOOK_SPACING)) def('book_spacing_' + id, 'ריווח הספר: ' + v.name, 'פריסה', () => { applyBookSpacing(app.meta, id); app.metaChanged(); app.toast('ריווח הספר: ' + v.name + ' (הסגנונות והמדורים עודכנו; ניתן לביטול)'); return true }, { icon: '↕' })

// סימני עיצוב (¶) בעורך
def('show_marks', 'הצגת סימני עיצוב (¶)', 'תצוגה', () => {
  app.prefs.showMarks = !app.prefs.showMarks; app.savePrefs()
  document.body.classList.toggle('show-marks', !!app.prefs.showMarks); return true
}, { icon: '¶', active: () => !!app.prefs?.showMarks })

// ----- סגנונות פסקה וכותרות -----
export function setStyle(styleId) {
  // 2.12: במסמך Word, "כותרת N" = סגנון הכותרת של המסמך (כמו ב־Word), כדי שיישמר נכון בקובץ
  if (app.meta?.word && /^h[1-4]$/.test(styleId)) styleId = wordHeadingStyle(+styleId[1]) || styleId
  const v = app.view
  const { state } = v
  const tr = state.tr
  eachTextblock(state, (node, pos) => {
    if (/^h[1-4]$/.test(styleId)) {
      const level = +styleId[1]
      tr.setNodeMarkup(pos, schema.nodes.heading, { ...pickAttrs(node.attrs, schema.nodes.heading), level, style: null, deco: null })
    } else {
      tr.setNodeMarkup(pos, schema.nodes.paragraph, { ...pickAttrs(node.attrs, schema.nodes.paragraph), style: styleId === 'body' ? null : styleId })
    }
  })
  v.dispatch(tr)
  v.focus()
  return true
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
def('style_new', 'סגנון חדש מהפסקה (שם, והעיצוב נלקח מהפסקה)', 'סגנונות', () => { newStyleFromPara(); return true }, { icon: '＋ס', short: 'סגנון חדש' })
for (const l of [1, 2, 3, 4]) def('h' + l, 'כותרת ' + ['ראשית', 'משנה', 'סעיף', 'קטנה'][l - 1] + ' (רמה ' + l + ')', 'כותרות', () => setStyle('h' + l), { key: 'Alt-' + l, icon: 'כ' + l })

export function setHeadingDeco(deco) {
  const v = app.view; const tr = v.state.tr; let any = false
  eachTextblock(v.state, (node, pos) => { if (node.type.name === 'heading') { tr.setNodeMarkup(pos, null, { ...node.attrs, deco }); any = true } })
  if (any) v.dispatch(tr); else app.toast('הצב את הסמן בכותרת')
  v.focus(); return any
}
def('heading_nonum', 'כותרת ללא מספור (החלפה)', 'כותרות', () => {
  const v = app.view; const tr = v.state.tr
  eachTextblock(v.state, (node, pos) => { if (node.type.name === 'heading') tr.setNodeMarkup(pos, null, { ...node.attrs, numbered: node.attrs.numbered === false }) })
  v.dispatch(tr); return true
}, { icon: '#̸' })

// ----- רשימות -----
const inList = state => { const $f = state.selection.$from; for (let d = $f.depth; d > 0; d--) if ($f.node(d).type.name === 'list_item') return true; return false }
def('list_bullet', 'רשימת תבליטים', 'רשימות', () => app.meta?.word ? wordToggleList('bullet') : toggleList(schema.nodes.bullet_list, {}), { key: 'Mod-Shift-8', icon: '•≡' })
def('list_heb', 'רשימה באותיות עבריות', 'רשימות', () => app.meta?.word ? wordToggleList('heb') : toggleList(schema.nodes.ordered_list, { kind: 'heb' }), { key: 'Mod-Shift-7', icon: 'א.≡' })
def('list_num', 'רשימה ממוספרת', 'רשימות', () => app.meta?.word ? wordToggleList('decimal') : toggleList(schema.nodes.ordered_list, { kind: 'decimal' }), { icon: '1.≡' })
def('list_hebg', 'רשימה א׳ ב׳ ג׳', 'רשימות', () => app.meta?.word ? wordToggleList('hebg') : toggleList(schema.nodes.ordered_list, { kind: 'heb-g' }), { icon: 'א׳≡' })
def('list_restart', 'התחלת מספור מחדש / המשך רשימה קודמת', 'רשימות', () => {
  if (app.meta?.word) return wordRestart()
  const v = app.view; const $f = v.state.selection.$from
  for (let d = $f.depth; d > 0; d--) {
    const n = $f.node(d)
    if (n.type.name === 'ordered_list') { v.dispatch(v.state.tr.setNodeMarkup($f.before(d), null, { ...n.attrs, cont: !n.attrs.cont })); app.toast(n.attrs.cont ? 'המספור מתחיל מחדש' : 'המספור ממשיך מהרשימה הקודמת'); return true }
  }
  return false
}, { icon: '↻1' })
def('list_sink', 'הורדת רמה ברשימה', 'רשימות', () => app.meta?.word ? wordLevel(1) : run(sinkListItem(schema.nodes.list_item))(), { icon: '→•' })
def('list_lift', 'העלאת רמה ברשימה', 'רשימות', () => app.meta?.word ? wordLevel(-1) : run(liftListItem(schema.nodes.list_item))(), { icon: '•←' })
function toggleList(type, attrs) {
  const v = app.view
  const $f = v.state.selection.$from
  for (let d = $f.depth; d > 0; d--) {
    const n = $f.node(d)
    if (n.type === schema.nodes.ordered_list || n.type === schema.nodes.bullet_list) {
      if (n.type === type && (!attrs.kind || n.attrs.kind === attrs.kind)) return liftListItem(schema.nodes.list_item)(v.state, v.dispatch)
      v.dispatch(v.state.tr.setNodeMarkup($f.before(d), type, { ...n.attrs, ...attrs }))
      return true
    }
  }
  const r = wrapInList(type, attrs)(v.state, v.dispatch)
  v.focus(); return r
}

// ----- הוספה -----
function insertBlock(node) {
  const v = app.view
  const { state } = v
  const $t = state.selection.$to
  let pos = $t.after(1)
  const tr = state.tr.insert(pos, node)
  if (node.isAtom) {
    const after = pos + node.nodeSize
    if (after >= tr.doc.content.size || !tr.doc.resolve(after).nodeAfter || !tr.doc.resolve(after).nodeAfter.isTextblock) tr.insert(after, schema.nodes.paragraph.create())
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(after + 1, tr.doc.content.size))))
  }
  v.dispatch(tr.scrollIntoView()); v.focus()
  return true
}
def('page_break', 'מעבר עמוד', 'הוספה', () => insertBlock(schema.nodes.page_break.create({ id: newId() })), { key: 'Mod-Enter', icon: '⤓עמ׳' })
def('hard_break', 'שורה חדשה בתוך הפסקה', 'הוספה', () => { const v = V(); v.dispatch(v.state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView()); return true }, { icon: '↵' })
for (const [k, n] of [['ornament', 'מפריד מעוטר ❦'], ['stars', 'מפריד כוכבים ✻ ✻ ✻'], ['line', 'קו מפריד'], ['double', 'קו כפול']]) {
  def('divider_' + k, n, 'הוספה', () => insertBlock(schema.nodes.divider.create({ id: newId(), kind: k })), { icon: k === 'ornament' ? '❦' : k === 'stars' ? '✻✻' : k === 'line' ? '—' : '═' })
}
// 3.1: חמשת המראות מ־2.5 + כיתוב במרכז
for (const [k, n, ic] of [['diamond', 'מעוין וקו דק', '─◆─'], ['leaves', 'עלי דפוס', '❧'], ['pearls', 'שרשרת פנינים', '•••'], ['label', 'תווית ממוסגרת', '▭'], ['bars', 'פסים כפולים', '═✧═']]) {
  def('divider_' + k, 'מפריד ' + n, 'הוספה', () => insertBlock(schema.nodes.divider.create({ id: newId(), kind: k })), { icon: ic })
}
def('divider_caption', 'מפריד עם כיתוב…', 'הוספה', () => { import('./ui/dividerdlg.js').then(m => m.dividerDialog(null)); return true }, { icon: '─א─' })
def('divider_edit', 'עריכת המפריד (כיתוב ומראה)', 'הוספה', () => {
  const v = V(), sel = v.state.selection, n = sel.node
  if (!n || n.type.name !== 'divider') { app.toast('בחרו מפריד (לחיצה עליו), או לחצו עליו לחיצה כפולה'); return false }
  import('./ui/dividerdlg.js').then(m => m.dividerDialog(sel.from)); return true
}, { icon: '✎' })
def('toc', 'תוכן עניינים', 'הוספה', () => insertBlock(schema.nodes.toc.create({ id: newId() })), { icon: '☷' })
def('table', 'טבלה', 'הוספה', () => {
  const cell = () => schema.nodes.table_cell.create(null, schema.nodes.paragraph.create())
  const row = () => schema.nodes.table_row.create(null, [cell(), cell(), cell()])
  return insertBlock(schema.nodes.table.create(null, [row(), row(), row()]))
}, { icon: '▦' })
def('table_row', 'טבלה: הוספת שורה', 'טבלה', run(addRowAfter), { icon: '▦+ש' })
def('table_col', 'טבלה: הוספת עמודה', 'טבלה', run(addColumnAfter), { icon: '▦+ע' })
def('table_delrow', 'טבלה: מחיקת שורה', 'טבלה', run(deleteRow), { icon: '▦−ש' })
def('table_delcol', 'טבלה: מחיקת עמודה', 'טבלה', run(deleteColumn), { icon: '▦−ע' })
def('table_merge', 'טבלה: מיזוג תאים', 'טבלה', run(mergeCells), { icon: '▦⊔' })
def('table_split', 'טבלה: פיצול תא', 'טבלה', run(splitCell), { icon: '▦⊓' })
def('table_delete', 'טבלה: מחיקת הטבלה', 'טבלה', run(deleteTable), { icon: '▦✕' })
def('image', 'תמונה', 'הוספה', () => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true
  inp.onchange = () => { if (inp.files.length) import('./editor/imageview.js').then(m => m.ImageView.insertFiles(app.view, inp.files)) }
  inp.click(); return true
}, { icon: '🖼' })
// תמונה מסומנת (מ־2.2)
const withImage = f => () => import('./editor/imageview.js').then(m => { const s = m.ImageView.selected(); if (!s) { app.toast('סמנו תמונה (לחיצה עליה)'); return } f(m, s) })
def('image_props', 'מאפייני תמונה', 'הוספה', withImage((m, s) => import('./ui/imagedlg.js').then(d => d.ImageDialog.open(app.view, s.pos))), { icon: '🖼⚙' })
def('image_crop', 'חיתוך תמונה', 'הוספה', withImage((m, s) => import('./ui/imagedlg.js').then(d => d.ImageDialog.open(app.view, s.pos, 'crop'))), { icon: '✂' })
def('image_caption', 'כיתוב לתמונה', 'הוספה', withImage((m, s) => m.ImageView.caption(app.view, s.pos)), { icon: '🖼א' })
def('image_wrap', 'עטיפת טקסט סביב התמונה', 'הוספה', withImage((m, s) => m.ImageView.setAttrs(app.view, s.pos, { wrap: s.node.attrs.wrap === 'around' ? 'none' : 'around', align: s.node.attrs.align === 'center' ? 'right' : s.node.attrs.align })), { icon: '▤' })
for (const [k, n] of [['para', 'עם הפסקה'], ['top', 'בראש העמוד'], ['bottom', 'בתחתית העמוד']]) def('image_anchor_' + k, 'עיגון תמונה: ' + n, 'הוספה', withImage((m, s) => m.ImageView.setAttrs(app.view, s.pos, { anchor: k })), { icon: k === 'para' ? '¶' : k === 'top' ? '⤒' : '⤓' })
// דף שער (מ־2.2); תבניות שער (מ־2.3): פשוט, מסגרת קלאסית, שער גמרא, שער מלא. כשהסמן בתוך שער – מחליפים את צורתו
export const TITLE_LOOKS = [['plain', 'שער פשוט', '📖'], ['frame', 'שער במסגרת קלאסית', '🖼'], ['gate', 'שער גמרא (עמודים וקשת)', '⛩'], ['full', 'שער מלא: מחבר, הסכמות ושנה', '📜']]
function titlePage(look) {
  const v = app.view, $p = v.state.selection.$from
  for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.name === 'title_page') {
    v.dispatch(v.state.tr.setNodeMarkup($p.before(d), null, { ...$p.node(d).attrs, look })); v.focus(); app.toast('צורת השער: ' + TITLE_LOOKS.find(x => x[0] === look)[1]); return true
  }
  const P = (text, size, extra = {}) => schema.nodes.paragraph.create({ id: newId(), align: 'center', size, ...extra }, text ? schema.text(text) : null)
  const t = app.meta?.title && app.meta.title !== 'חיבור חדש' ? app.meta.title : 'שם הספר'
  const content = {
    plain: () => [P(t, 36, { spaceAfter: 18 }), P('על ענייני…', 16, { spaceAfter: 36 }), P('חובר על ידי', 13), P('שם המחבר', 18, { spaceAfter: 48 }), P('מקום · שנת תשפ״ז', 13)],
    frame: () => [P('ספר', 15, { spaceAfter: 4 }), P(t, 38, { spaceAfter: 14 }), P('❦', 16, { spaceAfter: 14 }), P('על ענייני…', 16, { spaceAfter: 30 }), P('חוברו ונערכו בעזה״י', 13), P('על ידי', 13), P('שם המחבר', 18, { spaceAfter: 40 }), P('מקום', 13), P('שנת תשפ״ז לפ״ק', 13)],
    gate: () => [P('ספר', 16, { spaceAfter: 2 }), P(t, 40, { spaceAfter: 12 }), P('על ענייני…', 15, { spaceAfter: 10 }), P('עם פירושים וחידושים', 13, { spaceAfter: 26 }), P('חוברו על ידי', 12), P('שם המחבר', 17, { spaceAfter: 30 }), P('נדפס בשנת', 12), P('תשפ״ז לפ״ק', 14)],
    full: () => [P('ספר', 15), P(t, 38, { spaceAfter: 10 }), P('והוא חיבור על…', 15, { spaceAfter: 6 }), P('בו יבוארו…', 13, { spaceAfter: 18 }), P('❦  ❦  ❦', 13, { spaceAfter: 18 }), P('חוברו ונערכו בעזה״י על ידי', 13), P('שם המחבר', 19, { spaceAfter: 6 }), P('בן לאאמו״ר…', 12, { spaceAfter: 20 }), P('ונלוו אליו הסכמות גדולי ישראל שליט״א', 13, { spaceAfter: 30 }), P('יוצא לאור על ידי…', 12), P('מקום · שנת תשפ״ז לפ״ק', 13)],
  }[look]()
  const node = schema.nodes.title_page.create({ id: newId(), look }, content)
  const pos = $p.depth === 0 ? $p.pos : $p.before(1)
  const tr = v.state.tr.insert(pos, node)
  const first = look === 'plain' ? 0 : 1, at = pos + 1 + [...Array(first).keys()].reduce((a, i) => a + node.child(i).nodeSize, 0)
  tr.setSelection(TextSelection.create(tr.doc, at + 1, at + 1 + node.child(first).content.size))
  v.dispatch(tr.scrollIntoView()); v.focus(); return true
}
def('title_page', 'דף שער', 'הוספה', () => titlePage('plain'), { icon: '📖' })
for (const [k, n, ic] of TITLE_LOOKS) def('title_page_' + k, n, 'הוספה', () => titlePage(k), { icon: ic, desc: 'מוסיף דף שער בצורה זו. כשהסמן בתוך דף שער קיים – מחליף את צורתו בלי לגעת בטקסט' })
// ליטוש עמוד (מ־2.2)
const PL = f => () => import('./ui/pages/polish.js').then(m => f(m.Polish))
const plActive = k => st => { const $f = st.selection.$from; return $f.depth >= 1 && !!$f.node(1).attrs[k] }
def('pl_break', 'התחלה בעמוד חדש', 'ליטוש', PL(P => P.toggle('breakBefore', 'page')), { icon: '⤒', active: st => { const $f = st.selection.$from; return $f.depth >= 1 && $f.node(1).attrs.breakBefore === 'page' } })
def('pl_keep', 'לא לפצל את הפסקה בין עמודים', 'ליטוש', PL(P => P.toggle('keepTogether', true)), { icon: '⊟', active: plActive('keepTogether') })
def('pl_keepnext', 'צמודה לפסקה הבאה', 'ליטוש', PL(P => P.toggle('keepNext', true)), { icon: '⇣', active: plActive('keepNext') })
def('pl_nudge', 'העברת שורה לעמוד הבא', 'ליטוש', PL(P => P.nudge(1)), { icon: '↧', active: plActive('nudge') })
def('pl_unnudge', 'החזרת שורה לעמוד', 'ליטוש', PL(P => P.nudge(-1)), { icon: '↥' })
def('pl_tighter', 'צמצום אותיות', 'ליטוש', PL(P => P.track(-3)), { icon: '→←', active: st => { const $f = st.selection.$from; return $f.depth >= 1 && $f.node(1).attrs.track < 0 } })
def('pl_looser', 'ריווח אותיות', 'ליטוש', PL(P => P.track(3)), { icon: '←→', active: st => { const $f = st.selection.$from; return $f.depth >= 1 && $f.node(1).attrs.track > 0 } })
def('pl_track0', 'ריווח רגיל', 'ליטוש', PL(P => P.track(0)), { icon: '↔' })
def('pl_fit_less', 'צמצום עד חיסכון שורה', 'ליטוש', PL(P => P.fit(-1)), { icon: '⇥⇤' })
def('pl_fit_more', 'ריווח עד שורה נוספת', 'ליטוש', PL(P => P.fit(1)), { icon: '⇤⇥' })
def('pl_lock', 'נעילת העמוד', 'ליטוש', PL(P => P.lockPage()), { icon: '🔒' })
def('pl_unlock', 'שחרור כל הנעילות', 'ליטוש', PL(P => P.unlockAll()), { icon: '🔓' })
def('pl_clear', 'ניקוי הליטוש מהפסקה', 'ליטוש', PL(P => P.clear(false)), { icon: '⌫' })
def('pl_clear_all', 'ניקוי הליטוש מכל החיבור', 'ליטוש', PL(P => P.clear(true)), { icon: '⌫⌫' })
def('fill_page', 'מילוי עמודים (בלי רווח בין הגוף לביאורים)', 'ליטוש', () => { app.meta.layout.fillPage = app.meta.layout.fillPage === false; app.metaChanged(); app.toast(app.meta.layout.fillPage === false ? 'מילוי עמודים כבוי' : 'מילוי עמודים פועל'); return true }, { icon: '▤', active: () => app.meta?.layout.fillPage !== false })
// מ־2.3: צורת העריכה האחידה של כל הביאורים (חוץ ממערכת שנבחרה לה צורה משלה)
for (const [k, n, ic] of [['line', 'עריכת ביאורים: שורה מתחת לשורה', '⤓'], ['paragraph', 'עריכת ביאורים: מתחת לפסקה', '¶'], ['inline', 'עריכת ביאורים: מסגרת בתוך הטקסט', '▭'], ['popup', 'עריכת ביאורים: חלון צף', '◳'], ['panel', 'עריכת ביאורים: חלונית תחתונה', '▁']])
  def('note_edit_' + k, n, 'הערות', () => { app.meta.settings.noteEdit = k; app.metaChanged(); app.view.dispatch(app.view.state.tr); app.toast(n.replace('עריכת ביאורים: ', 'הביאורים נכתבים עכשיו: ')); return true }, { icon: ic, active: () => (app.meta?.settings.noteEdit || 'line') === k, desc: 'כל סוגי הביאורים נפתחים לכתיבה בצורה הזו (הערות שוליים וכותרות צד נשארות בחלון צף). המיקום בעמוד המודפס לא משתנה' })
def('print_press', 'הפקה לדפוס (PDF)', 'קובץ', () => app.meta?.leaflet ? app.ui.print() : import('./ui/pages/press.js').then(m => m.PressDialog.open()), { icon: '🖶' })
def('tab', 'טאב', 'הוספה', () => { const v = V(); v.dispatch(v.state.tr.insertText('\t')); return true }, { icon: '⇥' })

// ----- הערות -----
def('note_next', 'ביאור הבא', 'הערות', () => gotoNote(1), { key: 'Alt-PageDown', icon: '▼ב' })
def('note_prev', 'ביאור קודם', 'הערות', () => gotoNote(-1), { key: 'Alt-PageUp', icon: '▲ב' })
def('note_next_same', 'ביאור הבא מאותה מערכת', 'הערות', () => gotoNote(1, app.activeInner ? app.activeInner.node.attrs.sys : (app.lastSys || 's1')), { key: 'Alt-Shift-PageDown', icon: '▼=' })
def('note_prev_same', 'ביאור קודם מאותה מערכת', 'הערות', () => gotoNote(-1, app.activeInner ? app.activeInner.node.attrs.sys : (app.lastSys || 's1')), { key: 'Alt-Shift-PageUp', icon: '▲=' })
def('note_close', 'חזרה מהביאור לטקסט', 'הערות', () => { if (app.activeInner) { closeNote(app.activeInner); return true } return false }, { icon: '↩' })
def('note_delete', 'מחיקת הביאור הפתוח (ניתן לביטול)', 'הערות', () => {
  const nv = app.activeInner
  if (!nv) { app.toast('פתח ביאור כדי למחוק אותו'); return false }
  const id = nv.node.attrs.id, outer = nv.outerView
  closeNote(nv)
  import('./editor/notes.js').then(m => m.deleteNote(outer, id))
  return true
}, { icon: '🗑ב' })

// ----- עריכה -----
def('undo', 'ביטול', 'עריכה', () => undo(app.view.state, app.view.dispatch), { key: 'Mod-z', icon: '↶' })
def('redo', 'ביצוע מחדש', 'עריכה', () => redo(app.view.state, app.view.dispatch), { key: 'Mod-y', icon: '↷' })
def('cut', 'גזירה', 'עריכה', () => { V().focus(); return document.execCommand('cut') }, { icon: '✂' })
def('copy', 'העתקה', 'עריכה', () => { V().focus(); return document.execCommand('copy') }, { icon: '⎘' })
def('paste', 'הדבקה', 'עריכה', async () => {
  V().focus()
  if (!document.execCommand('paste')) {
    try { const t = await navigator.clipboard.readText(); const v = V(); v.dispatch(v.state.tr.insertText(t)) } catch (e) { app.toast('הדבקה מהתפריט חסומה בדפדפן – השתמש ב-Ctrl+V') }
  }
  return true
}, { icon: '📋' })
def('select_all', 'בחירת הכול', 'עריכה', run(pmSelectAll), { icon: '⬚' })
def('move_up', 'העברת פסקה למעלה (עם הערותיה)', 'עריכה', () => moveBlock(-1), { key: 'Alt-ArrowUp', icon: '⇡¶' })
def('move_down', 'העברת פסקה למטה (עם הערותיה)', 'עריכה', () => moveBlock(1), { key: 'Alt-ArrowDown', icon: '⇣¶' })
function moveBlock(dir) {
  const v = app.view
  const { state } = v
  const $f = state.selection.$from
  if ($f.depth < 1) return false
  const idx = $f.index(0)
  const doc = state.doc
  const other = idx + dir
  if (other < 0 || other >= doc.childCount) return true
  const start = $f.before(1), node = doc.child(idx)
  const off = state.selection.from - start
  let tr = state.tr.delete(start, start + node.nodeSize)
  let insertAt
  if (dir < 0) { insertAt = start - doc.child(other).nodeSize }
  else { insertAt = start + doc.child(other).nodeSize }
  tr = tr.insert(insertAt, node)
  tr.setSelection(TextSelection.near(tr.doc.resolve(insertAt + off)))
  tr.setMeta('explicitDelete', true)
  v.dispatch(tr.scrollIntoView())
  return true
}

// ----- יישום -----
def('palette', 'פלטת פקודות', 'יישום', () => app.ui.palette(), { key: 'F2', icon: '⌘' })
def('find', 'חיפוש והחלפה', 'סקירה', () => app.ui.find(false), { key: 'Mod-f', icon: '🔍', desc: 'חיפוש בחיבור; הכפתור "החלפה" בשורת החיפוש פותח את שורת ההחלפה (גם Ctrl+H)' })
def('notes_side', 'כפתורי הוספת ביאור בצד ימין של הסרגל', 'יישום', () => { app.prefs.notesSide = app.prefs.notesSide === 'right' ? 'left' : 'right'; app.savePrefs(); app.emit('ribbon'); return true }, { icon: '⇥', active: () => app.prefs.notesSide === 'right' })
def('replace', 'החלפה', 'סקירה', () => app.ui.find(true), { key: 'Mod-h', icon: '🔁' })
def('save', 'שמירה', 'קובץ', () => app.file.save(), { key: 'Mod-s', icon: '💾' })
def('save_as', 'שמירה בשם', 'קובץ', () => app.file.saveAs(), { key: 'Mod-Shift-s', icon: '💾…' })
def('close_tab', 'סגירת המסמך', 'קובץ', () => app.file.closeTab(app.tab), { key: 'Mod-w', icon: '✕' })
def('exit_app', 'יציאה מכתביא', 'קובץ', () => app.file.exitApp(), { icon: '⏻' })
def('open', 'פתיחת קובץ', 'קובץ', () => app.file.open(), { key: 'Mod-o', icon: '📂' })
def('new', 'מסמך חדש…', 'קובץ', () => app.ui.newDoc(), { key: 'Alt-n', icon: '📄', desc: 'ספר תורני, עלון או מודעה – כל אחד עם תבניות מוכנות' })
// 3.0: עלון בעימוד חופשי
{
  const L = () => app.leaflet
  const need = f => () => { if (!app.meta?.leaflet) { app.toast('הפעולה זמינה בעלון. ליצירת עלון: קובץ › מסמך חדש › עלון.'); return false } return f() }
  const sel = f => need(() => { if (!L().frame(L().sel)) { app.toast('בחרו קודם מסגרת (לחיצה עליה)'); return false } return f() })
  def('new_leaflet', 'עלון חדש…', 'עלון', () => app.ui.newDoc('leaflet'), { icon: '📰', desc: 'עלון שבת, דף מקורות, עלון מקופל או עמוד ריק' })
  def('new_ad', 'מודעה / הזמנה חדשה…', 'עלון', () => app.ui.newDoc('ad'), { icon: '✉' })
  def('ly_text', 'מסגרת טקסט', 'עלון', need(() => L().addText()), { icon: '▤', desc: 'מסגרת טקסט חדשה במרכז העמוד; הכתיבה בה עם כל כלי העורך' })
  def('ly_image', 'תמונה', 'עלון', need(() => L().addImage()), { icon: '🖼' })
  for (const [k, n, i] of [['rect', 'מלבן', '▭'], ['roundrect', 'מלבן מעוגל', '▢'], ['ellipse', 'אליפסה', '◯'], ['line', 'קו', '─']]) def('ly_' + k, 'צורה: ' + n, 'עלון', need(() => L().addShape(k)), { icon: i })
  def('ly_link', 'קישור למסגרת הבאה', 'עלון', sel(() => L().startLink()), { icon: '🔗', desc: 'הטקסט ימשיך מהמסגרת הנבחרת למסגרת שתלחצו עליה' })
  def('ly_unlink', 'ניתוק מהשרשרת', 'עלון', sel(() => L().unlink()), { icon: '⛓' })
  def('ly_wrap', 'עטיפת טקסט סביב האובייקט', 'עלון', sel(() => L().toggle('wrap')), { icon: '⤾', active: () => !!app.leaflet?.frame(app.leaflet.sel)?.wrap })
  def('ly_front', 'הבאה לחזית', 'עלון', sel(() => L().layer('front')), { icon: '⬆' })
  def('ly_back', 'שליחה לרקע', 'עלון', sel(() => L().layer('back')), { icon: '⬇' })
  def('ly_forward', 'שכבה אחת קדימה', 'עלון', sel(() => L().layer('forward')), { icon: '↑' })
  def('ly_backward', 'שכבה אחת אחורה', 'עלון', sel(() => L().layer('backward')), { icon: '↓' })
  def('ly_dup', 'שכפול מסגרת', 'עלון', sel(() => L().duplicate()), { icon: '⧉' })
  def('ly_delete', 'מחיקת מסגרת', 'עלון', sel(() => L().deleteFrame()), { icon: '🗑' })
  def('ly_lock', 'נעילת מסגרת במקומה', 'עלון', sel(() => L().toggle('lock')), { icon: '🔒', active: () => !!app.leaflet?.frame(app.leaflet.sel)?.lock })
  def('ly_rot0', 'ביטול סיבוב', 'עלון', sel(() => L().set({ rot: 0 })), { icon: '⟲' })
  def('ly_page_add', 'הוספת עמוד', 'עלון', need(() => L().addPage()), { icon: '＋' })
  def('ly_page_del', 'מחיקת העמוד', 'עלון', need(() => L().deletePage()), { icon: '−' })
  for (const k of ['A4', 'A5', 'A3', 'Letter']) def('ly_size_' + k, 'גודל עמוד ' + k, 'עלון', need(() => L().pageSize(k)), { active: () => app.meta?.leaflet?.size === k })
  def('ly_zoom_in', 'הגדלה', 'עלון', need(() => L().setZoom(L().zoom + 0.1)), { icon: '🔍+' })
  def('ly_zoom_out', 'הקטנה', 'עלון', need(() => L().setZoom(L().zoom - 0.1)), { icon: '🔍−' })
  def('ly_zoom_fit', 'התאמה לרוחב', 'עלון', need(() => L().fitWidth()), { icon: '↔' })
  def('ly_continue', 'מסגרת המשך לטקסט שלא נכנס', 'עלון', sel(() => L().autoContinue()), { icon: '⤵', desc: 'מוסיפה בעמוד הבא מסגרת זהה שהטקסט ממשיך אליה' })
  for (const [k, n, i] of [['right', 'יישור לימין', '⇥'], ['center', 'מרכוז אופקי', '↔'], ['left', 'יישור לשמאל', '⇤'], ['top', 'יישור למעלה', '⤒'], ['middle', 'מרכוז אנכי', '↕'], ['bottom', 'יישור למטה', '⤓']]) def('ly_align_' + k, n, 'עלון', sel(() => L().align(k)), { icon: i, desc: 'מסגרת אחת: ביחס לעמוד. כמה מסגרות (Shift+לחיצה): ביחס זו לזו' })
  def('ly_dist_x', 'פיזור שווה לרוחב', 'עלון', sel(() => L().distribute('x')), { icon: '⋯', desc: 'לפחות 3 מסגרות נבחרות (Shift+לחיצה)' })
  def('ly_dist_y', 'פיזור שווה לגובה', 'עלון', sel(() => L().distribute('y')), { icon: '⋮' })
  def('ly_same_w', 'אותו רוחב', 'עלון', sel(() => L().matchSize('w')), { icon: '⟷' })
  def('ly_same_h', 'אותו גובה', 'עלון', sel(() => L().matchSize('h')), { icon: '⭥' })
  def('ly_edit_done', 'סיום עריכת טקסט במסגרת', 'עלון', need(() => L().exitEdit()), { icon: '✓' })
}
def('sample', 'חיבורים לדוגמה', 'קובץ', () => app.file.openSample(), { icon: '📘' })
def('snapshot', 'שמירת נקודת שחזור (גרסה)', 'קובץ', () => app.file.snapshot(), { key: 'Mod-Alt-s', icon: '📌' })
def('layout_trial','ניסיון עימוד','פריסה',()=>app.ui.layoutTrial(),{icon:'▤'})
def('proof_review','בדיקת חיבור לפני הפקה','סקירה',()=>app.ui.proofReview(),{icon:'✓'})
def('bookmarks','סימניות בחיבור','סקירה',()=>app.ui.bookmarks(),{icon:'⌑'})
def('versions', 'היסטוריית החיבור', 'קובץ', () => app.ui.versions(), { icon: '🕘' })
def('library', 'טיוטות ומסמכים שמורים בדפדפן', 'קובץ', () => app.ui.library(), { icon: '🗄' })
def('export_html', 'ייצוא HTML', 'קובץ', () => app.file.exportAs('html'), { icon: 'HTML' })
def('export_txt', 'ייצוא טקסט', 'קובץ', () => app.file.exportAs('txt'), { icon: 'TXT' })
def('export_md', 'ייצוא Markdown', 'קובץ', () => app.file.exportAs('md'), { icon: 'MD' })
def('export_docx', 'ייצוא Word (DOCX)', 'קובץ', () => app.file.exportAs('docx'), { icon: 'DOCX' })
def('print', 'הדפסה / שמירה כ-PDF', 'קובץ', () => app.ui.print(), { key: 'Mod-p', icon: '🖨' })
def('settings', 'הגדרות', 'יישום', () => app.ui.settings(), { icon: '⚙' })
def('layout_settings', 'הגדרות עימוד ומדורים', 'פריסה', () => app.ui.settings('layout'), { icon: '▤⚙' })
def('systems_settings', 'הגדרת מערכות הערות', 'הערות', () => app.ui.settings('systems'), { icon: '❖⚙' })
def('outline', 'הצגה/הסתרה של חלונית הצד', 'תצוגה', () => app.ui.toggleOutline(), { key: 'Mod-\\', icon: '☰' })
def('view_notes', 'עריכת ביאורים בנפרד', 'תצוגה', () => app.ui.setView(app.prefs.view === 'notes' ? (app.prefs.prevView || 'write') : 'notes'), { key: 'F8', icon: '❖' })
def('view_write', 'תצוגת כתיבה', 'תצוגה', () => app.ui.setView('write'), { key: 'F5', icon: '✎' })
def('view_split', 'כתיבה לצד העימוד', 'תצוגה', () => app.ui.setView('split'), { key: 'F6', icon: '✎▯' })
def('view_pages', 'תצוגת עמודים', 'תצוגה', () => app.ui.setView('pages'), { key: 'F7', icon: '▯▯' })
// 2.8: תצוגת דפים בכתיבה (ביאורים בתחתית כל עמוד) מול תצוגה רציפה; פתיחה וסגירה של חלונית העימוד
def('write_pages', 'תצוגת דפים בכתיבה', 'תצוגה', () => app.ui.writeLayout(app.prefs.writeLayout === 'pages' ? 'flow' : 'pages'), { key: 'Shift-F5', icon: '▭', active: () => app.prefs.writeLayout === 'pages', desc: 'כמו פריסת הדפסה: עמודים, והביאורים של כל עמוד בתחתיתו – כל מערכת בבלוק משלה, ניתנים לעריכה. העימוד התורני בחלונית שבצד.' })
def('write_flow', 'תצוגה רציפה בכתיבה', 'תצוגה', () => app.ui.writeLayout('flow'), { icon: '≡', active: () => app.prefs.writeLayout !== 'pages' })
def('pages_panel', 'הצגה/הסתרה של חלונית העימוד', 'תצוגה', () => app.ui.togglePages(), { icon: '▯' })
def('side_heading', 'כותרת צד', 'הערות', () => { const s = app.meta.systems.find(x => x.role === 'side'); if (!s) { app.toast('אין בחיבור מערכת בתפקיד "כותרת צד"'); return false } return toggleNote(s.id)() }, { icon: '⊣', desc: 'כותרת צד לשורה של הסמן. בתצוגת דפים היא מוצגת בשוליים; אפשר גם ללחוץ בשוליים ליד השורה.' })
// 2.15: מפריד אחד להערות – בעמודים ובתצוגת דפים בכתיבה (ברירת מחדל: תורני)
for (const [k, n] of RULE_STYLES)
  def('pw_sep_' + k, 'מפריד הערות: ' + n, 'עימוד', () => { setRuleStyle(app.meta, k); app.metaChanged() }, { active: () => !!app.meta && ruleStyle(app.meta) === k })
// 2.15: כותרות צד – צד ועיצוב
def('side_style', 'עיצוב כותרות צד ומפריד ההערות…', 'עימוד', () => sideHeadsDialog('side'), { icon: '⊣', desc: 'בחירת צד (חיצוני, פנימי, ימין, שמאל), צורה, יישור, צבע, גופן וגודל לכותרות הצד, וסגנון המפריד מעל ההערות – עם תצוגה מקדימה.' })
def('rule_style', 'סגנון מפריד ההערות…', 'עימוד', () => sideHeadsDialog('rule'), { icon: '❦' })
for (const [k, n] of SIDE_PLACES)
  def('side_place_' + k, 'כותרות צד ' + n, 'עימוד', () => { setSideConf(app.meta, { side: k }); app.metaChanged() }, { active: () => !!app.meta && sideConf(app.meta).side === k })
def('pw_titles', 'שמות המערכות בתצוגת דפים', 'תצוגה', () => { app.meta.settings.pwTitles = app.meta.settings.pwTitles === false; app.metaChanged() }, { active: () => app.meta?.settings?.pwTitles !== false })
def('zoom_in', 'הגדלת תצוגה', 'תצוגה', () => app.ui.zoom(1), { key: 'Mod-=', icon: '🔍+' })
def('zoom_out', 'הקטנת תצוגה', 'תצוגה', () => app.ui.zoom(-1), { key: 'Mod--', icon: '🔍−' })
def('zoom_fit', 'התאמה לרוחב', 'תצוגה', () => app.ui.zoom(0), { icon: '↔' })
def('focus_mode', 'הסתרת חלוניות (כתיבה ממוקדת)', 'תצוגה', () => app.ui.focusMode(), { key: 'F11', icon: '⛶' })
def('word_count', 'ספירת מילים ותווים', 'סקירה', () => app.ui.wordCount(), { icon: '#' })
def('orphans', 'ביאורים שעוגנם נמחק', 'סקירה', () => app.ui.orphans(), { icon: '⚠ב' })
def('page_prev', 'עמוד קודם', 'תצוגה', () => app.ui.pageStep(-1), { key: 'Alt-ArrowRight', icon: '→עמ' })
def('page_next', 'עמוד הבא', 'תצוגה', () => app.ui.pageStep(1), { key: 'Alt-ArrowLeft', icon: 'עמ←' })
def('goto_page', 'קפיצה לעמוד', 'תצוגה', () => app.ui.gotoPage(), { key: 'Mod-g', icon: 'עמ#' })
def('heading_gallery', 'עיצוב כותרות', 'כותרות', () => app.ui.headingGallery(), { icon: '✦כ' })
def('para_dialog', 'הגדרות פסקה', 'פסקה', () => app.ui.paraDialog(), { icon: '¶⚙' })
def('font_dialog', 'גופן וגודל', 'תווים', () => app.ui.fontDialog(), { key: 'Mod-d', icon: 'א⚙' })
def('error_report', 'דוח תקלות (להעתקה ושליחה)', 'יישום', () => app.ui.errorReport(), { icon: '⚠' })
def('help', 'עזרה וקיצורי מקלדת', 'יישום', () => app.ui.help(), { key: 'F1', icon: '?' })
for(const [id,fn,name,icon] of [['transfer','moveNote','העברת ביאור למערכת','⇄'],['query','addQuery','סימון טעון בירור','?'],['queries','queries','רשימת בירורים','☑'],['extensions','toolsDialog','תוספי כתיבה','◇']])def(id,name,'כלי מחבר',()=>app.ui[fn](),{icon})
for(const [id,name,icon] of [['backup','גיבוי נייד','⇩'],['restore','שחזור גיבוי','⇧'],['compare','השוואת גרסאות','≍']])def(id,name,'חיבורים',()=>app.ui[id](),{icon})
for(const [id,name,run,icon] of [
  ['spread','עמודים זה לצד זה',()=>app.pv.toggleSpread(),'◫'],
  ['sync_page','סנכרון עם הסמן',()=>app.pv.toggleSync(),'⇄'],
  ['page_smaller','הקטנת העמודים',()=>app.pv.setZoom(app.pv.state.zoom-.1),'−'],
  ['page_larger','הגדלת העמודים',()=>app.pv.setZoom(app.pv.state.zoom+.1),'+'],
  ['fit_pages','התאמת העמוד לרוחב',()=>app.pv.fitWidth(),'↔']
])def(id,name,'תצוגה',run,{icon})
def('dir_rtl', 'פסקה מימין לשמאל (Ctrl+Shift ימני)', 'פסקה', () => setParaAttrs({ dir: null }), { icon: '⁋←' })
def('dir_ltr', 'פסקה משמאל לימין (Ctrl+Shift שמאלי)', 'פסקה', () => setParaAttrs({ dir: 'ltr' }), { icon: '→¶' })
def('dir_auto', 'כיוון הפסקה לפי האות הראשונה', 'פסקה', () => setParaAttrs({ dir: 'auto' }), { icon: '⇄¶' })
def('text_tools', 'כלי טקסט עברי: גרשיים, מקף, הסרת ניקוד או טעמים, רווחים', 'עיצוב', () => app.ui.textTools(), { icon: 'א״ב' })
def('special_chars', 'תווים מיוחדים (מקף, גרשיים, פסק, רווח קשיח…)', 'הוספה', () => app.ui.specialChars(), { icon: '׳״' })
def('brackets', 'עיצוב סוגריים (הקטנה או סגנון, בכל החיבור)', 'עיצוב', () => app.ui.brackets(), { icon: '( )' })
def('check_page_objects', 'בדיקת דף: טבלאות ותמונות גדולות מדי', 'עימוד', () => import('./ui/pages/pagecheck.js').then(m => m.checkPageObjects()), { icon: '⚠' })
def('standard_page', 'מידות עמוד ושוליים', 'עימוד', () => import('./ui/pages/standardpage.js').then(m => m.pageSetup()), { icon: '▭' })
def('preflight', 'בדיקה לפני הדפסה', 'קובץ', () => import('./ui/pages/preflight.js').then(m => m.preflightDialog()), { icon: '✔', desc: 'מוצאת בעיות (גופן חסר, ניקוד שלא מוצג, תמונה באיכות נמוכה, טקסט שלא נכנס…) ומציעה תיקון בלחיצה' })
def('print_ready', 'מוכן להדפסה (אשף)', 'קובץ', () => import('./ui/pages/printready.js').then(m => m.printReadyWizard()), { icon: '🧭', desc: 'בוחרים למה מדפיסים, כתביא בודקת ומכינה' })
def('fit_n_pages', 'התאמה למספר עמודים', 'עימוד', () => import('./ui/pages/fitpages.js').then(m => m.fitPagesDialog()), { icon: '📏', desc: 'מקטינה או מגדילה מעט את הכתב כדי שהחיבור ייכנס במספר העמודים שתבחרו' })
def('print_write_pages', 'הדפסת דפי הכתיבה (כמו שהם על המסך)', 'קובץ', () => { if (!app.pageWrite?.active) { app.ui.writeLayout?.('pages') } return import('./ui/pages/standardprint.js').then(m => setTimeout(() => m.standardPrint(), 300)) }, { icon: '🖨▭' })
def('note_nested', 'ביאור פנימי', 'הערות', addNestedNote, { key: 'Shift-F4', desc: 'הוספת ביאור פנימי במקום הסמן בתוך ביאור פתוח' })
def('back_to_anchor', 'חזרה לציון', 'הערות', gotoAnchor)
def('styles_pane', 'חלונית סגנונות', 'סגנונות', () => app.ui.stylesPane(), { icon: '¶', key: 'Alt-Shift-s' })
def('style_by_word', 'החלת סגנון לפי מילה (למשל "סעיף")', 'סגנונות', () => app.ui.stylesPane('find'), { icon: '¶🔎' })
def('chapter_tpl', 'תבנית לפרק זה (מהכותרת הנוכחית)', 'פריסה', () => {
  const v = app.view, at = v.state.selection.from
  let hpos = null, hnode = null
  v.state.doc.forEach((n, pos) => { if (pos <= at && n.type.name === 'heading') { hpos = pos; hnode = n } })
  if (hnode == null) { app.toast('הציבו את הסמן בפרק שמתחיל בכותרת, ואז בחרו תבנית לפרק.'); return }
  const names = { doc: 'כמו החיבור (ביטול)', regular: 'רגיל', mb: 'משנה ברורה', sa: 'שולחן ערוך', gemara: 'דף גמרא', parallel: 'טקסט מקביל' }
  dialog({ title: 'תבנית לפרק: ' + (hnode.textContent || 'כותרת'), size: 'small', body: (host, close) => {
    host.append(el('p', {}, 'הפרק מתחיל בעמוד חדש ומעומד בתבנית שנבחרה, עד הכותרת הבאה שיש לה תבנית משלה. גודל העמוד והשוליים נשארים של החיבור.'))
    const row = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } })
    for (const [id, name] of Object.entries(names)) row.append(el('button', { class: 'btn' + ((hnode.attrs.tpl || 'doc') === id ? ' pri' : ''), onclick: () => {
      close(); v.dispatch(v.state.tr.setNodeMarkup(hpos, null, { ...hnode.attrs, tpl: id === 'doc' ? null : id }))
      app.toast(id === 'doc' ? 'הפרק חוזר לתבנית החיבור' : 'הפרק יעומד בתבנית ' + name)
    } }, name))
    host.append(row)
  }, buttons: [{ label: 'סגירה' }] })
}, { icon: '▤¶' })
for (const t of ['regular', 'mb', 'sa', 'gemara','parallel']) def('tpl_' + t, 'תבנית עימוד: ' + { parallel:'טקסט מקביל',regular: 'רגיל', mb: 'משנה ברורה', sa: 'שולחן ערוך', gemara: 'דף גמרא' }[t], 'פריסה', () => app.ui.setTemplate(t), { icon: { parallel:'◧',regular: '▭', mb: '▤', sa: '▥', gemara: '▦' }[t] })

// שמות קצרים לכפתורי הסרגל
for (const [k, v] of Object.entries({"save_as": "שמירה בשם", "sample": "דוגמאות", "library": "טיוטות", "snapshot": "נקודת שחזור", "versions": "היסטוריה", "focus_mode": "כתיבה ממוקדת", "word_count": "ספירת מילים", "orphans": "ביאורים מנותקים", "note_delete": "מחיקת הביאור", "note_prev": "ביאור קודם", "note_next": "ביאור הבא", "systems_settings": "מערכות הביאור", "layout_settings": "הגדרות עימוד", "page_break": "מעבר עמוד", "hard_break": "שורה בתוך פסקה", "lead_more": "מילה נוספת", "lead_less": "מילה פחות", "lead_until": "עד הנקודה", "indent2": "הזחת שורה שנייה", "last_center": "אחרונה במרכז", "dropcap": "אות פתיחה", "print": "הדפסה / PDF", "heading_nonum": "ללא מספור", "palette": "פקודות F2", "help": "עזרה", "move_up": "פסקה למעלה", "move_down": "פסקה למטה", "transfer": "העברה למערכת", "view_write": "כתיבה", "view_split": "כתיבה ועימוד", "view_pages": "עמודים", "view_notes": "שולחן הביאורים", "outline": "חלונית צד", "compare": "השוואת גרסאות", "backup": "גיבוי נייד", "restore": "שחזור גיבוי", "query": "טעון בירור", "queries": "רשימת בירורים", "extensions": "תוספים", "chapter_tpl": "תבנית לפרק", "title_page": "דף שער", "pl_break": "עמוד חדש", "pl_keep": "לא לפצל", "pl_keepnext": "צמודה לבאה", "pl_nudge": "שורה לעמוד הבא", "pl_unnudge": "שורה בחזרה", "pl_tighter": "צמצום", "pl_looser": "ריווח", "pl_track0": "ריווח רגיל", "pl_fit_less": "חיסכון שורה", "pl_fit_more": "הוספת שורה", "pl_lock": "נעילת עמוד", "pl_unlock": "שחרור נעילות", "pl_clear": "ניקוי", "fill_page": "מילוי עמודים", "print_press": "הפקה לדפוס", "image_props": "מאפייני תמונה", "image_crop": "חיתוך", "image_caption": "כיתוב", "image_wrap": "עטיפת טקסט"})) if (commands.get(k)) commands.get(k).short = v

// ----- קיצורים -----
export function shortcutMap() {
  const over = (app.prefs && app.prefs.keys) || {}
  const map = {}
  for (const c of commands.values()) {
    const k = c.id in over ? over[c.id] : c.key
    if (k) map[k] = c.id
  }
  // קיצורי מערכות הערות
  if (app.meta) for (const s of app.meta.systems) {
    if (s.key) map[s.key] = 'note:' + s.id
    // קיצור חלופי (כשהדפדפן תופס Ctrl+ספרה למעבר בין לשוניות)
    const m = s.key && s.key.match(/^Mod-(\d)$/)
    if (m && !map['Mod-Shift-' + m[1]]) map['Mod-Shift-' + m[1]] = 'note:' + s.id
  }
  return map
}

let handler = null
let handlerSig = ''
export function invalidateKeys() { handler = null }
export function runCommand(id) {
  // 2.10: במסמך Word – רק מה שיש לו מקבילה ב־Word
  if (app.meta?.word && (id.startsWith('note:') ? !WORD_SYSTEMS.has(id.slice(5)) : WORD_OFF.has(id))) {
    app.toast('האפשרות הזו אינה זמינה במסמך Word. להפעלת כל היכולות אפשר להמיר את המסמך לחיבור כתביא.', [{ label: 'המרה לחיבור כתביא', run: () => app.file.convertWord() }], 7000)
    return false
  }
  if (id.startsWith('note:')) { app.lastSys = id.slice(5); return toggleNote(id.slice(5))() }
  const c = commands.get(id)
  if (!c) return false
  try { const r = c.run(); app.emit('selection'); return r !== false } catch (e) {
    app.logError?.(e, 'command ' + id)
    // 2.11: עם סיבת התקלה, ודוח תקלות להעתקה
    app.toast('שגיאה בפקודה: ' + c.name + ' (' + String(e?.message || e).slice(0, 120) + ')', [{ label: 'דוח תקלות', run: () => app.ui.errorReport?.() }], 9000)
    return false
  }
}
export function handleKey(view, event) {
  const sig = JSON.stringify((app.prefs && app.prefs.keys) || {}) + (app.meta ? app.meta.systems.map(s => s.key).join() : '')
  if (!handler || sig !== handlerSig) {
    const map = shortcutMap()
    const bindings = {}
    for (const [k, id] of Object.entries(map)) bindings[k] = () => runCommand(id)
    handler = keydownHandler(bindings)
    handlerSig = sig
  }
  return handler(view, event)
}

// מקשי עריכה בסיסיים בעורך הגוף
export function editingKeys() {
  const li = schema.nodes.list_item
  return {
    'Enter': (state, dispatch) => splitListItem(li)(state, dispatch) || wordListKey('Enter', state, dispatch) || wordEnter(state, dispatch),
    'Tab': (state, dispatch) => {
      if (isInTable(state)) return false
      if (app.meta?.word && (!state.selection.empty || state.selection.$from.parentOffset === 0) && wordLevel(1, state, dispatch)) return true
      if (inList(state)) return sinkListItem(li)(state, dispatch) || true
      if (dispatch) dispatch(state.tr.insertText('\t'))
      return true
    },
    'Shift-Tab': (state, dispatch) => app.meta?.word && (!state.selection.empty || state.selection.$from.parentOffset === 0) && wordLevel(-1, state, dispatch) ? true : inList(state) ? (liftListItem(li)(state, dispatch) || true) : false,
    'Shift-Enter': (state, dispatch) => {
      if (app.meta.settings.shiftEnter === 'paragraph') return false
      if (dispatch) dispatch(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView())
      return true
    },
    'Backspace': (state, dispatch, view) => wordListKey('Backspace', state, dispatch) || noteBackspace(state, dispatch, view),
    'Delete': (state, dispatch) => graphemeDelete(state, dispatch),
  }
}

// 2.10: מסמך Word – Enter בסוף פסקה ממשיך בסגנון הבא של הסגנון (כמו ב־Word), ולא בפסקה רגילה של כתביא
function wordEnter(state, dispatch) {
  const meta = app.meta
  if (!meta?.word) return false
  const { $from, empty } = state.selection
  const par = $from.parent
  if (!empty || !par.isTextblock || $from.parentOffset < par.content.size || !['paragraph', 'heading'].includes(par.type.name) || $from.depth !== 1) return false
  const P = meta.styles.para, cur = par.attrs.style || meta.settings.defaultStyle
  const next = P[cur]?.next && P[P[cur].next] ? P[cur].next : cur
  const nst = P[next], level = nst?.outline != null ? Math.min(4, nst.outline + 1) : 0
  const attrs = { id: newId(), style: next === meta.settings.defaultStyle && !par.attrs.style ? null : next, dir: par.attrs.dir, wnum: next === cur ? par.attrs.wnum : null }
  const type = level ? schema.nodes.heading : schema.nodes.paragraph
  if (dispatch) dispatch(state.tr.split($from.pos, 1, [{ type, attrs: level ? { ...attrs, level, numbered: false } : attrs }]).scrollIntoView())
  return true
}

export function keyLabel(k) { return keyName(k) }
for (const [k, v] of Object.entries({ dir_rtl: 'ימין לשמאל', dir_ltr: 'שמאל לימין', dir_auto: 'כיוון אוטומטי', brackets: 'עיצוב סוגריים', styles_pane: 'חלונית סגנונות', style_by_word: 'סגנון לפי מילה', text_tools: 'כלי טקסט', special_chars: 'תווים מיוחדים' })) if (commands.get(k)) commands.get(k).short = v

// מ־2.3: הסבר קצר לכל כפתור חשוב, שמוצג כשמרחפים עליו בסרגל ובתפריטים
const DESC = {
  indent2: 'השורה השנייה ואילך של הפסקה נכנסות פנימה, כמו בספרי קודש',
  last_center: 'השורה האחרונה של הפסקה במרכז',
  dropcap: 'אות או מילה ראשונה גדולה בתחילת הפסקה',
  lead_more: 'מוסיף מילה לדיבור המתחיל (מודגש בתחילת הביאור)',
  lead_less: 'מוריד מילה מהדיבור המתחיל',
  lead_until: 'הדיבור המתחיל נמשך עד הנקודה הראשונה',
  brackets: 'הקטנה, סגנון או הדגשה לסוגריים ולתוכן שבתוכם, בכל החיבור או במסומן',
  style_by_word: 'מחיל סגנון על כל הפסקאות שמתחילות במילה מסוימת (למשל "סעיף")',
  text_tools: 'הסרת טעמים או ניקוד, גרשיים ומקף עבריים, ניקוי רווחים',
  special_chars: 'מקף, גרש, גרשיים, סוף פסוק, נון הפוכה, ר"ת נפוצים ועוד',
  styles_pane: 'כל סגנונות הפסקה והתו בלחיצה אחת, עם תצוגה מקדימה',
  view_notes: 'כל הביאורים ככרטיסים, עם הגוף לצד; שינוי סדר בגרירה',
  transfer: 'מעביר את הביאור שבסמן למערכת אחרת (למשל מביאור להערה)',
  orphans: 'ביאורים שהציון שלהם נמחק מהגוף',
  systems_settings: 'שם, קיצור, צורת הציון, צבע וצורת העריכה של כל מערכת ביאורים',
  chapter_tpl: 'הפרק שבסמן מתחיל בעמוד חדש ומעומד בתבנית אחרת (למשל גמרא בתוך ספר רגיל)',
  layout_trial: 'השוואה מהירה של החיבור בכמה תבניות עימוד',
  layout_settings: 'מדורים, מיקום הביאורים, רוחב פירושי הצד, שורות פתיחה בגמרא, יתומות ואלמנות',
  print_press: 'PDF בגודל העמוד המדויק, עם גלישה, סימני חיתוך וגופנים מוטמעים',
  fill_page: 'הגוף ממשיך עד הביאורים, בלי רווח ריק באמצע העמוד',
  pl_break: 'הפסקה או הכותרת שבסמן מתחילה בעמוד חדש',
  pl_lock: 'העמוד שבו הסמן נגמר תמיד באותו מקום, גם כשממשיכים לכתוב לפניו',
  pl_keep: 'הפסקה לא מתפצלת בין שני עמודים',
  pl_keepnext: 'הפסקה נשארת באותו עמוד עם הפסקה שאחריה',
  pl_nudge: 'כשהפסקה מתפצלת בסוף עמוד, עוד שורה עוברת לעמוד הבא',
  pl_fit_less: 'צמצום קל של ריווח האותיות עד שהפסקה קצרה בשורה',
  pl_fit_more: 'ריווח קל של האותיות עד שהפסקה ארוכה בשורה',
  snapshot: 'שומר נקודה שאפשר לחזור אליה בכל עת',
  compare: 'השוואה בין גרסה שמורה לגרסה הנוכחית',
  backup: 'קובץ אחד עם כל החיבורים והטיוטות, להעברה למחשב אחר',
  proof_review: 'מעבר על הערות עימוד ובעיות לפני הדפסה',
  query: 'מסמן מקום שצריך לברר אחר כך',
  palette: 'חיפוש כל פקודה בתוכנה לפי שם (F2)',
  notes_form: 'רציף או כל ביאור בשורה; עם ציון, או בלי ציון ורק הדיבור המתחיל המודגש',
  format_painter: 'מעתיק את העיצוב של הטקסט שבסמן לטקסט שתסמנו אחר כך',
  show_marks: 'מציג ¶ בסוף כל פסקה ו־↵ בשורה חדשה (רק בעורך, לא בהדפסה)',
  font_grow: 'הגדלת הטקסט המסומן לגודל הבא (Ctrl+Shift+>)',
  font_shrink: 'הקטנת הטקסט המסומן לגודל הקודם (Ctrl+Shift+<)',
  space_before: 'מוסיף 6 נקודות לפני הפסקה, או מסיר את הרווח',
  space_after: 'מוסיף 6 נקודות אחרי הפסקה, או מסיר את הרווח',
}
for (const [k, v] of Object.entries(DESC)) { const c = commands.get(k); if (c && !c.desc) c.desc = v }
