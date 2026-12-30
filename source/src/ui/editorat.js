// @ts-check
// העורך שבו נמצא אלמנט במסך: הגוף, ביאור פתוח, הביאורים שבדפי הכתיבה וכרטיסי עריכת הביאורים
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { openNoteViews } from '../editor/notes.js'

/** @param {Element | null} at @returns {any} */
export function editorAt(at) {
  const dom = at?.closest('.ProseMirror')
  if (!dom) return null
  const views = [
    docState.view,
    docState.activeInner?.innerView,
    services.pageWrite?.live?.innerView,
    ...openNoteViews().map(n => n.innerView),
    ...[...(services.desk?.cards?.values() || [])].map(n => n.innerView)
  ]
  return views.find(view => view?.dom === dom && !view.isDestroyed) || null
}
