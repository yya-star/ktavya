import { el } from '../../../util.js'
import { fitStyleGallery } from './stylegallery.js'
import { rebalance } from './rows.js'

// כשהרצועה צרה מהחלון – כמו ב־Word, בשלבים ובמקום: קודם יורדות התוויות בקבוצות הפחות חשובות
// (נשאר האייקון), ואחר כך קבוצה מתקפלת לכפתור אחד במקומה שפותח אותה מתחתיו. הפקדים עצמם לא משוכפלים.
export function fitWorkspace(root, groupsByPriority, preferred) {
  if (!root.clientWidth || root.classList.contains('collapsed')) return
  const groups = [...root.children].filter(g => g.dataset.g)
  const order = [preferred, ...groupsByPriority].filter(Boolean)
  const rank = g => {
    const n = order.indexOf(g.dataset.g)
    return n < 0 ? 100 + groups.indexOf(g) : n
  }
  // הפחות חשובה ראשונה
  const sorted = groups.slice().sort((a, b) => rank(b) - rank(a))
  const over = () => root.scrollWidth > root.clientWidth + 1
  const tighten = (group, on) => {
    group.classList.toggle('ribbon-tight', on)
    if (document.body.classList.contains('visual-places')) rebalance(group)
  }
  for (const group of groups) addFoldButton(group)
  fitStyleGallery(root, over)
  if (!over()) return
  for (const group of sorted) {
    if (!over()) break
    tighten(group, true)
  }
  // ברוחב ביניים מפנים תחילה רווחים מיותרים. קבוצה שלמה מתקפלת רק אם עדיין חסר מקום.
  if (
    over() &&
    root.querySelector('[data-g=h_font].ribbon-tight') &&
    document.body.classList.contains('office-active')
  ) {
    root.classList.add('office-dense')
  }
  for (const group of sorted) {
    if (!over()) break
    group.classList.add('ribbon-folded')
  }
  // אם קבוצה גדולה התקפלה, ייתכן שקבוצה חשובה יותר נכנסת שוב
  for (const group of sorted.slice().reverse()) {
    if (!group.classList.contains('ribbon-folded')) continue
    group.classList.remove('ribbon-folded')
    if (over()) group.classList.add('ribbon-folded')
  }
  for (const group of sorted.slice().reverse()) {
    if (!group.classList.contains('ribbon-tight') || group.classList.contains('ribbon-folded')) continue
    tighten(group, false)
    if (over()) tighten(group, true)
  }
  const target = groups.find(g => g.dataset.g === preferred && g.classList.contains('ribbon-folded'))
  if (target) openFolded(target)
}

function addFoldButton(group) {
  const body = group.querySelector(':scope > .rgroup-body')
  if (!body || group.querySelector(':scope > .ribbon-fold')) return
  const icon = body.querySelector('.ic svg, .ic-s svg')?.outerHTML || ''
  const name = group._group?.name || ''
  const button = el(
    'button',
    {
      type: 'button',
      class: 'rb big ribbon-fold',
      title: name,
      'aria-haspopup': 'true',
      'aria-expanded': 'false'
    },
    el('span', { class: 'ic', html: icon || '▤' }),
    el('span', { class: 'lbl' }, name + ' ▾')
  )
  button.onmousedown = e => e.preventDefault()
  button.onclick = () => (group.classList.contains('ribbon-pop') ? closeFolded(group) : openFolded(group))
  group.prepend(button)
}

let openGroup = null

function openFolded(group) {
  if (openGroup && openGroup !== group) closeFolded(openGroup)
  const button = group.querySelector(':scope > .ribbon-fold')
  const body = group.querySelector(':scope > .rgroup-body')
  if (!button || !body) return
  group.classList.add('ribbon-pop')
  button.setAttribute('aria-expanded', 'true')
  // בחלונית הכיתובים חוזרים, והרוחב שנמדד בלעדיהם צר מדי: הם גלשו מהמסגרת
  rebalance(group)
  const r = button.getBoundingClientRect()
  body.style.top = Math.round(r.bottom + 2) + 'px'
  const width = body.getBoundingClientRect().width
  // ימין לשמאל: הקצה הימני של החלונית מתחת לקצה הימני של הכפתור, בתוך החלון
  const left = Math.min(Math.max(4, r.right - width), innerWidth - width - 4)
  body.style.left = Math.round(left) + 'px'
  openGroup = group
  setTimeout(() => {
    document.addEventListener('mousedown', outside, true)
    document.addEventListener('keydown', escape, true)
  })
}

function closeFolded(group) {
  group.classList.remove('ribbon-pop')
  const body = group.querySelector(':scope > .rgroup-body')
  if (body) body.style.top = body.style.left = ''
  group.querySelector(':scope > .ribbon-fold')?.setAttribute('aria-expanded', 'false')
  if (openGroup === group) openGroup = null
  document.removeEventListener('mousedown', outside, true)
  document.removeEventListener('keydown', escape, true)
}

// מה שנפתח מתוך הקבוצה: לחיצה בו אינה "בחוץ", ו־Esc סוגר אותו לפני הקבוצה
const INNER = '.menu, .dropdown, .ribbon-panel, .sg-pop, .fp-box, .rsize-list'
function outside(e) {
  if (openGroup && !openGroup.contains(e.target) && !e.target.closest?.(INNER)) closeFolded(openGroup)
}

function escape(e) {
  if (e.key !== 'Escape' || !openGroup || document.querySelector(INNER + ', .dlg-back')) return
  const button = openGroup.querySelector(':scope > .ribbon-fold')
  closeFolded(openGroup)
  button?.focus()
  e.stopPropagation()
}
