import { moveItem } from '../../sortable.js'
import { toast } from '../../dom.js'
import * as C from '../../shell/ribbon/custom.js'
// סוף גרירה: באותה רשימה – סידור; לרשימה אחרת – העברה (מתפריט לקבוצה הכפתור יוצא עם שם)
export function moveRibbonItem(e, save, redraw) {
  const from = e.from.dataset,
    to = e.to.dataset,
    key = e.item.dataset.key
  if (from.kind === to.kind && from.id === to.id) {
    if (e.oldIndex === e.newIndex) return
    const arr = from.kind === 'group' ? C.touchGroup(from.id).items : C.touchMenu(from.id).items
    moveItem(arr, e.oldIndex, e.newIndex)
    save()
    return
  }
  if (to.kind === 'menu' && (key.startsWith('@') || key.startsWith('m:'))) {
    toast(
      key.startsWith('@')
        ? 'פקד מיוחד לא נכנס לתפריט נפתח'
        : 'תפריט לא נכנס לתוך תפריט. אפשר לפרק אותו ואז לגרור את הפקודות.'
    )
    redraw()
    return
  }
  let tok = C.takeOut({ kind: from.kind, id: from.id, index: e.oldIndex })
  if (tok == null) {
    redraw()
    return
  }
  if (from.kind === 'menu') tok = tok === '-' ? '|' : tok + ':lbl'
  C.putIn(to.kind, to.id, e.newIndex, tok)
  save()
}
