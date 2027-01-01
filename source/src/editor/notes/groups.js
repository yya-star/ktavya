// @ts-check
// שלוש קבוצות ביאורים, מובחנות בכל המצבים:
// הערות Office (הערות שוליים והערות סוף – יוצאות ל־Word כהערות אמיתיות), כותרות צד, וביאורים תורניים (כל השאר).
import { isSideHead } from '../../doc/notelook.js'

export const noteGroup = s => (s?.role === 'foot' || s?.role === 'end' ? 'office' : isSideHead(s) ? 'side' : 'torani')
export const GROUPS = {
  office: { icon: '¹', name: 'הערת Office', tip: 'הערת שוליים/סוף – יוצאת ל־Word כהערה אמיתית' },
  side: { icon: '⇤', name: 'כותרת צד', tip: 'כותרת צד – ב־Word יוצאת כטקסט בסוגריים' },
  torani: { icon: '✎', name: 'ביאור', tip: 'ביאור תורני – נכתב ונערך ברושם' }
}
export const GROUP_CLASSES = ['grp-office', 'grp-side', 'grp-torani']
/** מסמן אלמנט בקבוצה של המערכת (מחלקה grp-*) */
export function markGroup(elm, s) {
  if (!elm) return
  const own = 'grp-' + noteGroup(s)
  if (elm.classList.contains(own)) return
  elm.classList.remove(...GROUP_CLASSES)
  elm.classList.add(own)
}
/** תג לכותרת של תיבת עריכה: סמל + שם הקבוצה */
export function groupBadge(s) {
  const g = GROUPS[noteGroup(s)],
    b = document.createElement('span')
  b.className = 'grp-badge grp-' + noteGroup(s)
  b.textContent = g.icon + ' ' + g.name
  b.title = g.tip
  return b
}
