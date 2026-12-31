// @ts-check
// המתנה לקובץ שנפתח מהמחשב (לחיצה כפולה, "פתח באמצעות"). עד שהוא מוצג, מאחור נמצא חיבור אחר או דף ריק,
// ומה שמקלידים או שומרים היה נכנס אליו. לכן בזמן ההמתנה הכתיבה, הקיצורים והכפתורים חסומים.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'

const CANCEL_AFTER = 8000
// חלונות שנפתחים בזמן הפתיחה (סיסמה, תצוגה מקדימה של Word) וכפתורי החלון נשארים פעילים
const DIALOGS = '.dlg-back, dialog[open]'
const FREE = '.file-wait, .win-buttons, .win-edge, .dlg-back, dialog, .toasts, script, style, link'

/** @typedef {{ cancelled: boolean, name: (file: string) => void, release: () => void }} FileWait */
/** @type {Set<FileWait>} */
const waits = new Set()
/** @type {HTMLElement | null} */
let box = null
/** @type {Element[]} */
let held = []
/** @type {ReturnType<typeof setTimeout> | undefined} */
let timer

const inDialog = () => !!document.querySelector(DIALOGS)
function blockKeys(e) {
  if (inDialog() || (e.target instanceof Element && e.target.closest('.file-wait')) || (e.altKey && e.key === 'F4'))
    return
  e.preventDefault()
  e.stopImmediatePropagation()
}

function show() {
  const cancel = el(
    'button',
    {
      type: 'button',
      class: 'btn',
      hidden: true,
      onclick: () => {
        for (const wait of [...waits]) {
          wait.cancelled = true
          wait.release()
        }
      }
    },
    'ביטול הפתיחה'
  )
  box = el(
    'div',
    { class: 'file-wait', role: 'status', 'aria-live': 'polite' },
    el('div', { class: 'file-wait-in' }, el('strong', {}, 'פותח את הקובץ…'), el('span', { dir: 'auto' }), cancel)
  )
  held = [...document.body.children].filter(x => !x.matches(FREE) && !x.hasAttribute('inert'))
  for (const x of held) x.setAttribute('inert', '')
  document.body.append(box)
  for (const type of ['keydown', 'keypress', 'beforeinput', 'paste', 'drop'])
    window.addEventListener(type, blockKeys, true)
  timer = setTimeout(() => (cancel.hidden = false), CANCEL_AFTER)
}

function hide() {
  clearTimeout(timer)
  for (const type of ['keydown', 'keypress', 'beforeinput', 'paste', 'drop'])
    window.removeEventListener(type, blockKeys, true)
  for (const x of held) x.removeAttribute('inert')
  held = []
  box?.remove()
  box = null
  if (!inDialog() && !document.querySelector('.start-screen')) docState.view?.focus()
}

/** @returns {FileWait} */
export function waitForFile() {
  /** @type {FileWait} */
  const wait = {
    cancelled: false,
    name(file) {
      const line = box?.querySelector('span')
      if (line) line.textContent = file
    },
    release() {
      if (waits.delete(wait) && !waits.size) hide()
    }
  }
  waits.add(wait)
  if (!box) show()
  return wait
}
