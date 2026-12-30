// לשוניות פנימיות בחלון ארוך (למשל חלון הפסקה) – כל לשונית היא טופס .frm; כולן בתוך ה־DOM (מוסתרות), כך שכל השדות נשמרים יחד.
// pages = [[שם, [צמתים]]...]; key = שם לזכירת הלשונית האחרונה עד סגירת התוכנה (לא נשמר בהעדפות)
import { el } from '../../util.js'

const last = new Map()
let seq = 0

export function innerTabs(pages, key) {
  const head = el('div', { class: 'tabs2 inner-tabs', role: 'tablist' })
  const id = 'ky-tabs-' + ++seq
  const panels = pages.map(([, nodes], i) =>
    el('div', { class: 'frm', role: 'tabpanel', id: id + '-panel-' + i, 'aria-labelledby': id + '-tab-' + i }, ...nodes)
  )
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
      b.tabIndex = k === i ? 0 : -1
    })
  }
  pages.forEach(([name], i) =>
    head.append(
      el(
        'button',
        {
          class: 'tab2',
          role: 'tab',
          id: id + '-tab-' + i,
          'aria-controls': panels[i].id,
          type: 'button',
          onclick: () => show(i)
        },
        name
      )
    )
  )
  head.addEventListener('keydown', e => {
    const rtl = getComputedStyle(head).direction === 'rtl'
    const delta = e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : e.key === 'ArrowRight' ? (rtl ? -1 : 1) : 0
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? pages.length - 1
          : delta
            ? (cur + delta + pages.length) % pages.length
            : -1
    if (next < 0) return
    e.preventDefault()
    show(next)
    head.children[next].focus()
  })
  const box = el('div', { class: 'inner-tabs-box' }, head, ...panels)
  panels.forEach((p, i) => p.addEventListener('show-panel', () => show(i)))
  show(cur)
  return box
}

/** מסך אחד עם העיקר, ומתחתיו כפתור לכל נושא נוסף: הנושא נפתח במקום העיקר, ו"חזרה" מחזירה אליו.
 * גם כאן כל השדות נשארים ב־DOM ונשמרים יחד.
 * @param {Node[]} main @param {Array<[string, Node[]]>} topics */
export function mainAndTopics(main, topics) {
  const front = el('div', { class: 'frm', role: 'group', 'aria-label': 'עיקר ההגדרות' }, ...main)
  const nav = el('div', { class: 'topic-nav' })
  const title = el('b', {})
  const back = el('button', { type: 'button', class: 'btn topic-back', onclick: () => show(-1, true) }, '→ חזרה')
  const head = el('div', { class: 'topic-head' }, back, title)
  const panels = topics.map(([name, nodes]) => el('div', { class: 'frm', role: 'group', 'aria-label': name }, ...nodes))
  let cur = -1
  function show(i, focus = false) {
    const from = cur
    cur = i
    front.hidden = nav.hidden = i >= 0
    head.hidden = i < 0
    title.textContent = topics[i]?.[0] || ''
    panels.forEach((p, k) => (p.hidden = k !== i))
    if (focus) (i < 0 ? nav.children[from] : back)?.focus()
  }
  topics.forEach(([name], i) =>
    nav.append(el('button', { type: 'button', class: 'btn topic', onclick: () => show(i, true) }, name + '…'))
  )
  ;[front, ...panels].forEach((p, i) => p.addEventListener('show-panel', () => show(i - 1)))
  show(-1)
  return el('div', { class: 'inner-tabs-box topics-box' }, head, front, ...panels, nav)
}
