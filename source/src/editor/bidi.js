// @ts-check
// כיווניות: אנגלית ומספרים בתוך עברית בלי בלבול, וכיוון פסקה כמו ב־Office.
// מצבים (meta.settings.bidi):
//   smart  – ברירת המחדל: כל רצף לועזי (מילים, מספרים ותווים ביניהם) מבודד, כך שפיסוק וסוגריים לידו נשארים במקום הנכון בעברית
//   office – כמו Word: אלגוריתם הכיווניות הרגיל, בלי בידוד
//   auto   – כיוון כל פסקה נקבע לפי האות הראשונה שלה (פסקה שמתחילה באנגלית נכתבת משמאל לימין)
import { Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { docState } from '../ctx/doc.js'

// גם רווח קשיח, מקף קשיח ומקף אופציונלי שבין שתי מילים או חלקי מילה
export const LATIN_RUN =
  /[A-Za-z\u00C0-\u024F](?:[A-Za-z\u00C0-\u024F0-9'’.,\-:\/&+ \u00A0\u00AD\u2011]*[A-Za-z\u00C0-\u024F0-9])?/g
export const BIDI_MODES = [
  ['smart', 'חכם: אנגלית ומספרים מבודדים (מומלץ)'],
  ['office', 'כמו Office / Word'],
  ['auto', 'כיוון לפי האות הראשונה בכל פסקה']
]
const bidiMode = () => docState.meta?.settings?.bidi || 'smart'

export class Bidi {
  static get mode() {
    return bidiMode()
  }

  // קישוטי בידוד לרצפים לועזיים בתוך פסקה אחת (טקסט ישיר בלבד; ביאורים נערכים בעורך משלהם)
  static blockDecos(node, pos, out) {
    node.forEach((child, off) => {
      if (!child.isText) return
      const base = pos + 1 + off
      for (const m of child.text.matchAll(LATIN_RUN))
        out.push(Decoration.inline(base + m.index, base + m.index + m[0].length, { class: 'ltr-run' }))
    })
  }

  static fullSet(doc) {
    const out = []
    doc.descendants((node, pos) => {
      if (node.isTextblock) {
        Bidi.blockDecos(node, pos, out)
        return false
      }
      return true
    })
    return DecorationSet.create(doc, out)
  }

  // עדכון רק בפסקאות שהשתנו
  static update(tr, set) {
    set = set.map(tr.mapping, tr.doc)
    const touched = new Map()
    tr.steps.forEach((step, i) => {
      step.getMap().forEach((oldStart, oldEnd, newStart, newEnd) => {
        const rest = tr.mapping.slice(i + 1)
        const a = rest.map(newStart, -1),
          b = rest.map(newEnd, 1)
        tr.doc.nodesBetween(Math.max(0, a - 1), Math.min(tr.doc.content.size, b + 1), (node, pos) => {
          if (node.isTextblock) {
            touched.set(pos, node)
            return false
          }
          return true
        })
      })
    })
    for (const [pos, node] of touched) {
      set = set.remove(set.find(pos, pos + node.nodeSize))
      const out = []
      Bidi.blockDecos(node, pos, out)
      set = set.add(tr.doc, out)
    }
    return set
  }

  // עיטוף רצפים לועזיים ב־span מבודד בתוך DOM שכבר צויר (לעמודים ולייצוא)
  static isolateDOM(root) {
    if (bidiMode() !== 'smart' || !root) return root
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    /** @type {Text[]} */
    const texts = []
    for (let n = /** @type {Text} */ (walker.nextNode()); n; n = /** @type {Text} */ (walker.nextNode()))
      if (/[A-Za-z\u00C0-\u024F]/.test(n.data) && !n.parentElement?.closest('.ltr-run')) texts.push(n)
    for (const t of texts) {
      const frag = document.createDocumentFragment()
      let last = 0
      for (const m of t.data.matchAll(LATIN_RUN)) {
        if (m.index > last) frag.append(t.data.slice(last, m.index))
        const s = document.createElement('span')
        s.className = 'ltr-run'
        s.textContent = m[0]
        frag.append(s)
        last = m.index + m[0].length
      }
      if (last < t.data.length) frag.append(t.data.slice(last))
      t.replaceWith(frag)
    }
    return root
  }
}

const bidiKey = new PluginKey('bidi')
export const bidiPlugin = new Plugin({
  key: bidiKey,
  state: {
    init: (config, state) => ({
      mode: bidiMode(),
      set: bidiMode() === 'smart' ? Bidi.fullSet(state.doc) : DecorationSet.empty
    }),
    apply(tr, v, old, state) {
      const mode = bidiMode()
      if (mode !== v.mode || tr.getMeta('metaChanged'))
        return { mode, set: mode === 'smart' ? Bidi.fullSet(state.doc) : DecorationSet.empty }
      if (!tr.docChanged || mode !== 'smart') return v
      return { mode, set: Bidi.update(tr, v.set) }
    }
  },
  props: {
    decorations(state) {
      return bidiKey.getState(state).set
    }
  }
})

// Ctrl+Shift ימני = פסקה מימין לשמאל, Ctrl+Shift שמאלי = משמאל לימין (כמו ב־Word)
export function installDirectionKeys(setDir) {
  let armed = null
  document.addEventListener(
    'keydown',
    e => {
      armed =
        (e.code === 'ShiftLeft' || e.code === 'ShiftRight') && e.ctrlKey && !e.altKey && !e.metaKey ? e.code : null
    },
    true
  )
  document.addEventListener(
    'keyup',
    e => {
      if (!armed || e.code !== armed) {
        armed = null
        return
      }
      armed = null
      if (docState.meta?.settings?.dirKeys === false) return
      if (!document.activeElement?.closest?.('.ProseMirror')) return
      setDir(e.code === 'ShiftRight' ? 'rtl' : 'ltr')
    },
    true
  )
}
