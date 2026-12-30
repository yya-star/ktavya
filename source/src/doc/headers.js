// @ts-check
// כותרת עליונה כמו ב־Word – שונה בעמודים זוגיים ואי־זוגיים, ועמוד ראשון שונה (בלי כותרת ומספר עמוד
// בעמוד הראשון של החיבור ושל כל מקטע/פרק שמתחיל בעמוד חדש). הטקסט יכול לכלול {פרק} (הכותרת הנוכחית) ו־{שם} (שם החיבור).
// ברירת המחדל – בלי שינוי: כל עוד hdrOdd / hdrEven / hdrDiffOddEven / hdrFirst לא הוגדרו, הכותרת לפי headerText כמו קודם.
// משמש את layout/flow/pagefinish.js (עימוד), ui/dialogs/headers.js (חלון) ו־io/export/docx.js (STYLEREF, titlePg, evenAndOddHeaders).

import { cssFont } from './schema.js'

export const HEADER_TOKENS = { chapter: '{פרק}', title: '{שם}' }

// גופן וגודל הכותרות ומספר העמוד (P.hfFont, P.hfSize בנקודות). סגנון על האלמנט עצמו, כדי שיעבור עם העותק להדפסה
export function hfFontStyle(P) {
  const s = {}
  if (P?.hfFont) s.fontFamily = cssFont(P.hfFont) + ',serif'
  if (P?.hfSize > 0) s.fontSize = P.hfSize + 'pt'
  return s
}

export const customHeaders = P => !!(P && (P.hdrOdd != null || P.hdrEven != null || P.hdrDiffOddEven || P.hdrFirst))

// התבנית לעמוד (null = בלי כותרת בעמוד הזה)
export function headerTemplate(P, { odd, first }) {
  if (P.hdrFirst && first) return null
  if (!P.hdrDiffOddEven || odd)
    return (
      P.hdrOdd ??
      (P.headerText && !['auto', 'book', 'title'].includes(P.headerText) ? P.headerText : HEADER_TOKENS.chapter)
    )
  return P.hdrEven ?? HEADER_TOKENS.title
}

export function fillHeader(tpl, { chapter, title }) {
  if (tpl == null) return null
  return tpl
    .split(HEADER_TOKENS.chapter)
    .join(chapter || title || '')
    .split(HEADER_TOKENS.title)
    .join(title || '')
    .trim()
}

// לייצוא: חלקי הטקסט והשדות (kind: text | chapter | title)
export function headerParts(tpl) {
  if (tpl == null) return []
  const out = [],
    re = /\{פרק\}|\{שם\}/g
  let last = 0,
    m
  while ((m = re.exec(tpl))) {
    if (m.index > last) out.push({ kind: 'text', text: tpl.slice(last, m.index) })
    out.push({ kind: m[0] === HEADER_TOKENS.chapter ? 'chapter' : 'title' })
    last = m.index + m[0].length
  }
  if (last < tpl.length) out.push({ kind: 'text', text: tpl.slice(last) })
  return out
}

/** האזורים כפי שהם מוצגים בחלון כשאין עדיין אזורים: מתוך הכותרת ומספר העמוד הרגילים */
export function zonesFromClassic(P) {
  const own = P.headerText === 'title' && P.hdrOdd == null ? '{שם}' : null,
    head = P.header ? (own ?? (headerTemplate(P, { odd: true, first: false }) || '')) : '',
    headEven = P.header ? headerTemplate(P, { odd: false, first: false }) || '' : ''
  const num = P.pageNum && P.pageNum !== 'none' ? '{עמוד}' : ''
  const top = [[], []].map(() => ['', '', ''])
  const bottom = [[], []].map(() => ['', '', ''])
  top[0][1] = head
  top[1][1] = headEven
  const at = (P.pageNum || '').endsWith('outer') ? [2, 0] : (P.pageNum || '').endsWith('inner') ? [0, 2] : [1, 1]
  const into = (P.pageNum || '').startsWith('top') ? top : bottom
  into[0][at[0]] = into[0][at[0]] ? into[0][at[0]] + ' ' + num : num
  into[1][at[1]] = into[1][at[1]] ? into[1][at[1]] + ' ' + num : num
  return { top: { odd: top[0], even: top[1] }, bottom: { odd: bottom[0], even: bottom[1] } }
}

// שלושת האזורים עצמם – doc/headerzones.js
export * from './headerzones.js'
