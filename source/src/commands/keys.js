// קיצורי מקלדת והרצת פקודות (runCommand, handleKey, editingKeys)
import { capBackspace } from '../word/dropcap.js'
import { wordLevel, wordListKey } from '../word/wordlists.js'
import { splitListItem, liftListItem, sinkListItem } from 'prosemirror-schema-list'
import { keydownHandler } from 'prosemirror-keymap'
import { isInTable } from 'prosemirror-tables'
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { events } from '../ctx/events.js'
import { toggleNote, noteBackspace, noteDelete, graphemeDelete, keyName } from '../editor/notes.js'
import { newId } from '../util.js'
import { wordCommandLimit } from './availability.js'
import { commands } from './registry.js'
import { setStyle } from './format.js'
import { inList } from './lists.js'
import { wholeSelection } from './tablecells.js'
import { carriedAttrs, carryEnter, carryInList, enterOverBlocks } from '../editor/paracarry.js'
import { flatBackspace, flatEnter } from '../editor/flatedit.js'
import { enterInput } from '../editor/typing/input.js'
import { insertKey } from '../editor/typing/overtype.js'
import { finalBlocks } from '../editor/finaldoc.js'
import { tracked } from './repeat.js'

// ----- קיצורים -----
// קיצורים כמו ב־Word (נוספים לקיצור הרגיל של הפקודה, רק אם המקש פנוי ואם המשתמש לא שינה את קיצור הפקודה).
// לא נכללו מקשים שהדפדפן שומר לעצמו (Ctrl+T, Ctrl+N, Ctrl+Shift+N) ולא Ctrl+1/2/5 של Word (אצלנו – מערכות הביאורים).
export const OFFICE_KEYS = {
  font_grow: ['Mod-]'],
  font_shrink: ['Mod-['], // Word: Ctrl+] / Ctrl+[ – גופן גדול/קטן בנקודה
  mark_sub: ['Mod-='],
  mark_sup: ['Mod-+', 'Mod-Shift-='], // Word: Ctrl+= כתב תחתי, Ctrl+Shift+= כתב עילי
  h1: ['Mod-Alt-1'],
  h2: ['Mod-Alt-2'],
  h3: ['Mod-Alt-3'], // Word: Ctrl+Alt+1/2/3 – כותרות
  list_bullet: ['Mod-Shift-l'], // Word: Ctrl+Shift+L – תבליטים
  print_preview: ['Mod-F2'], // Word: Ctrl+F2
  move_up: ['Alt-Shift-ArrowUp'],
  move_down: ['Alt-Shift-ArrowDown'], // Word: Alt+Shift+חץ – העברת פסקה, פריט או שורה
  save_as: ['F12'], // Word: F12
  close_tab: ['Mod-F4'], // Word: Ctrl+F4
  doc_next: ['Mod-Tab'], // בדפדפן המקש הזה עובר בין לשוניות הדפדפן, והוא מגיע לכאן רק בחלון של היישום
  doc_prev: ['Mod-Shift-Tab'],
  mark_hidden: ['Mod-Shift-h'], // Word: Ctrl+Shift+H – טקסט מוסתר
  comment_add: ['Mod-Alt-m'] // Word: Ctrl+Alt+M – הערה חדשה
}
// Word: Ctrl+Alt+F – הערת שוליים, Ctrl+Alt+D – הערת סיום (המערכת לפי התפקיד שלה)
export const OFFICE_NOTE_KEYS = { 'Mod-Alt-f': 'foot', 'Mod-Alt-d': 'end' }
// קיצור Office של מערכת (להצגה בממשק) – רק למערכת הראשונה בתפקיד הזה, כמו ב־shortcutMap
export function officeKeyOf(s, map = null) {
  if (!s || !docState.meta) return null
  for (const [k, role] of Object.entries(OFFICE_NOTE_KEYS))
    if (s.role === role && docState.meta.systems.find(x => x.role === role) === s && s.key !== k) {
      if (userPrefs.prefs?.uxNotes !== false && (map || shortcutMap())[k] !== 'note:' + s.id) return null
      return k
    }
  return null
}
/** הסגנונות של החיבור, במזהים שמשמשים את setStyle: h1–h4 לכותרות, ומזהה הסגנון לפסקאות */
const styleList = () => {
  const { heading = {}, para = {} } = docState.meta?.styles || {}
  return [
    ...Object.entries(heading).map(([level, st]) => ({ id: 'h' + level, name: 'כותרת ' + level, st })),
    ...Object.entries(para).map(([id, st]) => ({ id, name: st.name || id, st }))
  ]
}
/** שם הסגנון של קיצור מהצורה style:<מזהה>, או null
 * @param {string} id */
