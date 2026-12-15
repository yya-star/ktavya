// @ts-check
// כללי עימוד לפי כוונה (docs/NEXT-PLANS.md, סעיף 1) – כלל אחד לשני המנועים:
// עימוד הספר (layout/flow/records.js) ודפי הכתיבה בפריסת הדפסה (ui/pages/pagewrite/measure.js).
//  - כותרת שמתחילה עמוד: בסגנון הכותרת (styles.heading[n].startOn = 'page' | 'odd' | 'even' | 'none'),
//    ואם לא נקבע בסגנון – "פתיחת פרק" של החיבור (layout.chapterStart, mode + עד איזו רמה).
//  - לפחות N שורות אחרי הכותרת באותו עמוד (styles.heading[n].keepLines; 0 = הכלל הרגיל: כותרת לא אחרונה בעמוד).

export const START_ON = [
  ['', 'כרגיל (לפי "פתיחת פרק")'],
  ['none', 'בהמשך העמוד'],
  ['page', 'בעמוד חדש'],
  ['odd', 'בעמוד אי־זוגי (כמו פתיחת ספר)'],
  ['even', 'בעמוד זוגי']
]

/** @param {any} meta @param {import('prosemirror-model').Node} block @returns {'page' | 'odd' | 'even' | null} */
export function headingStart(meta, block) {
  if (block.type.name !== 'heading') return null
  const own = meta?.styles?.heading?.[block.attrs.level]?.startOn
  if (own) return own === 'none' ? null : own
  const cs = meta?.layout?.chapterStart
  if (cs && cs.mode && cs.mode !== 'none' && block.attrs.level <= (cs.level || 1)) return cs.mode
  return null
}

/** @param {any} meta @param {import('prosemirror-model').Node} block */
export function headingKeepLines(meta, block) {
  if (block.type.name !== 'heading') return 0
  return Math.max(0, Math.min(10, +meta?.styles?.heading?.[block.attrs.level]?.keepLines || 0))
}

/** עמוד במספר k (מ־0) הוא אי־זוגי? לפי מספר העמוד הראשון (layout.page.firstPage) */
export const pageIsOdd = (meta, k) => (k + (meta?.layout?.page?.firstPage || 1)) % 2 === 1

/** חריגות ידניות בעימוד – כדי שיהיה קל למצוא ולנקות: מעבר עמוד, "מתחילה בעמוד חדש"/נעילה, "שורות לעמוד הבא" (nudge).
 * @param {import('prosemirror-model').Node} doc @returns {{ kind: string, pos: number }[]} */
export function manualBreaks(doc) {
  const out = []
  doc.forEach((n, pos) => {
    if (n.type.name === 'page_break') out.push({ kind: 'מעבר עמוד', pos })
    else if (n.attrs?.breakBefore === 'lock') out.push({ kind: 'נעילת עמוד', pos })
    else if (n.attrs?.breakBefore) out.push({ kind: 'פסקה שמתחילה בעמוד חדש', pos })
    if (n.attrs?.nudge) out.push({ kind: 'שורות שהועברו לעמוד הבא', pos })
  })
  return out
}
