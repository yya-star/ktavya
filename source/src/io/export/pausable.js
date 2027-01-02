// @ts-check
// כתיבה של קובץ Word שנעצרת באמצע, כדי שההקלדה תמשיך. בזמן העצירה אפשר לכתוב קובץ אחר ("עמודי Word", הדפסה), ולכן הספירה של
// השינויים והתמונות המוכנות, שהן אחת לכל הכותבים, מוחלפות בכל עצירה במה שהיה לפניה
import { swapChanges } from './docxtrack.js'
import { swapImages } from './pictureraster.js'

/** @param {((now?: boolean) => Promise<unknown> | null) | undefined} pause מתי עוצרים; בלי זה הכתיבה רצופה
 * @returns {(now?: boolean) => Promise<unknown> | null} */
export function pausable(pause) {
  if (!pause) return () => null
  let changes = swapChanges(0),
    images = swapImages(new Map())
  swapImages(images)
  const swap = () => {
    changes = swapChanges(changes)
    images = swapImages(images)
  }
  return now => {
    const wait = pause(now)
    if (!wait) return null
    swap()
    return wait.then(swap)
  }
}
