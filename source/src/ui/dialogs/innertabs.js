// לשוניות פנימיות בחלון ארוך (למשל חלון הפסקה) – כל לשונית היא טופס .frm; כולן בתוך ה־DOM (מוסתרות), כך שכל השדות נשמרים יחד.
// pages = [[שם, [צמתים]]...]; key = שם לזכירת הלשונית האחרונה עד סגירת התוכנה (לא נשמר בהעדפות)
import { el } from '../../util.js'

const last = new Map()

export function innerTabs(pages, key) {
  const head = el('div', { class: 'tabs2 inner-tabs', role: 'tablist' })
  const panels = pages.map(([, nodes]) => el('div', { class: 'frm', role: 'tabpanel' }, ...nodes))
  let cur = Math.min(pages.length - 1, key ? last.get(key) || 0 : 0)
  const show = i => {
    cur = i
    if (key) last.set(key, i)
    panels.forEach((p, k) => {
      p.hidden = k !== i
    })
    ;[...head.children].forEach((b, k) => {
      b.classList.toggle('active', k === i)
      b.setAttribute('aria-selected', String(k === i))
    })
  }
  pages.forEach(([name], i) =>
    head.append(el('button', { class: 'tab2', role: 'tab', type: 'button', onclick: () => show(i) }, name))
  )
  const box = el('div', { class: 'inner-tabs-box' }, head, ...panels)
  show(cur)
  return box
}
