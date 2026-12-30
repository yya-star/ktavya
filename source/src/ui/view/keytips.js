// @ts-check
// רמזי מקשים כמו ב־Word: לחיצה על Alt לבד מציגה אות ליד כל לשונית, ואחרי בחירת לשונית – ליד כל כפתור בה.
// רק Alt שנלחץ ושוחרר בלי שום דבר ביניהם: Alt+Shift מחליף שפה, ו־Alt עם אות הוא קיצור.
import { userPrefs } from '../../ctx/prefs.js'
import { el } from '../../util.js'
import { isReading } from './readmode.js'

// המקש הפיזי והאות העברית שעליו, כדי שהאותיות יעבדו גם כשהמקלדת באנגלית
const KEYS = Object.fromEntries(
  Array.from('קראטופשדגכעיחלזסבהנמצתץ').map((letter, i) => ['ERTYUPASDFGHJKZXCVBNM,.'[i], letter])
)
const LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת'
const FINAL = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const HOLD = 800 // לחיצה ארוכה מזה אינה בקשה לרמזים

/** @typedef {{ node: HTMLElement, tip: string, badge: HTMLElement }} Tip */
/** @type {null | { level: 'tabs' | 'body', tips: Tip[], typed: string, layer: HTMLElement }} */
let on = null
/** מתי נלחץ Alt לבד; 0 – לא נלחץ, או שקרה משהו מאז */
let armed = 0

const visible = node => node.getClientRects().length > 0 && !node.matches(':disabled')
const nameOf = node => (node.getAttribute('aria-label') || node.textContent || node.title || '').trim()

/** רמז לכל פקד: האות הראשונה בשמו, וכשכמה פקדים מתחילים באותה אות – האות ואחריה מספר
 * @param {HTMLElement[]} nodes @returns {Map<HTMLElement, string>} */
function assign(nodes) {
  /** @type {Map<string, HTMLElement[]>} */
  const groups = new Map()
  for (const node of nodes) {
    const found = nameOf(node).match(/[א-ת]/)?.[0] || LETTERS[0],
      letter = FINAL[found] || found
    groups.set(letter, [...(groups.get(letter) || []), node])
  }
  const out = new Map(),
    free = Array.from(LETTERS).filter(l => !groups.has(l))
  for (const [letter, group] of groups)
    group.forEach((node, i) => {
      if (group.length === 1) out.set(node, letter)
      else if (group.length < 10) out.set(node, letter + (i + 1))
      // קבוצה גדולה: אות שנייה במקום מספר, כדי שהרמז יישאר בשני תווים
      else out.set(node, letter + LETTERS[i % LETTERS.length])
    })
  return free.length ? spread(out, free) : out
}
/** כשיש אותיות פנויות, גם הפקד הראשון בכל קבוצה גדולה מקבל אות אחת */
function spread(tips, free) {
  for (const [node, tip] of tips) {
    if (!free.length) break
    if (tip.length === 2 && tip[1] === '1') {
      const own = Array.from(nameOf(node)).find(l => free.includes(FINAL[l] || l))
      if (own) tips.set(node, free.splice(free.indexOf(FINAL[own] || own), 1)[0])
    }
  }
  return tips
}

const controls = level => {
  const quick = Array.from(document.querySelectorAll('.qa-cmds > button, .qa-cmds > .qa-split > .qa-cmd')),
    nodes = Array.from(
      document.querySelectorAll(
        level === 'tabs'
          ? '.ribbon-tabs .rtab[data-tab], .ribbon-tabs .va-context'
          : '.ribbon :is(button, select, input):not(.split-more)'
      )
    )
  return /** @type {{ quick: HTMLElement[], nodes: HTMLElement[] }} */ ({
    quick: level === 'tabs' ? quick.filter(visible).slice(0, 9) : [],
    nodes: nodes.filter(visible)
  })
}

/** @param {'tabs' | 'body'} level */
function show(level) {
  hide()
  const { quick, nodes } = controls(level)
  if (!nodes.length) return
  const tips = assign(nodes)
  quick.forEach((node, i) => tips.set(node, String(i + 1)))
  const layer = el('div', { class: 'keytips', 'aria-hidden': 'true' })
  on = {
    level,
    typed: '',
    layer,
    tips: [...tips].map(([node, tip]) => {
      const r = node.getBoundingClientRect(),
        badge = el('span', { style: { left: r.left + r.width / 2 + 'px', top: r.bottom - 9 + 'px' } }, tip)
      layer.append(badge)
      return { node, tip, badge }
    })
  }
  document.body.append(layer)
}
function hide() {
  on?.layer.remove()
  on = null
}

/** @param {HTMLElement} node */
function press(node) {
  const tab = node.matches('.rtab') && node.getAttribute('data-tab') !== 'file'
  hide()
  if (node.matches('select, input:not([type=checkbox])')) return node.focus()
  // בלי מיקוד על הלשונית: אחרי הפקודה ממשיכים לכתוב
  const back = document.activeElement
  if (!tab || !node.matches('.active')) node.click()
  if (!tab) return
  if (back instanceof HTMLElement) back.focus({ preventScroll: true })
  // הסרגל מתאים את עצמו לרוחב בציור הבא
  requestAnimationFrame(() => requestAnimationFrame(() => show('body')))
}

/** @param {KeyboardEvent} e */
function onTipKey(e) {
  if (!on || ['Shift', 'Control', 'Meta'].includes(e.key)) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (e.key === 'Alt') return hide()
  if (e.key === 'Escape') return on.level === 'body' ? show('tabs') : hide()
  const letter = /^\d$/.test(e.key) ? e.key : /^[א-ת]$/.test(e.key) ? FINAL[e.key] || e.key : KEYS[e.key.toUpperCase()]
  const typed = on.typed + (letter || '?'),
    left = on.tips.filter(t => t.tip.startsWith(typed))
  if (!letter || !left.length) return hide()
  if (left.length === 1 && left[0].tip === typed) return press(left[0].node)
  on.typed = typed
  for (const t of on.tips) t.badge.hidden = !left.includes(t)
}

const allowed = () =>
  userPrefs.prefs?.keyTips !== false &&
  !isReading() &&
  !document.querySelector('.dlg-back, .backstage, .palette, .menu')

export function installKeyTips() {
  const disarm = () => {
    armed = 0
    hide()
  }
  window.addEventListener(
    'keydown',
    e => {
      if (on) return onTipKey(e)
      const alone = e.key === 'Alt' && !e.ctrlKey && !e.shiftKey && !e.metaKey
      if (!alone) armed = 0
      else if (!e.repeat) armed = performance.now()
    },
    true
  )
  window.addEventListener(
    'keyup',
    e => {
      if (e.key !== 'Alt' || !armed || performance.now() - armed > HOLD || !allowed()) return void (armed = 0)
      armed = 0
      // בלי המעבר של הדפדפן לתפריט שלו
      e.preventDefault()
      show('tabs')
    },
    true
  )
  for (const type of ['mousedown', 'wheel', 'blur', 'resize']) window.addEventListener(type, disarm, true)
}
