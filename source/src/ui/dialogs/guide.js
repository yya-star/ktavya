// המדריך: נושאים קצרים למתחילים ולמתקדמים. "הראו לי" סוגר את החלון, פותח את הלשונית ומסמן את הכפתור האמיתי.
import { el } from '../../util.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { dialog } from '../dom.js'
import { TOPICS } from './guide-topics.js'
import { credits, shortcutRows } from './info.js'

/** @typedef {import('./guide-topics.js').Place} Place */
const KEYS = { id: 'keys', level: 'pro', name: 'קיצורי מקלדת', about: 'כל הקיצורים, גם אלה שקבעתם בעצמכם.', steps: [] }
const ALL = [...TOPICS, KEYS]
const LEVELS = [
  ['start', 'למתחילים'],
  ['pro', 'למתקדמים']
]

const visible = node => node instanceof HTMLElement && node.getClientRects().length > 0

/** הכפתור שהצעד מדבר עליו, אחרי שהלשונית שלו פתוחה. בקבוצה מקופלת – הכפתור שפותח אותה.
 * @param {Place} place */
export function locate(place) {
  if (place.tab) {
    const tab = document.querySelector(`.rtab[data-tab=${place.tab}]`)
    const open = tab?.classList.contains('active') && !document.querySelector('.ribbon.collapsed')
    if (tab instanceof HTMLElement && !open) tab.click()
  }
  const node = document.querySelector(place.at)
  if (visible(node)) return node
  const fold = node?.closest('.rgroup')?.querySelector('.ribbon-fold')
  return visible(fold) ? fold : null
}

/** @param {Place} place @param {string} text @param {() => void} back */
function pointAt(place, text, back) {
  const node = locate(place)
  if (!node) return services.toast('הכפתור לא מוצג עכשיו. אפשר למצוא את הפעולה ב־F2.')
  const button = (label, run, main) =>
    el('button', { type: 'button', class: 'btn sm' + (main ? ' pri' : ''), onclick: run }, label)
  const ring = el('div', { class: 'tour-ring' })
  const box = el(
    'div',
    { class: 'tour-box', role: 'dialog', 'aria-label': 'מדריך' },
    el('p', {}, text),
    el(
      'div',
      { class: 'tour-btns' },
      button('הבנתי', () => close(), true),
      button('חזרה למדריך', () => (close(), back()))
    )
  )
  const layer = el('div', { class: 'tour guide-point' }, ring, box)
  const onKey = e => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    close()
  }
  const close = () => {
    layer.remove()
    document.removeEventListener('keydown', onKey, true)
  }
  document.querySelectorAll('.guide-point').forEach(n => n.remove())
  document.body.append(layer)
  document.addEventListener('keydown', onKey, true)
  const r = node.getBoundingClientRect()
  Object.assign(ring.style, {
    left: r.left - 4 + 'px',
    top: r.top - 4 + 'px',
    width: r.width + 8 + 'px',
    height: r.height + 8 + 'px'
  })
  const left = r.left + r.width / 2 - box.offsetWidth / 2
  Object.assign(box.style, {
    top: Math.min(r.bottom + 12, innerHeight - box.offsetHeight - 10) + 'px',
    left: Math.max(10, Math.min(innerWidth - box.offsetWidth - 10, left)) + 'px'
  })
  box.querySelector('button').focus({ preventScroll: true })
}

function keysTable() {
  const rows = shortcutRows().map(([key, name, area]) =>
    el('tr', {}, el('td', { class: 'guide-area' }, area), el('td', {}, name), el('td', { class: 'guide-key' }, key))
  )
  const find = el('input', {
    type: 'search',
    class: 'inp',
    placeholder: 'חיפוש פעולה או קיצור',
    'aria-label': 'חיפוש פעולה או קיצור',
    oninput: () => {
      const text = find.value.trim().toLowerCase()
      for (const row of rows) row.hidden = !row.textContent.toLowerCase().includes(text)
    }
  })
  return el('div', {}, find, el('table', { class: 'tbl guide-keys' }, ...rows))
}

/** @param {string} [id] הנושא שנפתח */
export function guideDialog(id = TOPICS[0].id) {
  let topic = ALL.find(t => t.id === id) || TOPICS[0]
  const nav = el('div', { class: 'set-nav guide-nav', role: 'tablist', 'aria-label': 'נושאי המדריך' })
  const content = el('div', { class: 'set-content' })
  const draw = () => {
    nav.replaceChildren(
      ...LEVELS.flatMap(([level, name]) => [
        el('div', { class: 'guide-level' }, name),
        ...ALL.filter(t => t.level === level).map(t =>
          el(
            'button',
            {
              type: 'button',
              class: 'tab2' + (t === topic ? ' active' : ''),
              role: 'tab',
              'aria-selected': String(t === topic),
              tabindex: t === topic ? '0' : '-1',
              'data-topic': t.id,
              onclick: () => open(t)
            },
            t.name
          )
        )
      ])
    )
    content.replaceChildren(
      el('h2', { class: 'set-title' }, topic.name),
      el('p', { class: 'set-about' }, topic.about),
      topic === KEYS
        ? keysTable()
        : el(
            'ol',
            { class: 'guide-steps' },
            ...topic.steps.map(([text, place]) =>
              el(
                'li',
                {},
                el('span', {}, text),
                place
                  ? el(
                      'button',
                      {
                        type: 'button',
                        class: 'btn sm',
                        onclick: () => {
                          d.close()
                          pointAt(place, text, () => guideDialog(topic.id))
                        }
                      },
                      'הראו לי'
                    )
                  : null
              )
            )
          )
    )
    content.scrollTop = 0
  }
  function open(next) {
    topic = next
    draw()
    nav.querySelector('.active').focus()
  }
  nav.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    open(ALL[(ALL.indexOf(topic) + step + ALL.length) % ALL.length])
  })
  draw()
  userPrefs.prefs.toured = true
  const d = dialog({
    title: 'מדריך לרושם',
    size: 'settings guide-dlg',
    body: el('div', { class: 'set-grid' }, nav, content),
    buttons: [{ label: 'סגירה' }]
  })
  d.box
    .querySelector('.dlg-foot')
    .append(el('details', { class: 'guide-credits' }, el('summary', {}, 'רישיונות'), credits()))
  return d
}