export const keyedStyleName = id =>
  id.startsWith('style:') ? (styleList().find(s => 'style:' + s.id === id)?.name ?? null) : null
const styleKeys = () => styleList().flatMap(s => (s.st.key ? [[s.st.key, 'style:' + s.id]] : []))

export function shortcutMap() {
  const over = (userPrefs.prefs && userPrefs.prefs.keys) || {}
  const map = {}
  const protect = userPrefs.prefs?.uxNotes !== false
  for (const c of commands.values()) {
    const k = c.id in over ? over[c.id] : c.key
    if (k) map[k] = c.id
  }
  // קיצור רגיל של פקודה נשמר גם בחיבור מיובא. קיצור מפורש של מערכת קודם לקיצורים חלופיים.
  if (protect && docState.meta)
    for (const s of docState.meta.systems) {
      if (s.key && !(s.key in map)) map[s.key] = 'note:' + s.id
    }
  for (const [id, keys] of Object.entries(OFFICE_KEYS)) {
    if (id in over || !commands.has(id)) continue
    for (const k of keys) if (!(k in map)) map[k] = id
  }
  // קיצורי מערכות הערות
  if (docState.meta)
    for (const s of docState.meta.systems) {
      if (protect && map[s.key] !== 'note:' + s.id) continue
      if (!protect && s.key) map[s.key] = 'note:' + s.id
      // קיצור חלופי (כשהדפדפן תופס Ctrl+ספרה למעבר בין לשוניות)
      const m = s.key && s.key.match(/^Mod-(\d)$/)
      if (m && !map['Mod-Shift-' + m[1]]) map['Mod-Shift-' + m[1]] = 'note:' + s.id
    }
  if (docState.meta)
    for (const [k, role] of Object.entries(OFFICE_NOTE_KEYS)) {
      const s = docState.meta.systems.find(x => x.role === role)
      if (s && !(k in map)) map[k] = 'note:' + s.id
    }
  // קיצור של סגנון נשמר בחיבור, ולכן לא תופס מקש שכבר בשימוש אצל מי שפתח אותו
  for (const [k, id] of styleKeys()) if (!(k in map)) map[k] = id
  return map
}

