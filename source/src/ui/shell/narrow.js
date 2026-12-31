// התאמה לחלון צר.
// 1. בפתיחה, בחלון צר: "כתיבה ועימוד" בלי חלונית הצד (פחות מ־1400), או "כתיבה" לבד (פחות מ־1000).
//    זו רק ברירת המחדל של הפתיחה – לא נשמר בהעדפות, ומי שפותח ידנית מקבל את מה שביקש.
// 2. שורת הלשוניות: כשאין מקום – קודם כפתורי הביאורים מציגים רק סימן (השם בריחוף), ואחר כך הלשוניות האחרונות
//    עוברות לכפתור "עוד ▾" בסוף השורה, במקום פס גלילה.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { el } from '../../util.js'
import { menu, toast } from '../dom.js'

export const NARROW = 1400,
  VERY_NARROW = 1000

/** ברירת המחדל של הפתיחה בחלון צר (נקרא לפני הציור הראשון) */
export function narrowStart() {
  const w = window.innerWidth,
    p = userPrefs.prefs
  if (!w || p.view !== 'split') return
  if (w < VERY_NARROW) {
    p.view = 'write'
    setTimeout(() => toast('החלון צר – העמודים ב־F7, וכתיבה ועימוד ב־F6'), 1500)
  } else if (w < NARROW && p.outline) p.outline = false
}

/** מכניס את שורת הלשוניות לרוחב החלון. selectTab(id) – מה שלחיצה על לשונית עושה */
export function fitTabs(tabsEl, selectTab) {
  tabsEl.querySelector('.rtab-more')?.remove()
  const tabs = [...tabsEl.querySelectorAll('.rtab[data-tab]')]
  for (const t of tabs) t.hidden = false
  const strip = docState.noteStripTop
  strip?.classList.remove('nstrip-icons')
  const over = () => tabsEl.scrollWidth > tabsEl.clientWidth + 1
  if (!over()) return
  // שלב 1: כפתורי הביאורים – סימן בלבד
  if (strip) {
    strip.classList.add('nstrip-icons')
    if (!over()) return
  }
  // שלב 2: הלשוניות האחרונות (לא הפעילה) עוברות ל"עוד ▾"
  const more = el('button', { class: 'rtab rtab-more', title: 'לשוניות נוספות', 'aria-haspopup': 'menu' }, 'עוד ▾')
  tabs.at(-1)?.after(more)
  const hidden = []
  for (let i = tabs.length - 1; i > 0 && over(); i--) {
    if (tabs[i].classList.contains('active')) continue
    tabs[i].hidden = true
    hidden.unshift(tabs[i])
  }
  if (!hidden.length) {
    more.remove()
    return
  }
  more.onclick = () =>
    menu(
      more,
      hidden.map(t => ({ label: t.textContent, run: () => selectTab(t.dataset.tab) }))
    )
}
