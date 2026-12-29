import { userPrefs } from '../../../ctx/prefs.js'
import { officeRibbon } from './places.js'
import { modernArrangement } from './arrangement.js'
import { currentStyle } from './selection.js'
// גלריית סגנונות בסרגל (מראה אופיס): כרטיסים עם שם הסגנון בגופן שלו, לחיצה מחילה על הפסקה.
// החצים מדפדפים, ▾ פותח את כל הסגנונות עם חיפוש ו"רק בשימוש בחיבור". לחיצה ימנית על כרטיס – עריכת הסגנון.
// הכרטיס של הסגנון שבסמן מודגש דרך data-style (updateActive ב־special.js).
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { editorHooks } from '../../../ctx/editor.js'
import { cssFont } from '../../../doc/schema.js'
import { setStyle, runCommand } from '../../../commands.js'
import { styleEntries } from '../../styles/stylelist.js'
import { editStyleCard } from '../../styles/stylecard.js'
import { menu } from '../../dom.js'
import { uiIcon } from '../../icons.js'

const DEFAULT_PAGE = 3
let start = 0
const gallerySizes = new WeakMap()
let closeGallery = null

// מצמצמים את מספר הדוגמאות ואת צעד הדפדוף יחד, כדי שאף סגנון לא יידלג.
export function fitStyleGallery(root, over) {
  const fit = gallerySizes.get(root.querySelector('[data-g=h_style] .sg'))
  if (fit) fit(over)
}

// סדר כמו ב־Word: גוף החיבור, הכותרות, ואחריהם שאר סגנונות הפסקה
function ordered() {
  const all = styleEntries(),
    def = docState.meta?.settings.defaultStyle || 'body'
  const rank = e => (e.id === def ? 0 : e.kind === 'heading' ? 1 : 2)
  // Stable sorting preserves the original order among styles of equal rank.
  return [...all].sort((a, b) => rank(a) - rank(b))
}

function look(e, maxPt) {
  const st = e.st || {}
  return {
    fontFamily: st.font ? cssFont(st.font) : null,
    fontSize: Math.min(maxPt, Math.max(10, st.size || 12)) + 'pt',
    fontWeight: e.kind === 'heading' || st.bold ? 700 : null,
    fontStyle: st.italic ? 'italic' : null,
    color: st.color || null
  }
}

function card(e, onDone) {
  const b = el(
    'button',
    {
      type: 'button',
      class: 'sg-card',
      'data-style': e.id,
      title: e.name + (e.desc ? '\n' + e.desc : ''),
      'aria-label': e.name,
      onmousedown: ev => ev.preventDefault(),
      onclick: () => {
        setStyle(e.id)
        onDone?.()
      }
    },
    !onDone && officeRibbon(userPrefs.prefs)
      ? el(
          'span',
          { class: 'office-sample', 'aria-hidden': 'true', style: look(e, 16) },
          document.documentElement.dataset.uiLang === 'en' ? 'Aa Bb' : 'אבג דהו'
        )
      : null,
    el('span', { class: 'sg-name', style: look(e, 12) }, e.name)
  )
  b.addEventListener('contextmenu', ev => {
    ev.preventDefault()
    menu({ x: ev.clientX, y: ev.clientY }, [
      { label: 'החלה על הפסקה', run: () => setStyle(e.id) },
      ...(e.kind === 'para' ? paraToggles(e.st) : []),
      { label: 'עריכת הסגנון…', run: () => editStyleCard(e) }
    ])
  })
  return b
}

// מתגי הפסקה שבחלון הסגנון – גם בתפריט, בלי לפתוח את החלון. משנים את הסגנון בכל החיבור
function paraToggles(st) {
  const flip = (key, extra = {}) => {
    st[key] = !st[key]
    if (st[key]) Object.assign(st, extra)
    if (docState.meta.word && st.word) st.wordDirty = true
    editorHooks.metaChanged()
  }
  return [
    '-',
    { label: (st.indent2 ? '✓ ' : '') + 'הזחת שורה שנייה', run: () => flip('indent2', { firstIndent: 0 }) },
    { label: (st.lastCenter ? '✓ ' : '') + 'שורה אחרונה במרכז', run: () => flip('lastCenter') },
    '-'
  ]
}

