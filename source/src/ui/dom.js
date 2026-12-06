// רכיבי ממשק בסיסיים: דיאלוג, תפריט, הודעה
import { el } from '../util.js'

export function dialog({ title, body, buttons = [], size = '', onClose }) {
  const back = el('div', { class: 'dlg-back' })
  const box = el('div', { class: 'dlg ' + size, role: 'dialog' })
  const prevFocus = document.activeElement
  const close = (v) => {
    back.remove(); document.removeEventListener('keydown', onKey, true); onClose && onClose(v)
    // החזרת המיקוד לעורך
    setTimeout(() => { if (!document.querySelector('.dlg-back') && prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus() }, 0)
  }
  const head = el('div', { class: 'dlg-head' }, el('h2', {}, title), el('button', { class: 'dlg-x', title: 'סגירה (Esc)', onclick: () => close(null) }, '✕'))
  const b = el('div', { class: 'dlg-body' })
  if (typeof body === 'function') body(b, close); else if (body) b.append(body)
  const foot = el('div', { class: 'dlg-foot' })
  for (const bt of buttons) foot.append(el('button', { class: 'btn ' + (bt.cls || ''), onclick: async () => { const r = bt.click ? await bt.click(close) : undefined; if (r !== false && bt.close !== false) close(bt.value) } }, bt.label))
  box.append(head, b)
  if (buttons.length) box.append(foot)
  back.append(box)
  back.addEventListener('mousedown', e => { if (e.target === back) close(null) })
  function onKey(e) { if (!back.isConnected) { document.removeEventListener('keydown', onKey, true); return } if (back!==[...document.querySelectorAll('.dlg-back')].at(-1))return; if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(null) } }
  document.addEventListener('keydown', onKey, true)
  document.body.append(back)
  setTimeout(() => { const f = box.querySelector('input,select,textarea,button.pri'); if (f) f.focus() }, 30)
  return { close, box, body: b }
}

export function confirmDlg(title, text, okLabel = 'אישור', danger = false) {
  return new Promise(res => {
    dialog({ title, size: 'small', body: el('div', { style: { lineHeight: 1.6 } }, text), buttons: [{ label: okLabel, cls: danger ? 'pri danger' : 'pri', click: () => res(true) }, { label: 'ביטול', click: () => res(false) }], onClose: v => { if (v == null) res(false) } })
  })
}

export function promptDlg(title, label, value = '') {
  return new Promise(res => {
    const inp = el('input', { type: 'text', value, style: { width: '100%', height: '30px', border: '1px solid var(--line)', borderRadius: '5px', padding: '0 8px' } })
    let done = false
    const d = dialog({ title, size: 'small', body: el('div', {}, el('div', { class: 'hint' }, label), inp), buttons: [{ label: 'אישור', cls: 'pri', click: () => { done = true; res(inp.value) } }, { label: 'ביטול', click: () => { done = true; res(null) } }], onClose: () => { if (!done) res(null) } })
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { done = true; res(inp.value); d.close(true) } })
    setTimeout(() => { inp.focus(); inp.select() }, 40)
  })
}

let openMenu = null
export function menu(anchor, items, opts = {}) {
  closeMenu()
  const m = el('div', { class: 'menu' })
  for (const it of items) {
    if (it === '-') { m.append(el('div', { class: 'msep' })); continue }
    const row = el('div', { class: 'mi' + (it.cls ? ' ' + it.cls : ''), style: it.color ? { '--nc': it.color } : null },
      it.swatch ? el('span', { class: 'swatch' }) : null,
      it.html ? el('span', { html: it.html }) : el('span', {}, it.label),
      it.key ? el('span', { class: 'k' }, it.key) : null)
    row.addEventListener('mousedown', e => { e.preventDefault() })
    row.addEventListener('click', () => { closeMenu(); it.run && it.run() })
    m.append(row)
  }
  document.body.append(m)
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, bottom: anchor.y, top: anchor.y }
  const w = m.offsetWidth, h = m.offsetHeight
  let right = window.innerWidth - r.right
  if (right + w > window.innerWidth - 4) right = window.innerWidth - w - 4
  m.style.right = Math.max(4, right) + 'px'
  m.style.top = Math.min(r.bottom + 2, window.innerHeight - h - 4) + 'px'
  openMenu = m
  setTimeout(() => document.addEventListener('mousedown', outside, true), 0)
  function outside(e) { if (!m.contains(e.target)) closeMenu() }
  m._outside = outside
  return m
}
export function closeMenu() {
  if (openMenu) { document.removeEventListener('mousedown', openMenu._outside, true); openMenu.remove(); openMenu = null }
}

let toastBox = null
export function toast(msg, actions = [], ms = 4500) {
  if (!toastBox) { toastBox = el('div', { class: 'toasts' }); document.body.append(toastBox) }
  const t = el('div', { class: 'toast' }, el('span', {}, msg))
  for (const a of actions) t.append(el('button', { onclick: () => { a.run(); t.remove() } }, a.label))
  toastBox.append(t)
  setTimeout(() => t.remove(), ms)
  return t
}
