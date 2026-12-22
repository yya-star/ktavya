// רכיבי ממשק בסיסיים: דיאלוג, תפריט, הודעה
import { placeFloating } from './float.js'
import { el } from '../util.js'

/** focus – השדה שמקבל את המיקוד בפתיחה (או פונקציה שמחזירה אותו); בלי – השדה הראשון.
 * @param {{ title: any, body: any, buttons?: any[], size?: string, onClose?: Function, beforeClose?: Function, focus?: HTMLElement | (() => HTMLElement | null) }} o */
export function dialog({ title, body, buttons = [], size = '', onClose, focus, beforeClose }) {
  const back = el('div', { class: 'dlg-back' })
  const box = el('div', { class: 'dlg ' + size, role: 'dialog', 'aria-modal': 'true', 'aria-label': title })
  const prevFocus = document.activeElement
  const finishClose = v => {
    if (!back.isConnected) return
    back.remove()
    document.removeEventListener('keydown', onKey, true)
    onClose && onClose(v)
    // החזרת המיקוד לעורך
    setTimeout(() => {
      if (!document.querySelector('.dlg-back') && prevFocus instanceof HTMLElement && prevFocus.isConnected)
        prevFocus.focus()
    }, 0)
  }
  let checking = false
  const close = v => {
    if (!back.isConnected) return false
    if (!beforeClose) {
      finishClose(v)
      return true
    }
    if (checking) return false
    checking = true
    return Promise.resolve()
      .then(() => beforeClose(v))
      .then(allowed => {
        if (allowed === false) return false
        finishClose(v)
        return true
      })
      .finally(() => {
        checking = false
      })
  }
  const head = el(
    'div',
    { class: 'dlg-head' },
    el('h2', {}, title),
    el('button', { class: 'dlg-x', title: 'סגירה (Esc)', onclick: () => close(null) }, '✕')
  )
  const b = el('div', { class: 'dlg-body' })
  if (typeof body === 'function') body(b, close)
  else if (body) b.append(body)
  const foot = el('div', { class: 'dlg-foot' })
  for (const bt of buttons)
    foot.append(
      el(
        'button',
        {
          class: 'btn ' + (bt.cls || ''),
          onclick: async () => {
            const r = bt.click ? await bt.click(close) : undefined
            if (r !== false && bt.close !== false) close(bt.value)
          }
        },
        bt.label
      )
    )
  box.append(head, b)
  if (buttons.length) box.append(foot)
  back.append(box)
  back.addEventListener('mousedown', e => {
    if (e.target === back) close(null)
  })
  function onKey(e) {
    if (!back.isConnected) {
      document.removeEventListener('keydown', onKey, true)
      return
    }
    if (back !== [...document.querySelectorAll('.dlg-back')].at(-1)) return
    if (e.key === 'Tab') {
      const items = [...box.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')].filter(
        n => !n.disabled && n.tabIndex >= 0 && n.getClientRects().length
      )
      const first = items[0],
        last = items.at(-1)
      if (first && (!box.contains(document.activeElement) || document.activeElement === (e.shiftKey ? first : last))) {
        e.preventDefault()
        const target = e.shiftKey ? last : first
        target.focus()
      }
    }
    if (e.key === 'Escape') {
      if (e.target?.matches?.('input.rec[data-recording]')) return
      e.stopPropagation()
      e.preventDefault()
      close(null)
    }
  }
  document.addEventListener('keydown', onKey, true)
  document.body.append(back)
  // המיקוד אחרי שהדיאלוג על המסך, כדי שהמקש שפתח אותו לא יוקלד לתוך השדה
  setTimeout(() => {
    if (!box.isConnected) return
    const want = typeof focus === 'function' ? focus() : focus
    ;(want || box.querySelector('input,select,textarea,button.pri') || box.querySelector('button'))?.focus()
  }, 30)
  return { close, box, body: b }
}

export function confirmDlg(title, text, okLabel = 'אישור', danger = false) {
  return new Promise(res => {
    dialog({
      title,
      size: 'small',
      body: el('div', { style: { lineHeight: 1.6 } }, text),
      buttons: [
        { label: okLabel, cls: danger ? 'pri danger' : 'pri', click: () => res(true) },
        { label: 'ביטול', click: () => res(false) }
      ],
      onClose: v => {
        if (v == null) res(false)
      }
    })
  })
}

