// התאמה לחלון צר.
// 1. בפתיחה, בחלון צר: "זה לצד זה" בלי חלונית הצד (פחות מ־1400), או "כתיבה" לבד (פחות מ־1000).
//    זו רק ברירת המחדל של הפתיחה – לא נשמר בהעדפות, ומי שפותח ידנית מקבל את מה שביקש.
// 2. שורת הלשוניות שומרת מקום לשמות המדורים הראשונים ולמדור הפעיל.
import { docState } from '../../ctx/doc.js'
import { userPrefs, useTemporaryPref } from '../../ctx/prefs.js'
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
    useTemporaryPref(p, 'view', 'write')
    setTimeout(() => toast('החלון צר – העמודים ב־F7, והעימוד לצד הכתיבה ב־F6'), 1500)
  } else if (w < NARROW && p.outline) useTemporaryPref(p, 'outline', false)
}

/** מכניס את שורת הלשוניות לרוחב החלון. selectTab(id) – מה שלחיצה על לשונית עושה */
export function fitTabs(tabsEl, selectTab) {
  tabsEl.querySelector('.rtab-more')?.remove()
  const tabs = [...tabsEl.querySelectorAll('.rtab[data-tab]')]
  for (const t of tabs) t.hidden = false
  const strip = docState.noteStripTop
  strip?.classList.remove('nstrip-icons', 'nstrip-names')
  const over = () => tabsEl.scrollWidth > tabsEl.clientWidth + 1
  if (!over()) return
  if (strip) {
    const names = userPrefs.prefs.visualWorkspace !== false && tabsEl.clientWidth >= 780
    strip.classList.add(names ? 'nstrip-names' : 'nstrip-icons')
    if (!over()) return
  }
  // שלב 2: הלשוניות האחרונות (לא הפעילה) עוברות ל"עוד ▾"
  const more = el('button', { class: 'rtab rtab-more', title: 'לשוניות נוספות', 'aria-haspopup': 'menu' }, 'עוד ▾')
  tabs.at(-1)?.after(more)
  // שומרים את סדר הלשוניות. בחיבור רגיל מצמצמים קודם את הכלים המשניים.
  const protect =
    !docState.meta?.word &&
    !docState.meta?.leaflet &&
    !userPrefs.prefs.ribbonCustom?.tabOrder?.length &&
    tabs.some(t => t.classList.contains('rtab-own'))
  const priority = { home: 4, notes: 3, layout: 3, torah: 2, insert: 2, page: 1, help: -1 }
  const candidates = tabs
    .slice(1)
    .reverse()
    .filter(t => !t.classList.contains('active'))
  if (protect) candidates.sort((a, b) => (priority[a.dataset.tab] ?? 0) - (priority[b.dataset.tab] ?? 0))
  for (const tab of candidates) {
    if (!over()) break
    tab.hidden = true
  }
  const hidden = tabs.filter(t => t.hidden)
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
