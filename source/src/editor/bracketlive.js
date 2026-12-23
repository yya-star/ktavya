// @ts-check
// עיצוב סוגריים בזמן ההקלדה, לפי ההגדרה של כל סוג (חלון "עיצוב סוגריים"). live: true – כשמקלידים סוגר שיש לו פותח
// באותה פסקה, והעיצוב הוא צעד ביטול משלו; 'open' – כבר מהסוגר הפותח.
import { Plugin } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { TextScanner, BRACKETS } from './textops.js'

const KIND_DEFAULTS = {
  what: 'all',
  pct: 85,
  charStyle: '',
  font: '',
  bold: false,
  color: '',
  live: /** @type {boolean | 'open'} */ (false)
}

// ההגדרות לכל סוג. הגדרה ישנה (אחת לכל הסוגים) מועתקת לכל סוג
export function bracketPrefs() {
  const p = userPrefs.prefs.brackets || {}
  const shared = { ...KIND_DEFAULTS }
  for (const k of Object.keys(KIND_DEFAULTS)) if (p[k] !== undefined) shared[k] = p[k]
  const per = {}
  for (const k of Object.keys(BRACKETS)) per[k] = { ...shared, ...(p.per?.[k] || {}) }
  return { kinds: Array.isArray(p.kinds) ? [...p.kinds] : ['round'], notes: p.notes !== false, per }
}

export function saveBracketPrefs(o) {
  userPrefs.prefs.brackets = { kinds: o.kinds, notes: o.notes, per: o.per }
  userPrefs.savePrefs()
}

const kindOf = side => new Map(Object.entries(BRACKETS).map(([k, pair]) => [pair[side], k])),
  openers = kindOf(0),
  closers = kindOf(1)

/** מקומות ההקלדה: גוף החיבור, ועורכי הביאורים כשסומן "גם בתוך הביאורים" */
export const bracketLivePlugin = new Plugin({
  props: {
    handleTextInput(view, from, to, text) {
      const kind = closers.get(text) || openers.get(text),
        live = kind && userPrefs.prefs.brackets?.per?.[kind]?.live
      if (!live) return false
      const all = bracketPrefs(),
        s = all.per[kind],
        marks = TextScanner.marksFor(s)
      if (!marks.length || (view !== docState.view && !all.notes)) return false
      if (openers.has(text)) return live === 'open' && openBracket(view, from, to, text, s.what, marks)
      view.dispatch(view.state.tr.insertText(text, from, to))
      const state = view.state,
        $p = state.doc.resolve(from)
      if (!$p.parent.inlineContent) return true
      const pair = what =>
        TextScanner.bracketRanges(state.doc, {
          kinds: [kind],
          what,
          notes: false,
          from: $p.start(),
          to: from + 1,
          closeAt: from
        }).ranges
      const [open] = pair('brackets')
      if (!open) return true
      // היסטוריית הביטול היא של החיבור, גם כשמקלידים בביאור
      docState.view.dispatch(docState.view.state.tr.setMeta('closeHistory$', true))
      // הטקסט שאחרי הסוגר ממשיך בעיצוב שהיה לפני הסוגריים
      const keep = live === 'open' ? marksBefore(state.doc, open[0], marks) : view.state.selection.$from.marks(),
        { tr } = view.state
      if (live === 'open') {
        tr.removeMark(from, from + 1)
        for (const m of keep) tr.addMark(from, from + 1, m)
      }
      view.dispatch(TextScanner.applyMarks(tr, pair(s.what), marks).setStoredMarks(keep))
      return true
    }
  }
})

// הסוגר הפותח נכנס, ומה שיוקלד אחריו כבר בעיצוב
function openBracket(view, from, to, text, what, marks) {
  const { state } = view,
    now = state.storedMarks || state.doc.resolve(from).marks(),
    styled = marks.reduce((set, m) => m.addToSet(set), now),
    tr = state.tr.insertText(text, from, to)
  if (what === 'inside') tr.removeMark(from, from + 1)
  for (const m of what === 'inside' ? now : styled) tr.addMark(from, from + 1, m)
  view.dispatch(tr.setStoredMarks(what === 'brackets' ? now : styled))
  return true
}

function marksBefore(doc, open, marks) {
  const $open = doc.resolve(open)
  return $open.parentOffset ? $open.marks() : $open.marks().filter(m => !marks.some(x => x.eq(m)))
}
