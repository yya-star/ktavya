// @ts-check
// הערות מגיה (ui/dialogs/comments.js ו־ui/shell/commentgo.js, בטעינה עצלה)
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { commentsOf } from '../doc/comments.js'
import { showCommentMarks } from '../editor/comments.js'
import { REVIEW_ICONS } from '../ui/reviewicons.js'
import { def } from './registry.js'

/** @param {string} fn @param {...any} args */
const dlg =
  (fn, ...args) =>
  () => {
    import('../ui/dialogs/comments.js').then(m => m[fn](...args))
    return true
  }
const step = dir => () => {
  import('../ui/shell/commentgo.js').then(m => m.stepComment(dir))
  return true
}
/** ההערה שבסמן סומנה כטופלה */
const doneHere = state =>
  state.selection.$from
    .marks()
    .some(m => m.type.name === 'comment' && commentsOf(docState.meta).find(c => c.id === m.attrs.id)?.done)

def('comment_add', 'הערה חדשה', 'סקירה', dlg('addComment'), {
  icon: '💬',
  desc: 'הערת מגיה על הטקסט המסומן, או על המילה שבסמן (כמו הערה ב־Word). לא מודפסת'
})
def('comment_list', 'הערות מגיה', 'סקירה', dlg('commentsPanel'), {
  icon: '🗨',
  desc: 'כל ההערות: מעבר, עריכה, תשובות, סימון "טופל" ומחיקה'
})
def('comment_prev', 'ההערה הקודמת', 'סקירה', step(-1), { icon: REVIEW_ICONS.prev })
def('comment_next', 'ההערה הבאה', 'סקירה', step(1), { icon: REVIEW_ICONS.next })
def('comment_reply', 'תשובה להערה…', 'סקירה', dlg('replyComment'), {
  icon: REVIEW_ICONS.reply,
  desc: 'תשובה להערת המגיה שבסמן'
})
def('comment_done', 'סימון ההערה כטופלה', 'סקירה', dlg('toggleDone'), {
  icon: REVIEW_ICONS.done,
  short: 'טופל',
  desc: 'ההערה שבסמן מסומנת כטופלה, או חוזרת לרשימה',
  active: doneHere
})
def('comment_delete', 'מחיקת ההערה שבסמן', 'סקירה', dlg('deleteAtCaret'), { icon: '🗑' })
def('comment_delete_done', 'מחיקת ההערות שטופלו…', 'סקירה', dlg('deleteComments', true), { icon: '🗑' })
def('comment_delete_all', 'מחיקת כל ההערות…', 'סקירה', dlg('deleteComments', false), { icon: '🗑' })
def(
  'comment_marks',
  'הצגת סימון ההערות בטקסט',
  'סקירה',
  () => {
    userPrefs.prefs.commentMarks = userPrefs.prefs.commentMarks === false
    userPrefs.savePrefs()
    showCommentMarks()
    return true
  },
  {
    icon: REVIEW_ICONS.marks,
    short: 'סימון בטקסט',
    desc: 'הרקע הצהוב של ההערות בטקסט: מוצג או מוסתר. ההערות עצמן נשארות',
    active: () => userPrefs.prefs?.commentMarks !== false
  }
)
