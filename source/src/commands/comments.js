// @ts-check
// הערות מגיה (ui/dialogs/comments.js, בטעינה עצלה)
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { def } from './registry.js'

const dlg = fn => () => {
  import('../ui/dialogs/comments.js').then(m => m[fn]())
  return true
}
def('comment_add', 'הערה חדשה', 'סקירה', dlg('addComment'), {
  icon: '💬',
  desc: 'הערת מגיה על הטקסט המסומן (כמו הערה ב־Word). לא מודפסת'
})
def('comment_list', 'הערות מגיה', 'סקירה', dlg('commentsPanel'), {
  icon: '🗨',
  desc: 'כל ההערות: מעבר, עריכה, סימון "טופל" ומחיקה'
})
def(
  'comment_delete',
  'מחיקת ההערה שבסמן',
  'סקירה',
  () => {
    import('../ui/dialogs/comments.js').then(m => {
      const c = m.commentAt(docState.view.state)
      if (c) m.removeComment(c.id)
      else services.toast('הסמן אינו על טקסט עם הערה')
    })
    return true
  },
  { icon: '🗑' }
)