export function promptDlg(title, label, value = '') {
  return new Promise(res => {
    const inp = el('input', {
      type: 'text',
      value,
      style: {
        width: '100%',
        height: '30px',
        border: '1px solid var(--line)',
        borderRadius: '5px',
        padding: '0 8px'
      }
    })
    let done = false
    const d = dialog({
      title,
      size: 'small',
      body: el('div', {}, el('div', { class: 'hint' }, label), inp),
      buttons: [
        {
          label: 'אישור',
          cls: 'pri',
          click: () => {
            done = true
            res(inp.value)
          }
        },
        {
          label: 'ביטול',
          click: () => {
            done = true
            res(null)
          }
        }
      ],
      onClose: () => {
        if (!done) res(null)
      }
    })
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        done = true
        res(inp.value)
        d.close(true)
      }
    })
    setTimeout(() => {
      inp.focus()
      inp.select()
    }, 40)
  })
}

let openMenu = null
// תפריט נפתח. פריט עם sub נפתח לצד הפריט (כמו תפריט "התחל"): במעבר העכבר, בלחיצה או בחץ שמאלה;
// חץ ימינה או Esc בתפריט המשנה חוזרים לפריט שפתח אותו.
const HOVER_MS = 220
export function menu(anchor, items, opts = {}) {
  closeMenu()
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const all = []
  const finish = it => {
    closeMenu()
    previous?.focus({ preventScroll: true })
    it.run && it.run()
  }
  function build(list, parent = null) {
    const m = el('div', { class: 'menu' + (parent ? ' msub' : ''), role: 'menu' })
    all.push(m)
    let child = null,
      timer = null
    const closeChild = () => {
      clearTimeout(timer)
      if (!child) return
      child.close()
      child = null
    }
    const openChild = (row, it, focus) => {
      clearTimeout(timer)
      if (child?.row === row) {
        if (focus) child.focusFirst()
        return
      }
      closeChild()
      for (const r of m.querySelectorAll('.mi.open')) r.classList.remove('open')
      row.classList.add('open')
      const sub = build(it.sub.filter(Boolean), { row, menu: m, closeMe: closeChild })
      document.body.append(sub.el)
      placeBeside(row, sub.el)
      child = { row, ...sub, close: () => (row.classList.remove('open'), sub.close()) }
      if (focus) sub.focusFirst()
    }
    for (const it of list) {
      if (it === '-') {
        m.append(el('div', { class: 'msep' }))
        continue
      }
      const row = el(
        'div',
        {
          role: it.cls === 'mhead' ? 'presentation' : 'menuitem',
          tabindex: '-1',
          class: 'mi' + (it.cls ? ' ' + it.cls : '') + (it.sub ? ' has-sub' : ''),
          style: it.color ? { '--nc': it.color } : null
        },
        it.swatch ? el('span', { class: 'swatch' }) : null,
        it.html ? el('span', { html: it.html }) : el('span', {}, it.sub ? it.label + ' ◂' : it.label),
        it.key ? el('span', { class: 'k' }, it.key) : null
      )
      if (it.commandId) row.dataset.cmd = it.commandId
      if (it.title) row.title = it.title
      row.addEventListener('mousedown', e => e.preventDefault())
      if (it.sub) {
        row.setAttribute('aria-haspopup', 'menu')
        row.addEventListener('click', () => openChild(row, it, false))
        row.addEventListener('mouseenter', () => {
          clearTimeout(timer)
          timer = setTimeout(() => openChild(row, it, false), HOVER_MS)
        })
        row._open = focus => openChild(row, it, focus)
      } else {
        row.addEventListener('click', () => finish(it))
        // מעבר לפריט אחר סוגר את תפריט המשנה הפתוח (בהשהיה, כדי שתנועה באלכסון אליו לא תסגור אותו)
        row.addEventListener('mouseenter', () => {
          clearTimeout(timer)
          if (child) timer = setTimeout(closeChild, HOVER_MS)
        })
      }
      m.append(row)
    }
    // חזרה מתפריט המשנה לתפריט שפתח אותו ממשיכה את מצבו
    m.addEventListener('mouseenter', () => {
      if (parent) parent.menu._keep?.()
    })
    m._keep = () => clearTimeout(timer)
    const rows = [...m.querySelectorAll('[role=menuitem]')].filter(row => row instanceof HTMLElement)
    m.onkeydown = e => {
      const i = rows.findIndex(row => row === document.activeElement)
      if (e.key === 'Escape' || (e.key === 'ArrowRight' && parent)) {
        e.preventDefault()
        e.stopPropagation()
        if (parent) {
          parent.closeMe()
          parent.row.focus({ preventScroll: true })
          return
        }
        closeMenu()
        previous?.focus()
        return
      }
      if (e.key === 'Tab') {
        closeMenu()
        previous?.focus()
        return
      }
      if ((e.key === 'ArrowLeft' || e.key === 'Enter' || e.key === ' ') && rows[i]?._open) {
        e.preventDefault()
        e.stopPropagation()
        rows[i]._open(true)
        return
      }
      if (['Enter', ' '].includes(e.key)) {
        e.preventDefault()
        rows[i]?.click()
        return
      }
      const target = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: rows.length - 1 }[e.key]
      if (target !== undefined && rows.length) {
        e.preventDefault()
        rows[(target + rows.length) % rows.length].focus()
      }
    }
    function close() {
      closeChild()
      m.remove()
      const at = all.indexOf(m)
      if (at >= 0) all.splice(at, 1)
    }
    return { el: m, close, focusFirst: () => rows[0]?.focus({ preventScroll: true }) }
  }
  const root = build(items.filter(Boolean))
  const m = root.el
  document.body.append(m)
  root.focusFirst()
  const r = anchor.getBoundingClientRect
    ? anchor.getBoundingClientRect()
    : { left: anchor.x, right: anchor.x, bottom: anchor.y, top: anchor.y }
  const w = m.offsetWidth,
    h = m.offsetHeight
  let right = window.innerWidth - r.right
  if (right + w > window.innerWidth - 4) right = window.innerWidth - w - 4
  m.style.right = Math.max(4, right) + 'px'
  m.style.top = Math.min(r.bottom + 2, window.innerHeight - h - 4) + 'px'
  placeFloating(anchor.getBoundingClientRect ? anchor : { x: anchor.x, y: anchor.y }, m, {
    placement: opts.placement || 'bottom-end'
  })
  openMenu = m
  m._all = all
  m._close = root.close
  document.addEventListener('mousedown', outside, true)
  function outside(e) {
    if (!all.some(x => x.contains(e.target))) closeMenu()
  }
  m._outside = outside
  return m
}
// תפריט משנה לצד הפריט: משמאל (בממשק מימין לשמאל), ואם אין מקום – מימין; ובגובה הפריט
function placeBeside(row, sub) {
  const r = row.getBoundingClientRect()
  const w = sub.offsetWidth,
    h = sub.offsetHeight
  let left = r.left - w + 2
  if (left < 4) left = Math.min(r.right - 2, window.innerWidth - w - 4)
  sub.style.left = Math.max(4, left) + 'px'
  sub.style.top = Math.max(4, Math.min(r.top - 5, window.innerHeight - h - 4)) + 'px'
}
export function closeMenu() {
  if (openMenu) {
    document.removeEventListener('mousedown', openMenu._outside, true)
    openMenu._close()
    openMenu = null
  }
}

let toastBox = null
export function toast(msg, actions = [], ms = 4500) {
  if (!toastBox) {
    toastBox = el('div', { class: 'toasts', 'aria-live': 'polite', 'aria-relevant': 'additions' })
    document.body.append(toastBox)
  }
  const t = el('div', { class: 'toast' }, el('span', {}, msg))
  for (const a of actions)
    t.append(
      el(
        'button',
        {
          onclick: () => {
            a.run()
            t.remove()
          }
        },
        a.label
      )
    )
  toastBox.append(t)
  setTimeout(() => t.remove(), ms)
  return t
}
