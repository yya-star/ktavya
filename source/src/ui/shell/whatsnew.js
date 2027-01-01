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
  const parts = v => {
    const [version, rc] = String(v).replace(/^0\./, '').split('-rc.')
    const [major, minor = 0, patch = 0] = version.split('.').map(Number)
    return [major, minor, patch, rc ? Number(rc) : Number.MAX_SAFE_INTEGER]
  }
  const x = parts(a),
    y = parts(b)
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3]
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
    find: () => [...document.querySelectorAll('.status-controls button')].find(b => b.dataset.view === 'onpage'),
    text: '"Word": כותבים בדפים רגילים. "רושם": כותבים ומתקנים ישירות בעמודי הספר, כמו שיודפסו. "זה לצד זה" מראה את שניהם.'
  },
  { sel: '.side-toggle', text: 'חלונית הצד: מבנה החיבור (קפיצה לכותרות), רשימת הביאורים והסגנונות.' },
  { sel: '.rtab-ic, .tb-search', text: '⌘ (או F2): חיפוש כל פקודה בשמה. ⚙: הגדרות. בהצלחה!' }
]
// היעדים תלויים בסידור הלשוניות ובתצוגה הפעילה. לא מפנים לכפתור סמוך אם כלי מוסתר.
const guidedSteps = [
  { sel: '.ribbon-tabs', text: 'בחרו לשונית לפי המשימה. בתפריט קובץ אפשר לפתוח חיבור, לשמור, להדפיס ולייצא.' },
  { sel: '.note-strip:not(.collapsed)', text: 'להוספת ביאור במקום הסמן לחצו על הכפתור של מערכת הביאורים הרצויה.' },
  {
    sel: '.ky-doc, .paper',
    text: 'כאן כותבים. לשמירה בקובץ לחצו Ctrl+S. טיוטה מקומית אינה מחליפה שמירה בקובץ.'
  },
  {
    sel: '.status-controls .view-seg button[data-view="split"]',
    text: 'זה לצד זה (F6) מציגה את עמודי הספר לצד אזור הכתיבה.'
  },
  { sel: '.side-toggle', text: 'פתחו את חלונית הצד כדי לקפוץ לכותרת, למצוא ביאור או לבחור סגנון.' },
  {
    sel: '.rtab[title*="F2"], .tb-search',
    text: 'לא מוצאים כלי? לחצו F2 והקלידו את שם הפעולה. מכאן אפשר גם להריץ אותה.'
  }
]
const target = s =>
  [...document.querySelectorAll(s.sel)].find(x => {
    if (!(x instanceof HTMLElement) || !x.getClientRects().length) return false
    if (x.checkVisibility && !x.checkVisibility({ visibilityProperty: true })) return false
    const r = x.getBoundingClientRect()
    return r.width && r.height && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
  })
let returnFocus = null
let tourEl = null
export function startTour() {
  endTour()
  userPrefs.prefs.toured = true
  userPrefs.savePrefs()
  const guided = userPrefs.prefs.uxFiles !== false
  const steps = guided ? guidedSteps.filter(target) : STEPS
  if (!steps.length) return
  if (guided) returnFocus = document.activeElement
  let i = 0
  const ring = el('div', { class: 'tour-ring' })
  const box = el('div', { class: 'tour-box', role: 'dialog', 'aria-label': 'סיור היכרות', 'aria-live': 'polite' })
  tourEl = el('div', { class: 'tour' }, ring, box)
  document.body.append(tourEl)
  const show = (direction = 1) => {
    const s = steps[i]
    const t = guided
      ? target(s)
      : (s.find && s.find()) ||
        [...document.querySelectorAll(s.sel)].find(x => x instanceof HTMLElement && x.offsetParent)
    if (!t) {
      if (guided) {
        steps.splice(i, 1)
        if (direction < 0) i--
        if (!steps.length) return endTour()
        i = Math.max(0, Math.min(i, steps.length - 1))
        return show(direction)
      }
      if (++i < steps.length) return show()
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
      el('div', { class: 'tour-n' }, i + 1 + ' / ' + steps.length),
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
                  show(-1)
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
              if (i < steps.length - 1) {
                i++
                show()
              } else endTour()
            }
          },
          i < steps.length - 1 ? 'הבא' : 'סיום'
        ),
        el('button', { class: 'btn sm', onclick: endTour }, 'דילוג')
      )
    )
    if (guided) Object.assign(box.style, { maxWidth: 'calc(100vw - 20px)', maxHeight: '90vh', overflow: 'auto' })
    const height = guided ? box.offsetHeight + 12 : 170
    const width = guided ? box.offsetWidth : 320
    const below = r.bottom + height < innerHeight
    const top = below ? Math.min(r.bottom + 12, innerHeight - height) : Math.max(10, r.top - height)
    const left = Math.max(10, Math.min(innerWidth - width - (guided ? 10 : 20), r.left + r.width / 2 - width / 2))
    Object.assign(box.style, { top: top + 'px', left: left + 'px' })
    if (guided) box.querySelector('.pri')?.focus({ preventScroll: true })
  }
  tourEl.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (guided) {
        e.preventDefault()
        e.stopPropagation()
      }
      endTour()
    }
    if (guided && e.key === 'Tab') {
      const buttons = box.querySelectorAll('button')
      const first = buttons[0]
      const last = buttons[buttons.length - 1]
      if (e.target === (e.shiftKey ? first : last)) {
        e.preventDefault()
        const next = e.shiftKey ? last : first
        next.focus()
      }
    }
  })
  show()
  if (!guided) box.querySelector('.pri')?.focus()
}
export function endTour() {
  tourEl?.remove()
  tourEl = null
  if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus({ preventScroll: true })
  returnFocus = null
}
