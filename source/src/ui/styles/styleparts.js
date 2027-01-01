// רכיבים משותפים לחלון הסגנון ולחלון "הגדרות פסקה" – אותו שם, אותן אפשרויות ואותו סדר בשני החלונות
import { el } from '../../util.js'
import { fontSelect } from '../../doc/fonts.js'
import { row, sel } from '../dialogs/controls.js'
import { shownChars } from '../../doc/leadto.js'
import { hangOf } from '../../doc/hangindent.js'

export const ALIGN_OPTS = [
  ['justify', 'לשני הצדדים'],
  ['right', 'לימין'],
  ['center', 'למרכז'],
  ['left', 'לשמאל']
]

// טורים לסגנון – כל רצף פסקאות בסגנון נכנס לטורים (בתבנית "רגיל"; ב־Word – מקטע רציף לפני ואחרי).
// לכותרת – "ברוחב מלא" = הכותרת מעל הטורים (והטורים שלפניה מתאזנים)
export const styleColOpts = para => [
  ['', para ? 'כמו המקטע' : 'בתוך הטור'],
  ['1', para ? 'טור אחד' : 'ברוחב מלא, מעל הטורים'],
  ...[2, 3, 4, 5, 6].map(k => [String(k), ['', '', 'שני', 'שלושה', 'ארבעה', 'חמישה', 'שישה'][k] + ' טורים'])
]

// כמה מילים בראש הפסקה מקבלות את עיצוב הדיבור המתחיל: '' / '1'…'6' / 'until' (עד תו לבחירה, leadfield.js).
// inherit – לפסקה בודדת: '' = לפי הסגנון, '0' = בלי
export function leadCountSel(value, on, inherit = null) {
  const opts = [
    ...(inherit != null ? [['', 'לפי הסגנון' + (inherit ? ' (' + inherit + ')' : '')]] : []),
    [inherit != null ? '0' : '', 'בלי'],
    ...[1, 2, 3, 4, 5, 6].map(k => [String(k), k === 1 ? 'מילה אחת' : k + ' מילים']),
    ['until', 'עד תו לבחירה']
  ]
  // חיבור ישן יכול לשמור יותר מ־6 מילים – שיופיע ולא ייעלם
  if (+value > 6) opts.splice(opts.length - 1, 0, [String(value), value + ' מילים'])
  const s = sel(opts, value, on)
  s.setAttribute('aria-label', 'דיבור המתחיל')
  return s
}
export const leadCountName = st =>
  st?.leadEnd ? 'עד ' + shownChars(st.leadEnd) : st?.lead ? (st.lead === 1 ? 'מילה אחת' : st.lead + ' מילים') : 'בלי'

/** שם ההזחה התלויה לפי הטקסט, או '' כשהערך הוא הזחה אחרת */
export function hangName(value) {
  const hang = hangOf(value)
  if (!hang) return ''
  return hang.lead ? 'הזחה תלויה מסוף דיבור המתחיל' : 'הזחה תלויה אחרי ' + shownChars(hang.chars)
}

// עיצוב הדיבור המתחיל בסגנון: הדגשה, גופן, גודל (%). ריק – לפי סגנון התו "מילה פותחת" (editor/plugins.js leadLook).
// מחזיר שורת טופס [תווית, שדות]
export function leadLookCtl(fmt, onChange) {
  const cur = { ...fmt }
  const emit = () => onChange({ ...cur })
  const bold = sel(
    [
      ['', 'לפי "מילה פותחת"'],
      ['1', 'מודגש'],
      ['0', 'לא מודגש']
    ],
    cur.bold == null ? '' : cur.bold ? '1' : '0',
    v => {
      if (v === '') delete cur.bold
      else cur.bold = v === '1'
      emit()
    }
  )
  bold.setAttribute('aria-label', 'הדגשת הדיבור המתחיל')
  const font = fontSelect(
    { current: cur.font || '', empty: 'לפי "מילה פותחת"', attrs: { 'aria-label': 'גופן הדיבור המתחיל' } },
    v => {
      if (v) cur.font = v
      else delete cur.font
      emit()
    }
  )
  const size = el('input', {
    type: 'number',
    min: 0,
    max: 300,
    step: 5,
    value: cur.scale ? Math.round(cur.scale * 100) : '',
    placeholder: '100',
    'aria-label': 'גודל הדיבור המתחיל (%)'
  })
  size.addEventListener('change', () => {
    const v = +size.value
    if (v > 0 && v !== 100) cur.scale = v / 100
    else delete cur.scale
    emit()
  })
  // כותרת קטנה לכל שדה: בלעדיה שתי הבחירות "לפי 'מילה פותחת'" נראות זהות
  const part = (caption, control) => el('div', {}, el('span', {}, caption), control)
  return row(
    'עיצוב',
    el('div', { class: 'lead-look' }, part('הדגשה', bold), part('גופן', font), part('גודל (%)', size))
  )
}
