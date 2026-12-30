// גרירה לסידור רשימות עם SortableJS (MIT). כפתורי ▲/▼ נשארים לשימוש במקלדת.
import Sortable from 'sortablejs'

// onMove(from, to): מיקום ישן וחדש מתוך הפריטים שאפשר לגרור
/**
 * @param {HTMLElement} list
 * @param {{handle?:string, draggable?:string, filter?:string, onMove:(from:number,to:number)=>void}} options
 */
export function makeSortable(list, { handle = null, draggable = null, onMove, filter = null }) {
  const S = Sortable.default || Sortable
  return S.create(list, {
    animation: 150,
    handle,
    draggable: draggable || '>*',
    filter,
    preventOnFilter: false,
    direction:
      getComputedStyle(list).display.includes('flex') && !getComputedStyle(list).flexDirection.startsWith('column')
        ? 'horizontal'
        : 'vertical',
    ghostClass: 'sort-ghost',
    chosenClass: 'sort-chosen',
    fallbackTolerance: 4,
    onEnd: e => {
      if (e.oldDraggableIndex !== e.newDraggableIndex) onMove(e.oldDraggableIndex, e.newDraggableIndex)
    }
  })
}
export const moveItem = (arr, from, to) => {
  arr.splice(to, 0, arr.splice(from, 1)[0])
  return arr
}
// גרירה בין כמה רשימות (עיצוב הממשק): כל הרשימות עם אותו group משתפות פריטים
export function makeShared(list, { group, handle = null, onEnd }) {
  const S = Sortable.default || Sortable
  return S.create(list, {
    animation: 150,
    group,
    handle,
    draggable: '>*',
    ghostClass: 'sort-ghost',
    chosenClass: 'sort-chosen',
    fallbackTolerance: 4,
    emptyInsertThreshold: 14,
    onEnd
  })
}
