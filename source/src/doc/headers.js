// @ts-check
// כותרת עליונה כמו ב־Word – שונה בעמודים זוגיים ואי־זוגיים, ועמוד ראשון שונה (בלי כותרת ומספר עמוד
// בעמוד הראשון של החיבור ושל כל מקטע/פרק שמתחיל בעמוד חדש). הטקסט יכול לכלול {פרק} (הכותרת הנוכחית) ו־{שם} (שם החיבור).
// ברירת המחדל – בלי שינוי: כל עוד hdrOdd / hdrEven / hdrDiffOddEven / hdrFirst לא הוגדרו, הכותרת לפי headerText כמו קודם.
// משמש את layout/flow/pagefinish.js (עימוד), ui/dialogs/headers.js (חלון) ו־io/export/docx.js (STYLEREF, titlePg, evenAndOddHeaders).

export const HEADER_TOKENS = { chapter: '{פרק}', title: '{שם}' }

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
