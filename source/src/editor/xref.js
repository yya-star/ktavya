// @ts-check
// קישורים, הפניות צולבות ותוכן עניינים בעורך.
// - goTarget(id): מעבר ליעד (כותרת, סעיף, ביאור או בלוק של סימנייה) – לפי המזהה היציב.
// - refsPlugin: Ctrl+לחיצה על קישור, הפניה או שורה בתוכן העניינים (כמו ב־Word); עדכון כל מה שמתמלא לבד
//   (doc/autofields.js) ברגע של שקט אחרי הקלדה, בלי להיכנס להיסטוריית הביטול. מספרי עמודים – בעימוד (layout/refpages.js).
import { NodeSelection, Plugin, TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { settleFields } from '../doc/autofields.js'
import { showsDate } from '../doc/docfields.js'
import { isDocField, isField } from '../doc/pagefield.js'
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

/** קישור או שורה בתוכן העניינים: מעבר ליעד בחיבור, או פתיחת הכתובת @param {HTMLElement} a */
export const followLink = a => {
  const inside = a.dataset.target || a.dataset.to
  return inside ? goTarget(inside) : openLink(a.dataset.href)
}

export function refreshXrefs(view = docState.view) {
  const meta = docState.meta
  if (!view || !meta) return false
  const tr = settleFields(view.state.tr, meta)
  if (!tr.docChanged) return false
  view.dispatch(tr.setMeta('addToHistory', false).setMeta('xrefRefresh', true))
  return true
}

/** לחיצה כפולה על רכיב שהתוכנה ממלאת פותחת את החלון שלו */
export function openField(view, node, pos) {
  const dialogs = {
    xref: () =>
      isDocField(node.attrs.to)
        ? showsDate(node.attrs.to)
          ? import('../commands/dateTime.js').then(m => m.dateTime())
          : import('../ui/dialogs/docprops.js').then(m => m.propsDialog())
        : isField(node.attrs.to)
          ? import('../ui/dialogs/pagenumber.js').then(m => m.pageNumberDialog())
          : import('../ui/dialogs/refs.js').then(m => m.xrefDialog()),
    index_entry: () => import('../ui/dialogs/refs.js').then(m => m.indexEntryDialog()),
    seq: () => import('../ui/dialogs/caption.js').then(m => m.captionDialog()),
    cite: () => import('../ui/dialogs/sources.js').then(m => m.citeDialog()),
    bib_block: () => import('../ui/dialogs/sources.js').then(m => m.bibDialog(pos))
  }
  const show = dialogs[node.type.name]
  if (!show) return false
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))
  show()
  return true
}

export const refsPlugin = new Plugin({
  props: {
    handleClickOn(view, pos, node, nodePos, e, direct) {
      if (!(e.ctrlKey || e.metaKey) || !direct) return false
      const { to, link } = node.attrs
      if (node.type.name === 'xref' && to && link && !isField(to) && !isDocField(to)) return goTarget(to)
      return false
    },
    handleClick(view, pos, e) {
      if (!(e.ctrlKey || e.metaKey)) return false
      const a = /** @type {HTMLElement | null} */ (
        /** @type {HTMLElement} */ (e.target).closest?.('a.ky-link, .toc-row[data-target]')
      )
      return !!a && followLink(a)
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
    // מספור כותרות, מקורות וצורת ציטוט הם הגדרות של החיבור
    // שם הקובץ (doc/docfields.js) משתנה בשמירה
    const offs = ['meta', 'saved'].map(name => events.on(name, () => later(view0)))
    return {
      update(view, prev) {
        if (view.state.doc !== prev.doc) later(view)
      },
      destroy() {
        offs.forEach(off => off())
        clearTimeout(timer)
      }
    }
  }
})
