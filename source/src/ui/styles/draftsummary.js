import { el } from '../../util.js'
const names = {
  font: 'גופן',
  size: 'גודל',
  align: 'יישור',
  lh: 'ריווח שורות',
  spaceBefore: 'לפני פסקה',
  spaceAfter: 'אחרי פסקה',
  ctxSpace: 'ריווח באותו סגנון',
  firstIndent: 'הזחת פתיחה',
  indent2: 'הזחת שורה שנייה',
  lastCenter: 'מרכוז שורה אחרונה',
  lead: 'דיבור המתחיל',
  leadFmt: 'עיצוב דיבור המתחיל',
  cols: 'טורים',
  startOn: 'תחילת כותרת',
  keepLines: 'שורות אחרי כותרת',
  name: 'שם',
  next: 'סגנון הבא',
  deco: 'צורת כותרת',
  num: 'מספור',
  tabs: 'טאבים',
  lang: 'שפה'
}
const display = x =>
  typeof x === 'boolean'
    ? x
      ? 'כן'
      : 'לא'
    : x == null || x === ''
      ? 'ברירת מחדל'
      : { right: 'ימין', left: 'שמאל', center: 'מרכז', justify: 'מיושר', until: 'עד נקודה' }[x] || String(x)
export function draftSummary(editor) {
  const summary = el('div', { class: 'style-draft-changes', role: 'status' })
  let saved = structuredClone(editor.draft)
  const refresh = () => {
    summary.replaceChildren()
    const changes = Object.keys(names).filter(k => JSON.stringify(saved[k]) !== JSON.stringify(editor.draft[k]))
    summary.hidden = !changes.length
    for (const k of changes) {
      const field = editor.draft[k]
      const values = ['deco', 'num', 'startOn', 'next', 'leadFmt', 'tabs', 'lang'].includes(k)
        ? ' השתנה'
        : ' · ' + display(saved[k]) + ' ← ' + display(field)
      summary.append(el('span', {}, names[k] + values))
    }
  }
  refresh()
  return {
    summary,
    refresh,
    commit: () => {
      saved = structuredClone(editor.draft)
      refresh()
    }
  }
}