let handler = null
let handlerSig = ''
export function invalidateKeys() {
  handler = null
}
export function runCommand(id) {
  const reason = wordCommandLimit(id, docState)
  if (reason) {
    const tab = docState.tab
    services.toast(
      reason,
      [
        {
          label: 'המרה לחיבור רושם',
          run: () => {
            if (docState.tab === tab) services.file.convertWord()
          }
        }
      ],
      7000
    )
    return false
  }
  if (id.startsWith('note:')) {
    docState.lastSys = id.slice(5)
    return toggleNote(id.slice(5))()
  }
  if (id.startsWith('style:')) return setStyle(id.slice(6))
  const c = commands.get(id)
  if (!c || finalBlocks(c)) return false
  function failed(e) {
    services.logError?.(e, 'command ' + id)
    // עם סיבת התקלה, ודוח תקלות להעתקה
    services.toast(
      'שגיאה בפקודה: ' + c.name + ' (' + String(e?.message || e).slice(0, 120) + ')',
      [{ label: 'דוח תקלות', run: () => services.ui.errorReport?.() }],
      9000
    )
    return false
  }
  try {
    const result = tracked(
      c,
      () => c.run(),
      () => runCommand(id)
    )
    // Preserve the synchronous keyboard contract. Lazy dialogs can still fail later.
    if (result && typeof result.then === 'function') Promise.resolve(result).catch(failed)
    events.emit('selection')
    return result !== false
  } catch (error) {
    return failed(error)
  }
}
export function handleKey(view, event) {
  if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey && enterInput(view, event)) return true
  if (insertKey(event)) return true
  const sig =
    JSON.stringify((userPrefs.prefs && userPrefs.prefs.keys) || {}) +
    JSON.stringify(userPrefs.prefs?.modules || {}) +
    (docState.meta?.leaflet ? 'L' : '') +
    styleKeys().join() +
    (userPrefs.prefs?.uxNotes === false
      ? docState.meta?.systems.map(s => s.key).join() || ''
      : JSON.stringify(docState.meta?.systems.map(s => [s.id, s.role, s.key]) || []))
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
    Enter: (state, dispatch) =>
      flatEnter(state, dispatch) ||
      carryInList(splitListItem(li))(state, dispatch) ||
      wordListKey('Enter', state, dispatch) ||
      wordEnter(state, dispatch) ||
      carryEnter(state, dispatch) ||
      enterOverBlocks(state, dispatch),
    Tab: (state, dispatch) => {
      if (isInTable(state)) return false
      if (
        docState.meta?.word &&
        (!state.selection.empty || state.selection.$from.parentOffset === 0) &&
        wordLevel(1, state, dispatch)
      )
        return true
      if (inList(state)) return sinkListItem(li)(state, dispatch) || true
      if (dispatch) dispatch(state.tr.insertText('\t'))
      return true
    },
    'Shift-Tab': (state, dispatch) =>
      docState.meta?.word &&
      (!state.selection.empty || state.selection.$from.parentOffset === 0) &&
      wordLevel(-1, state, dispatch)
        ? true
        : inList(state)
          ? liftListItem(li)(state, dispatch) || true
          : false,
    'Shift-Enter': (state, dispatch) => {
      if (docState.meta.settings.shiftEnter === 'paragraph') return false
      if (dispatch) dispatch(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView())
      return true
    },
    Backspace: (state, dispatch, view) =>
      tableBackspace(state) ||
      capBackspace(state, dispatch) ||
      emptyHeadingBackspace(state, dispatch) ||
      wordListKey('Backspace', state, dispatch) ||
      flatBackspace(state, dispatch) ||
      noteBackspace(state, dispatch, view),
    Delete: (state, dispatch) => noteDelete(state, dispatch) || graphemeDelete(state, dispatch)
  }
}

// Backspace על שורות, עמודות או טבלה שלמות שנבחרו מוחק אותן (כמו ב־Word); Delete רק מרוקן את התאים
function tableBackspace(state) {
  const id = wholeSelection(state)
  if (id) runCommand(id)
  return !!id
}

// Backspace בכותרת ריקה לגמרי – הכותרת הופכת לפסקה רגילה (כמו ב־Word)
function emptyHeadingBackspace(state, dispatch) {
  const { $from, empty } = state.selection
  const node = $from.parent
  if (!empty || node.type.name !== 'heading' || node.content.size || $from.depth !== 1) return false
  if (dispatch) {
    const attrs = { id: node.attrs.id, dir: node.attrs.dir }
    dispatch(state.tr.setNodeMarkup($from.before(), schema.nodes.paragraph, attrs).scrollIntoView())
  }
  return true
}

