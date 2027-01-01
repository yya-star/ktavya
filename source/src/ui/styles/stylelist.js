// רשימת הסגנונות לבחירה – פשוטה וברורה:
// קודם הסגנונות שבשימוש במסמך, אחריהם השאר; שמות מוכרים של Word בעברית; תיאור קצר לכל סגנון (גופן, גודל, יישור, הזחה);
// "סגנון חדש מהפסקה" – stylenew.js
import { shownChars } from '../../doc/leadto.js'
import { hangName } from './styleparts.js'
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { cssFont } from '../../doc/schema.js'
import { styleKeyOf } from '../../editor/styleselect.js'

const WORD_NAMES = {
  normal: 'רגיל',
  title: 'כותרת המסמך',
  subtitle: 'כותרת משנה',
  quote: 'ציטוט',
  'intense quote': 'ציטוט בולט',
  'list paragraph': 'פסקת רשימה',
  'no spacing': 'ללא מרווח',
  'body text': 'גוף טקסט',
  'body text 2': 'גוף טקסט 2',
  'body text 3': 'גוף טקסט 3',
  'body text indent': 'גוף טקסט עם הזחה',
  'footnote text': 'טקסט הערת שוליים',
  'endnote text': 'טקסט הערת סיום',
  caption: 'כיתוב',
  header: 'כותרת עליונה',
  footer: 'כותרת תחתונה',
  'plain text': 'טקסט רגיל',
  'block text': 'טקסט בלוק',
  'normal (web)': 'רגיל (אינטרנט)',
  'toc heading': 'כותרת תוכן עניינים',
  'balloon text': 'טקסט בלונים'
}
export function displayName(st, id) {
  const n = (st && st.name) || id || ''
  const k = n.toLowerCase().trim()
  if (WORD_NAMES[k]) return WORD_NAMES[k]
  let m = /^heading (\d)$/.exec(k)
  if (m) return 'כותרת ' + m[1]
  m = /^toc (\d)$/.exec(k)
  if (m) return 'תוכן עניינים ' + m[1]
  return n
}

export function usedStyles(doc = docState.view?.state.doc) {
  const used = new Set()
  doc?.descendants(n => {
    const key = styleKeyOf(n)
    if (key) used.add(key)
    return n.isBlock && !n.isTextblock
  })
  return used
}

// סגנונות תו בשימוש (שמות הסימונים שמופיעים בטקסט) – כדי ש"רק בשימוש" לא יסתיר אותם
export function usedCharStyles(doc = docState.view?.state.doc) {
  const used = new Set()
  doc?.descendants(n => {
    // סגנון טקסט בשם חופשי – לפי המזהה שלו
    if (n.isText) for (const m of n.marks) used.add(m.type.name === 'wchar' ? 't:' + m.attrs.id : m.type.name)
  })
  return used
}

const ALIGN = {
  justify: 'מיושר לשני הצדדים',
  center: 'ממורכז',
  right: 'לימין',
  left: 'לשמאל',
  start: 'לימין',
  end: 'לשמאל'
}
export function describe(st) {
  if (!st) return ''
  const a = []
  if (st.font) a.push(st.font)
  if (st.size) a.push(st.size + ' נק׳')
  if (st.bold) a.push('מודגש')
  if (st.italic) a.push('נטוי')
  if (st.underline) a.push('קו תחתון')
  if (st.align && ALIGN[st.align]) a.push(ALIGN[st.align])
  if (st.indent) a.push('הזחה ' + st.indent)
  if (st.firstIndent > 0) a.push('הזחת שורה ראשונה')
  if (st.firstIndent < 0) a.push('הזחה תלויה')
  if (st.indent2) a.push(hangName(st.indent2) || 'הזחת שורה שנייה')
  if (st.leadEnd) a.push('דיבור המתחיל עד ' + shownChars(st.leadEnd))
  else if (st.lead) a.push('מילה פותחת מודגשת')
  if (st.lineExact) a.push('שורה ' + st.lineExact + ' נק׳')
  else if (st.lh) a.push('ריווח ' + st.lh)
  if (st.spaceBefore) a.push(st.spaceBefore + ' נק׳ לפני')
  if (st.spaceAfter) a.push(st.spaceAfter + ' נק׳ אחרי')
  if (st.border || st.edges) a.push('גבולות')
  if (st.shade || st.bg) a.push('הצללה')
  if (st.tabs) a.push('תחנות טאב')
  return a.join(' · ')
}

// כל הסגנונות: [{ id, name, st, kind:'para'|'heading', used, desc }]
export function styleEntries() {
  const S = docState.meta?.styles
  if (!S) return []
  const used = usedStyles(),
    out = []
  for (const [id, st] of Object.entries(S.para)) {
    if (id === 'note') continue
    out.push({ id, name: displayName(st, id), st, kind: 'para', used: used.has(id), desc: describe(st) })
  }
  for (const l of [1, 2, 3, 4]) {
    if (docState.meta.word && wordHeadingStyle(l) && !used.has('h' + l)) continue // במסמך Word: הכותרת של Word עצמו
    const h = S.heading[l] || {}
    out.push({
      id: 'h' + l,
      name: 'כותרת ' + l + (docState.meta.word && wordHeadingStyle(l) ? ' (רמת מתאר)' : ''),
      st: h,
      kind: 'heading',
      used: used.has('h' + l),
      desc: describe({ ...h, bold: h.bold !== false })
    })
  }
  return out
}

export function fillStyleSelect(select, cur) {
  select.textContent = ''
  const all = styleEntries()
  const opt = e =>
    el(
      'option',
      {
        value: e.id,
        title: e.desc,
        style: { fontFamily: e.st?.font ? cssFont(e.st.font) : null, fontWeight: e.kind === 'heading' ? 700 : null }
      },
      e.name
    )
  const used = all.filter(e => e.used),
    rest = all.filter(e => !e.used)
  if (used.length) {
    const g = el('optgroup', { label: 'בשימוש במסמך' })
    used.forEach(e => g.append(opt(e)))
    select.append(g)
  }
  if (rest.length) {
    const g = el('optgroup', { label: used.length ? 'עוד סגנונות' : 'סגנונות' })
    rest.forEach(e => g.append(opt(e)))
    select.append(g)
  }
  select.append(el('option', { value: '__new' }, '＋ סגנון חדש מהפסקה…'))
  if (cur != null) select.value = cur
}

// במסמך Word: סגנון הכותרת של המסמך (heading N), אם יש
export function wordHeadingStyle(l) {
  const P = docState.meta?.styles.para || {}
  return (
    Object.keys(P).find(
      k => P[k]?.word && /^heading\s*\d$/i.test((P[k].name || '').trim()) && +P[k].name.trim().slice(-1) === l
    ) || null
  )
}
