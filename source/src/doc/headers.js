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

// ---------- כותרת עליונה ותחתונה בשלושה אזורים (ימין, מרכז, שמאל) ----------
// P.hfZones = { top: { odd: [ימין, מרכז, שמאל], even: [...] }, bottom: {...} }. כשהוא מוגדר הוא קובע את הכותרות ואת מספר
// העמוד (שדה {עמוד} באחד האזורים); hdrDiffOddEven ו־hdrFirst חלים גם עליו. P.hfPrev – ההגדרות הרגילות שנשמרו, לחזרה.
export const ZONE_FIELDS = [
  ['{עמוד}', 'מספר העמוד'],
  ['{עמודים}', 'מספר העמודים'],
  ['{פרק}', 'הכותרת הנוכחית'],
  ['{כותרת 1}', 'כותרת 1 הנוכחית'],
  ['{כותרת 2}', 'כותרת 2 הנוכחית'],
  ['{שם}', 'שם החיבור']
]
const ZONE_RE = /\{עמוד\}|\{עמודים\}|\{פרק\}|\{כותרת 1\}|\{כותרת 2\}|\{שם\}/g
const ZONE_KIND = {
  '{עמוד}': 'page',
  '{עמודים}': 'pages',
  '{פרק}': 'chapter',
  '{כותרת 1}': 'h1',
  '{כותרת 2}': 'h2',
  '{שם}': 'title'
}

export const zonesOn = P => !!P?.hfZones

const blank = z => !z || z.every(s => !String(s || '').trim())

/** האזורים לעמוד: { top: [3] | null, bottom: [3] | null } (null = כלום בעמוד הזה) */
export function zonesFor(P, { odd, first }) {
  const Z = P.hfZones
  if (!Z || (P.hdrFirst && first)) return { top: null, bottom: null }
  const pick = part => {
    const z = !P.hdrDiffOddEven || odd ? part?.odd : part?.even
    return blank(z) ? null : z
  }
  return { top: pick(Z.top), bottom: pick(Z.bottom) }
}

/** חלקי אזור: טקסט ושדות (kind: text | page | pages | chapter | h1 | h2 | title) – לציור ולייצוא */
export function zoneParts(tpl) {
  const out = []
  if (!tpl) return out
  let last = 0,
    m
  ZONE_RE.lastIndex = 0
  while ((m = ZONE_RE.exec(tpl))) {
    if (m.index > last) out.push({ kind: 'text', text: tpl.slice(last, m.index) })
    out.push({ kind: ZONE_KIND[m[0]] })
    last = m.index + m[0].length
  }
  if (last < tpl.length) out.push({ kind: 'text', text: tpl.slice(last) })
  return out
}

/** ctx = { page, pages, chapter, h1, h2, title } */
export function fillZone(tpl, ctx) {
  return zoneParts(tpl)
    .map(p => (p.kind === 'text' ? p.text : p.kind === 'chapter' ? ctx.chapter || ctx.title || '' : ctx[p.kind] || ''))
    .join('')
    .trim()
}

/** ההגדרות הרגילות שמקבילות לאזורים: כותרת כשיש משהו למעלה, ושורה למטה כשיש משהו למטה – כדי שהגוף ישאיר להן מקום */
export function setZones(P, Z) {
  if (!P.hfZones) P.hfPrev = { header: P.header, pageNum: P.pageNum }
  P.hfZones = Z
  const any = part => !blank(part?.odd) || (P.hdrDiffOddEven && !blank(part?.even))
  P.header = any(Z.top)
  P.pageNum = any(Z.bottom) ? 'bottom-center' : 'none'
}

export function clearZones(P) {
  if (!P.hfZones) return
  if (P.hfPrev) {
    P.header = P.hfPrev.header
    P.pageNum = P.hfPrev.pageNum
  }
  delete P.hfZones
  delete P.hfPrev
}

/** האזורים כפי שהם מוצגים בחלון כשאין עדיין אזורים: מתוך הכותרת ומספר העמוד הרגילים */
export function zonesFromClassic(P) {
  const head = P.header ? headerTemplate(P, { odd: true, first: false }) || '' : ''
  const headEven = P.header ? headerTemplate(P, { odd: false, first: false }) || '' : ''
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