// מסמך Word – Enter בסוף פסקה ממשיך בסגנון הבא של הסגנון (כמו ב־Word), ולא בפסקה רגילה של רושם
function wordEnter(state, dispatch) {
  const meta = docState.meta
  if (!meta?.word) return false
  const { $from, empty } = state.selection
  const par = $from.parent
  if (
    !empty ||
    !par.isTextblock ||
    $from.parentOffset < par.content.size ||
    !['paragraph', 'heading'].includes(par.type.name) ||
    $from.depth !== 1
  )
    return false
  const P = meta.styles.para,
    cur = par.attrs.style || meta.settings.defaultStyle
  const next = P[cur]?.next && P[P[cur].next] ? P[cur].next : cur
  const nst = P[next],
    level = nst?.outline != null ? Math.min(4, nst.outline + 1) : 0
  const type = level ? schema.nodes.heading : schema.nodes.paragraph
  // אותו סגנון: הפסקה החדשה ממשיכה גם את העיצוב הישיר, היישור, ההזחות והריווח, והאותיות את עיצוב האותיות. סגנון אחר מתחיל נקי
  const same = next === cur && type === par.type
  const attrs = {
    ...(same ? { ...carriedAttrs(par), keepNext: par.attrs.keepNext, tc: null } : { id: newId(), dir: par.attrs.dir }),
    style: next === meta.settings.defaultStyle && !par.attrs.style ? null : next,
    wnum: next === cur ? par.attrs.wnum : null
  }
  if (dispatch) {
    const tr = state.tr.split($from.pos, 1, [{ type, attrs: level ? { ...attrs, level, numbered: false } : attrs }])
    if (same) tr.ensureMarks(state.storedMarks || $from.marks())
    dispatch(tr.scrollIntoView())
  }
  return true
}

export function keyLabel(k) {
  return keyName(k)
}
for (const [k, v] of Object.entries({
  dir_rtl: 'ימין לשמאל',
  dir_ltr: 'שמאל לימין',
  dir_auto: 'כיוון אוטומטי',
  brackets: 'עיצוב סוגריים',
  styles_pane: 'חלונית סגנונות',
  style_by_word: 'סגנון לפי מילה',
  text_tools: 'כלי טקסט',
  special_chars: 'תווים מיוחדים'
}))
  if (commands.get(k)) commands.get(k).short = v

// הסבר קצר לכל כפתור חשוב, שמוצג כשמרחפים עליו בסרגל ובתפריטים
const DESC = {
  indent2: 'השורה השנייה ואילך של הפסקה נכנסות פנימה, כמו בספרי קודש',
  last_center: 'השורה האחרונה של הפסקה במרכז',
  dropcap: 'אות או מילה ראשונה גדולה בתחילת הפסקה',
  lead_more: 'מוסיף מילה להדגשה שבתחילת הפסקה או הביאור',
  lead_less: 'מוריד מילה מההדגשה שבתחילת הפסקה',
  lead_until: 'ההדגשה נמשכת עד הנקודה הראשונה',
  brackets: 'הקטנה, סגנון או הדגשה לסוגריים ולתוכן שבתוכם, בכל החיבור או במסומן',
  style_by_word: 'מחיל סגנון על כל הפסקאות שמתחילות במילה מסוימת (למשל "סעיף")',
  text_tools: 'הסרת טעמים או ניקוד, גרשיים ומקף עבריים, ניקוי רווחים',
  special_chars: 'מקף, גרש, גרשיים, סוף פסוק, נון הפוכה, ר"ת נפוצים ועוד',
  styles_pane: 'כל סגנונות הפסקה והתו בלחיצה אחת, עם תצוגה מקדימה',
  view_notes: 'כל הביאורים ככרטיסים, עם הגוף לצד; שינוי סדר בגרירה',
  transfer: 'מעביר למערכת אחרת את הביאור שבסמן, או את כל הביאורים ממערכת מסוימת',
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
  fixed_format: 'מה שמקלידים מקבל עיצוב קבוע (למשל ביאור בכתב אחר בתוך פסקה) ולא את העיצוב של הטקסט שליד',
  show_marks: 'מציג ¶ בסוף כל פסקה ו־↵ בשורה חדשה (רק בעורך, לא בהדפסה)',
  font_grow: 'הגדלת הטקסט המסומן לגודל הבא (Ctrl+Shift+>)',
  font_shrink: 'הקטנת הטקסט המסומן לגודל הקודם (Ctrl+Shift+<)',
  space_before: 'מוסיף 6 נקודות לפני הפסקה, או מסיר את הרווח',
  space_after: 'מוסיף 6 נקודות אחרי הפסקה, או מסיר את הרווח'
}
for (const [k, v] of Object.entries(DESC)) {
  const c = commands.get(k)
  if (c && !c.desc) c.desc = v
}
