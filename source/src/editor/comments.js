// @ts-check
// הערות מגיה בעורך – ריחוף מציג את ההערה (title), Ctrl+לחיצה פותחת את רשימת ההערות. doc/comments.js
import { Plugin } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { commentsOf } from '../doc/comments.js'

/** הסימון הצהוב של ההערות בטקסט, לפי ההעדפה */
export const showCommentMarks = () => document.body.classList.toggle('cmt-off', userPrefs.prefs.commentMarks === false)

export const commentsPlugin = new Plugin({
  props: {
    handleDOMEvents: {
      mouseover(view, e) {
        const s = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest?.('.ky-cmt'))
        if (s) {
          const c = commentsOf(docState.meta).find(x => x.id === s.dataset.cid)
          if (c) s.title = [c, ...(c.replies || [])].map(x => (x.author ? x.author + ': ' : '') + x.text).join('\n')
        }
        return false
      }
    },
    handleClick(view, pos, e) {
      const t = /** @type {HTMLElement} */ (e.target)
      if (!(e.ctrlKey || e.metaKey) || !t.closest?.('.ky-cmt') || t.closest('a.ky-link')) return false
      import('../ui/dialogs/comments.js').then(m => m.commentsPanel())
      return true
    }
  }
})
