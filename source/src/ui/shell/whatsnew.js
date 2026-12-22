// "מה חדש" אחרי עדכון, וסיור היכרות קצר בהפעלה הראשונה. שניהם מוצעים בהודעה קטנה (לא חלון שחוסם את העבודה).
import { userPrefs } from '../../ctx/prefs.js'
import { el } from '../../util.js'
import { dialog, toast } from '../dom.js'
import { APP_VERSION } from './titlebar.js'

import { WHATS_NEW } from './whatsnew-data.js'
export { WHATS_NEW }

export function whatsNewDialog(from) {
  const vers = Object.keys(WHATS_NEW).filter(v => !from || cmpVer(v, from) > 0)
  const body = el(
    'div',
    { class: 'whatsnew' },
    ...(vers.length ? vers : [APP_VERSION]).flatMap(v => [
      el('h3', {}, 'גרסה ' + v),
      el('ul', {}, ...(WHATS_NEW[v] || []).map(t => el('li', {}, t)))
    ])
  )
  dialog({
    title: 'מה חדש ברושם',
    body,
    buttons: [
      { label: 'סיור היכרות', click: () => setTimeout(startTour, 200) },
      { label: 'סגירה', cls: 'pri' }
    ]
  })
}
// מ־0.3.72 מספרי הגרסה בקידומת 0. – 3.71 ו־0.3.71 הם אותה גרסה
const cmpVer = (a, b) => {
  const parts = v => String(v).replace(/^0\./, '').split('.').map(Number)
  const x = parts(a),
    y = parts(b)
  return x[0] - y[0] || (x[1] || 0) - (y[1] || 0) || (x[2] || 0) - (y[2] || 0)
}

// בהפעלה: מי שעדכן – הודעה עם "מה חדש"; מי שפותח בפעם הראשונה – הצעה לסיור
export function offerOnStartup() {
  const seen = userPrefs.prefs.seenVersion
  if (seen === APP_VERSION) return
  userPrefs.prefs.seenVersion = APP_VERSION
  userPrefs.savePrefs()
  if (navigator.webdriver) return // בדיקות אוטומטיות
  if (seen)
    toast('רושם עודכן לגרסה ' + APP_VERSION + '.', [{ label: 'מה חדש?', run: () => whatsNewDialog(seen) }], 12000)
  else if (!userPrefs.prefs.toured) toast('ברוכים הבאים לרושם!', [{ label: 'סיור קצר (דקה)', run: startTour }], 15000)
}

// ---------- סיור ----------
const STEPS = [
  {
    sel: '.ribbon-tabs',
    text: 'כאן הלשוניות: בית (גופן, פסקה, סגנון), עיצוב תורני, כותרות, הוספה, ביאורים, עימוד ספר, סקירה ותצוגה.'
  },
  {
    sel: '.ribbon-tabs .note-strip, .note-strip',
    text: 'כפתורי הביאורים: לחיצה מוסיפה ביאור במקום הסמן, לכל מערכת כפתור משלה (ביאור, הרחבה, מקורות...).'
  },
  { sel: '.ky-doc, .paper', text: 'כאן כותבים. הכותרות, הסעיפים והביאורים מתעמדים לבד לפי התבנית שבחרת.' },
  {
    sel: '.status-controls button:nth-of-type(n)',
    find: () => [...document.querySelectorAll('.status-controls button')].find(b => /על הדף/.test(b.textContent)),
    text: '"על הדף": כותבים ומתקנים ישירות בעמודי הספר, כמו שיודפסו. "כתיבה ועימוד" מראה את העמודים לצד הכתיבה.'
  },
  { sel: '.side-toggle', text: 'חלונית הצד: מבנה החיבור (קפיצה לכותרות), רשימת הביאורים והסגנונות.' },
  { sel: '.rtab-ic', text: '⌘ (או F2): חיפוש כל פקודה בשמה. ⚙: הגדרות. בהצלחה!' }
]
let tourEl = null
export function startTour() {
  endTour()
  userPrefs.prefs.toured = true
  userPrefs.savePrefs()
  let i = 0
  const ring = el('div', { class: 'tour-ring' })
  const box = el('div', { class: 'tour-box', role: 'dialog', 'aria-live': 'polite' })
  tourEl = el('div', { class: 'tour' }, ring, box)
  document.body.append(tourEl)
  const show = () => {
    const s = STEPS[i]
    const t =
      (s.find && s.find()) ||
      [...document.querySelectorAll(s.sel)].find(x => x instanceof HTMLElement && x.offsetParent)
    if (!t) {
      if (i < STEPS.length - 1) {
        i++
        return show()
      }
      return endTour()
    }
    const r = t.getBoundingClientRect()
    Object.assign(ring.style, {
      left: r.left - 4 + 'px',
      top: r.top - 4 + 'px',
      width: r.width + 8 + 'px',
      height: Math.min(r.height, innerHeight - 40) + 8 + 'px'
    })
    box.replaceChildren(
      el('div', { class: 'tour-n' }, i + 1 + ' / ' + STEPS.length),
      el('p', {}, s.text),
      el(
        'div',
        { class: 'tour-btns' },
        i > 0
          ? el(
              'button',
              {
                class: 'btn sm',
                onclick: () => {
                  i--
                  show()
                }
              },
              'הקודם'
            )
          : null,
        el(
          'button',
          {
            class: 'btn sm pri',
            onclick: () => {
              if (i < STEPS.length - 1) {
                i++
                show()
              } else endTour()
            }
          },
          i < STEPS.length - 1 ? 'הבא' : 'סיום'
        ),
        el('button', { class: 'btn sm', onclick: endTour }, 'דילוג')
      )
    )
    const below = r.bottom + 170 < innerHeight
    const top = below ? Math.min(r.bottom + 12, innerHeight - 170) : Math.max(10, r.top - 170)
    const left = Math.max(10, Math.min(innerWidth - 340, r.left + r.width / 2 - 160))
    Object.assign(box.style, { top: top + 'px', left: left + 'px' })
  }
  tourEl.addEventListener('keydown', e => {
    if (e.key === 'Escape') endTour()
  })
  show()
  box.querySelector('.pri')?.focus()
}
export function endTour() {
  tourEl?.remove()
  tourEl = null
}
