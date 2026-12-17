import { userPrefs } from '../../../ctx/prefs.js'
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
  document.querySelector('.sg-pop')?.remove()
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
    list.replaceChildren(...rows.map(e => card(e, close)))
    if (!rows.length) list.append(el('p', { class: 'hint' }, 'לא נמצאו סגנונות'))
  }
  const close = () => {
    pop.remove()
    document.removeEventListener('mousedown', outside, true)
    document.removeEventListener('keydown', esc, true)
  }
  const outside = e => {
    if (!pop.contains(e.target) && !anchor.contains(e.target)) close()
  }
  const esc = e => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    close()
  }
  search.oninput = usedOnly.onchange = paint
  paint()
  const r = anchor.getBoundingClientRect()
  Object.assign(pop.style, { top: r.bottom + 2 + 'px', right: Math.max(4, innerWidth - r.right) + 'px' })
  document.body.append(pop)
  document.addEventListener('mousedown', outside, true)
  document.addEventListener('keydown', esc, true)
  search.focus()
}

export function styleGallery() {
  // במסך צר הגלריה מתקצרת כדי שתישאר גלויה ליד הגופן והפסקה
  const PER_PAGE = innerWidth >= 1500 ? DEFAULT_PAGE : modernArrangement(userPrefs.prefs) ? 1 : 2
  const cards = el('div', { class: 'sg-cards' })
  const all = ordered()
  const draw = () => {
    start = Math.max(0, Math.min(start, Math.max(0, all.length - PER_PAGE)))
    cards.replaceChildren(...all.slice(start, start + PER_PAGE).map(e => card(e)))
  }
  const step = d => () => {
    start += d * PER_PAGE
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
    if (i >= 0 && (i < start || i >= start + PER_PAGE)) start = i - (i % PER_PAGE)
  }
  draw()
  return box
}
