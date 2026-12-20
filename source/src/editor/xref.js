// @ts-check
// קישורים והפניות צולבות בעורך.
// - goTarget(id): מעבר ליעד (כותרת, סעיף, ביאור או בלוק של סימנייה) – לפי המזהה היציב.
// - refsPlugin: Ctrl+לחיצה על קישור או הפניה (כמו ב־Word); עדכון הטקסט של הפניות (text/num) כשהיעד משתנה –
//   ברגע של שקט אחרי הקלדה, בלי להיכנס להיסטוריית הביטול. הפניה לעמוד מתמלאת בעימוד (layout/refpages.js).
import { Plugin, TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { listTargets, targetText } from '../doc/targets.js'
import { openNoteById } from './notes.js'

const SAFE_URL = /^(https?:|mailto:)/i
const IDLE = 700

export function goTarget(id) {
  const view = docState.view
  /** @type {{ n: import('prosemirror-model').Node, pos: number } | null} */
  let at = null
  view.state.doc.descendants((n, pos) => {
    if (at) return false
    if (n.attrs?.id === id) {
      at = { n, pos }
      return false
    }
    return true
  })
  if (!at) {
    services.toast?.('היעד של הקישור כבר לא קיים בחיבור')
    return false
  }
  if (userPrefs.prefs.view === 'pages' || userPrefs.prefs.view === 'notes') services.ui.setView('write')
  if (at.n.type.name === 'note') return openNoteById(id)
  const inside = at.n.isTextblock ? at.pos + 1 : at.pos
  view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(inside))).scrollIntoView())
  view.focus()
  return true
}

export function openLink(href) {
  if (!href || !SAFE_URL.test(href)) return false
  window.open(href, '_blank', 'noopener')
  return true
}

// הטקסט הנוכחי של כל הפניה (מזהה יעד → טקסט); null כשאין הפניות בכלל
export function xrefUpdates(doc, meta) {
  const refs = []
  doc.descendants((n, pos) => {
    if (n.type.name === 'xref') refs.push({ n, pos })
    return true
  })
  if (!refs.length) return null
  const byId = new Map(listTargets(doc, meta).map(t => [t.id, t]))
  return refs
    .filter(r => r.n.attrs.show !== 'page')
    .map(r => ({ ...r, text: targetText(byId.get(r.n.attrs.to), r.n.attrs.show) }))
    .filter(r => r.text !== r.n.attrs.cache)
}

export function refreshXrefs(view = docState.view) {
  const meta = docState.meta
  if (!view || !meta) return false
  const ups = xrefUpdates(view.state.doc, meta)
  if (!ups || !ups.length) return false
  const tr = view.state.tr
  for (const u of ups) tr.setNodeMarkup(u.pos, null, { ...u.n.attrs, cache: u.text })
  view.dispatch(tr.setMeta('addToHistory', false).setMeta('xrefRefresh', true))
  return true
}

export const refsPlugin = new Plugin({
  props: {
    handleClickOn(view, pos, node, nodePos, e, direct) {
      if (!(e.ctrlKey || e.metaKey) || !direct) return false
      if (node.type.name === 'xref' && node.attrs.to) return goTarget(node.attrs.to)
      return false
    },
    handleClick(view, pos, e) {
      if (!(e.ctrlKey || e.metaKey)) return false
      const a = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest?.('a.ky-link'))
      if (!a) return false
      if (a.dataset.to) return goTarget(a.dataset.to)
      return openLink(a.dataset.href)
    }
  },
  view(view0) {
    let timer = 0
    const later = view => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (!view.isDestroyed) refreshXrefs(view)
      }, IDLE)
    }
    later(view0) // מסמך שנפתח: הפניות שנשמרו לפני שהיעד השתנה
    return {
      update(view, prev) {
        if (view.state.doc !== prev.doc) later(view)
      },
      destroy() {
        clearTimeout(timer)
      }
    }
  }
})
