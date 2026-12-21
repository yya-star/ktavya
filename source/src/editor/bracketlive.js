// @ts-check
// עיצוב סוגריים בזמן ההקלדה: כשמקלידים סוגר שיש לו פותח באותה פסקה, הזוג מעוצב לפי ההגדרה של אותו סוג
// (חלון "עיצוב סוגריים"). ההקלדה והעיצוב הם שני צעדי ביטול – Ctrl+Z מיד אחרי מחזיר את הטקסט בלי העיצוב.
import { Plugin } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { TextScanner, BRACKETS } from './textops.js'

const KIND_DEFAULTS = { what: 'all', pct: 85, charStyle: '', font: '', bold: false, color: '', live: false }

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

const closers = new Map(Object.entries(BRACKETS).map(([k, [, c]]) => [c, k]))

export const bracketLivePlugin = new Plugin({
  props: {
    handleTextInput(view, from, to, text) {
      const kind = closers.get(text)
      if (!kind || view !== docState.view || !userPrefs.prefs.brackets?.per?.[kind]?.live) return false
      const s = bracketPrefs().per[kind],
        marks = TextScanner.marksFor(s)
      if (!marks.length) return false
      view.dispatch(view.state.tr.insertText(text, from, to))
      const state = view.state,
        $p = state.doc.resolve(from)
      if (!$p.parent.isTextblock) return true
      const { ranges, count } = TextScanner.bracketRanges(state.doc, {
        kinds: [kind],
        what: s.what,
        notes: false,
        from: $p.start(),
        to: from + 1,
        closeAt: from
      })
      if (!count) return true
      view.dispatch(state.tr.setMeta('closeHistory$', true))
      // הטקסט שאחרי הסוגר ממשיך בעיצוב שהיה לפניו, לא בעיצוב הסוגריים
      const keep = view.state.selection.$from.marks()
      view.dispatch(TextScanner.applyMarks(view.state.tr, ranges, marks).setStoredMarks(keep))
      return true
    }
  }
})
