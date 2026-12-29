// חלקים משותפים לחלון של יוצר התבניות (../layoutmaker.js) וליוצר בשלבים (../layoutwizard.js):
// שאלות וכפתורי בחירה, ערכי הבחירה הפשוטה, סוג המנוע לפי מקומות המדורים, ושמירת הטיוטה כתבנית
import { el } from '../../../util.js'
import { TEMPLATES } from '../../../doc/model.js'
import { layoutToRecord } from '../../../doc/mylayout.js'
import { myLayouts, myLayoutById, saveMyLayout, deleteMyLayout } from '../../../io/layoutstore.js'
import { confirmDlg, toast } from '../../dom.js'

export const SIDE = new Set(['inner', 'outer', 'right', 'left'])
export const MARGINS = [
  ['narrow', 'צרים', { top: 15, bottom: 15, inner: 17, outer: 13 }],
  ['normal', 'רגילים', { top: 20, bottom: 20, inner: 22, outer: 18 }],
  ['wide', 'רחבים', { top: 25, bottom: 25, inner: 28, outer: 22 }]
]
export const PAGE_NUMS = [
  ['bottom-center', 'למטה במרכז'],
  ['bottom-outer', 'למטה בצד החיצוני'],
  ['top-outer', 'למעלה בכותרת'],
  ['', 'בלי מספר']
]
export const SIZES = [
  ['small', 'קטנות', 9],
  ['normal', 'רגילות', 10.5],
  ['big', 'גדולות', 12]
]
// מקום המדור: [ערך, שם, ציור – איפה האזור הצבוע בדף]
const zonePic = (x, y, w, h) =>
  `<svg viewBox="0 0 22 28" width="22" height="28" aria-hidden="true"><rect x=".5" y=".5" width="21" height="27" rx="1.5" fill="none" stroke="currentColor" opacity=".5"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="var(--acc)"/></svg>`
export const PLACES = [
  ['bottom', 'למטה', zonePic(3, 18, 16, 7)],
  ['inner', 'בצד הפנימי', zonePic(14, 3, 5, 14)],
  ['outer', 'בצד החיצוני', zonePic(3, 3, 5, 14)],
  ['margin', 'בשוליים', zonePic(0.8, 3, 1.8, 14)],
  ['end', 'בסוף החיבור', zonePic(3, 10, 16, 2)],
  ['hidden', 'לא מודפס', zonePic(0, 0, 0, 0)]
]
/** הבחירה הקרובה ביותר לגודל האותיות של המדור */
export const sizeOf = s =>
  SIZES.reduce((a, b) => (Math.abs(b[2] - (s.fontSize || 10.5)) < Math.abs(a[2] - (s.fontSize || 10.5)) ? b : a))[0]

/** נשאר מקום לטקסט בין השוליים; אותו גבול כמו בבדיקת התבנית בשמירה (doc/mylayout.js) */
export const fits = P => P.w - P.inner - P.outer >= 30 && P.h - P.top - P.bottom >= 30

/** סוג המנוע מתאים למקומות המדורים: פירוש בצד – שולחן ערוך (או גמרא אם התחילו ממנה); בלי צד – משנה ברורה או רגיל */
export function fitKind(L) {
  const sides = L.sections.some(s => SIDE.has(s.position) && s.systems?.length)
  if (sides) return L.template === 'gemara' ? 'gemara' : 'sa'
  return L.template === 'sa' || L.template === 'gemara' ? 'mb' : L.template
}

export function choice(items, value, onPick, cls = '') {
  return el(
    'div',
    { class: 'lw-choice ' + cls, role: 'radiogroup' },
    ...items.map(([k, name, pic]) =>
      el(
        'button',
        {
          type: 'button',
          role: 'radio',
          class: k === value ? 'on' : '',
          'aria-checked': String(k === value),
          onclick: () => onPick(k)
        },
        pic ? el('span', { class: 'lw-pic', html: pic }) : null,
        el('span', {}, name)
      )
    )
  )
}
export const question = (text, ...rest) => el('div', { class: 'lw-q' }, el('div', { class: 'lw-qt' }, text), ...rest)

/** שמירת הטיוטה כתבנית בשם. אותו שם כמו התבנית שממנה התחילו – עדכון שלה; שם אחר – תבנית חדשה.
 * look – המראה שנשמר איתה, כמו ב־layoutToRecord
 * @returns {Promise<any>} התבנית שנשמרה, או null כשלא נשמרה (עם הודעה) */
export async function saveDraft(systems, draft, name, look, cover) {
  const n = name.trim()
  if (!n) return (toast('צריך שם לתבנית.'), null)
  const L = { ...draft, template: fitKind(draft) }
  if (L.mine && (L.mine.name !== n || myLayoutById(L.mine.id)?.plugin)) delete L.mine
  const clash = myLayouts().find(r => r.name === n && !r.plugin && r.id !== L.mine?.id)
  if (clash && !(await confirmDlg('שמירת תבנית', 'כבר יש תבנית בשם "' + n + '". להחליף אותה?', 'החלפה', true)))
    return null
  const about = 'מבוססת על ' + (TEMPLATES[L.template]?.name || '')
  const rec = layoutToRecord({ systems, layout: L }, n, about, look, cover)
  try {
    // התבנית שמוחלפת נמחקת רק אחרי שהחדשה נשמרה
    const saved = saveMyLayout(rec)
    if (clash) deleteMyLayout(clash.id)
    return saved
  } catch (e) {
    toast(e.message)
    return null
  }
}