// כל הסגנונות: חיפוש לפי שם או גופן, "רק בשימוש בחיבור", סגנון חדש וחלונית הסגנונות
function openAll(anchor) {
  if (closeGallery) {
    closeGallery()
    return
  }
  const search = el('input', {
    type: 'search',
    placeholder: 'חיפוש סגנון לפי שם או גופן',
    'aria-label': 'חיפוש סגנון'
  })
  const usedOnly = el('input', { type: 'checkbox' })
  const list = el('div', { class: 'sg-list', role: 'listbox', 'aria-label': 'כל הסגנונות' })
  const pop = el(
    'div',
    { class: 'sg-pop', role: 'dialog', 'aria-label': 'סגנונות' },
    search,
    el('label', { class: 'sg-used' }, usedOnly, 'רק בשימוש בחיבור'),
    list,
    el(
      'div',
      { class: 'sg-foot' },
      el('button', { type: 'button', onclick: () => (close(), runCommand('style_new')) }, '＋ סגנון חדש מהפסקה'),
      el('button', { type: 'button', onclick: () => (close(), runCommand('styles_pane')) }, 'חלונית סגנונות'),
      el('button', { type: 'button', onclick: () => (close(), runCommand('style_manager')) }, 'מנהל הסגנונות')
    )
  )
  const paint = () => {
    const q = search.value.trim().toLowerCase()
    const rows = ordered().filter(
      e => (!usedOnly.checked || e.used) && (e.name + ' ' + (e.st?.font || '')).toLowerCase().includes(q)
    )
    list.replaceChildren(...rows.map(e => card(e, apply)))
    if (!rows.length) list.append(el('p', { class: 'hint' }, 'לא נמצאו סגנונות'))
  }
  const close = () => {
    closeGallery = null
    pop.remove()
    anchor.querySelector('.sg-nav:last-child')?.setAttribute('aria-expanded', 'false')
    window.removeEventListener('resize', resize)
    document.removeEventListener('mousedown', outside, true)
    document.removeEventListener('keydown', esc, true)
  }
  const apply = () => {
    close()
    anchor.closest('.ribbon-pop')?.querySelector(':scope > .ribbon-fold')?.click()
    docState.activeView()?.focus()
  }
  const outside = e => {
    if (!pop.contains(e.target) && !anchor.querySelector('.sg-nav:last-child')?.contains(e.target)) close()
  }
  const esc = e => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    close()
    docState.activeView()?.focus()
  }
  closeGallery = close
  anchor.querySelector('.sg-nav:last-child')?.setAttribute('aria-expanded', 'true')
  const width = innerWidth,
    height = innerHeight
  const resize = () => {
    if (width !== innerWidth || height !== innerHeight) close()
  }
  window.addEventListener('resize', resize)
  search.onkeydown = e => {
    if (e.isComposing || !['Enter', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const first = list.querySelector('button')
    if (e.key === 'Enter') first?.click()
    else first?.focus()
  }
  list.onkeydown = e => {
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) return
    const cards = [...list.querySelectorAll('button')]
    const index = cards.indexOf(document.activeElement)
    if (index < 0) return
    e.preventDefault()
    const cols = getComputedStyle(list).gridTemplateColumns.split(' ').length
    const forward = getComputedStyle(list).direction === 'rtl' ? 1 : -1
    const step = { ArrowDown: cols, ArrowUp: -cols, ArrowLeft: forward, ArrowRight: -forward }[e.key]
    if (index + step < 0 && e.key === 'ArrowUp') search.focus()
    else cards[index + step]?.focus()
  }
  search.oninput = usedOnly.onchange = paint
  paint()
  const r = anchor.getBoundingClientRect()
  document.body.append(pop)
  const top = Math.min(r.bottom + 2, Math.max(4, innerHeight - pop.offsetHeight - 6))
  Object.assign(pop.style, {
    top: top + 'px',
    right: Math.max(4, Math.min(innerWidth - pop.offsetWidth - 4, innerWidth - r.right)) + 'px'
  })
  document.addEventListener('mousedown', outside, true)
  document.addEventListener('keydown', esc, true)
  search.focus()
}

export function styleGallery() {
  // במסך צר הגלריה מתקצרת כדי שתישאר גלויה ליד הגופן והפסקה
  let pageSize =
    officeRibbon(userPrefs.prefs) && userPrefs.prefs.ribbonTab === 'design'
      ? innerWidth >= 1400
        ? 5
        : innerWidth >= 1050
          ? 3
          : 2
      : officeRibbon(userPrefs.prefs)
        ? innerWidth >= 1560
          ? 4
          : innerWidth >= 1390
            ? 3
            : innerWidth >= 980
              ? 2
              : 1
        : innerWidth >= 1500
          ? DEFAULT_PAGE
          : modernArrangement(userPrefs.prefs)
            ? 1
            : 2
  const cards = el('div', { class: 'sg-cards' })
  const all = ordered()
  const draw = () => {
    start = Math.max(0, Math.min(start, Math.max(0, all.length - pageSize)))
    cards.replaceChildren(...all.slice(start, start + pageSize).map(e => card(e)))
    const id = currentStyle()
    for (const child of cards.children) child.classList.toggle('on', child.dataset.style === id)
  }
  const step = d => () => {
    start += d * pageSize
    draw()
  }
  const nav = (icon, label, run) =>
    el('button', {
      type: 'button',
      class: 'sg-nav',
      title: label,
      'aria-label': label,
      html: uiIcon(icon),
      onmousedown: e => e.preventDefault(),
      onclick: run
    })
  const more = nav('all', 'כל הסגנונות', () => openAll(box))
  more.setAttribute('aria-haspopup', 'dialog')
  more.setAttribute('aria-expanded', 'false')
  const box = el(
    'div',
    { class: 'sg big', role: 'group', 'aria-label': 'גלריית סגנונות' },
    cards,
    el('div', { class: 'sg-side' }, nav('up', 'הקודמים', step(-1)), nav('down', 'הבאים', step(1)), more)
  )
  // הסגנון שבסמן לא בעמוד המוצג – מדפדפים אליו בפתיחה
  const cur = currentStyle()
  if (cur) {
    const i = all.findIndex(e => e.id === cur)
    if (i >= 0 && (i < start || i >= start + pageSize)) start = i - (i % pageSize)
  }
  draw()
  if (officeRibbon(userPrefs.prefs) && userPrefs.prefs.ribbonTab === 'home') {
    gallerySizes.set(box, over => {
      const selected = all.findIndex(e => e.id === cur)
      while (pageSize > 1 && over()) {
        pageSize--
        if (selected >= 0) start = selected - (selected % pageSize)
        draw()
      }
    })
  }
  return box
}
