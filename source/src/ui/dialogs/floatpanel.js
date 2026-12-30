// @ts-check
// חלון שנשאר פתוח ליד המסמך וממשיך לעבוד איתו: בלי רקע חוסם, נגרר בכותרת, נסגר ב־Esc או ב־✕.
import { el } from '../../util.js'

/** @param {{ title: string, body: any, buttons: { label: string, cls?: string, run?: () => void }[], onClose?: () => void, size?: string }} o
 * כפתור בלי run סוגר */
export function floatPanel({ title, body, buttons, onClose, size = '' }) {
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    box.remove()
    onClose?.()
  }
  const head = el(
    'div',
    { class: 'dlg-head' },
    el('h2', {}, title),
    el('button', { class: 'dlg-x', title: 'סגירה (Esc)', onclick: close }, '✕')
  )
  const box = el(
    'div',
    { class: 'dlg float-panel ' + size, role: 'dialog', 'aria-label': title },
    head,
    el('div', { class: 'dlg-body' }, body),
    el(
      'div',
      { class: 'dlg-foot' },
      ...buttons.map(b => el('button', { class: 'btn ' + (b.cls || ''), onclick: b.run || close }, b.label))
    )
  )
  box.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    close()
  })
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return
    const at = box.getBoundingClientRect(),
      dx = e.clientX - at.left,
      dy = e.clientY - at.top
    const move = ev => {
      box.style.left = Math.max(0, Math.min(innerWidth - at.width, ev.clientX - dx)) + 'px'
      box.style.top = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy)) + 'px'
      box.style.bottom = box.style.right = 'auto'
    }
    const up = () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
  })
  document.body.append(box)
  return { box, close }
}
