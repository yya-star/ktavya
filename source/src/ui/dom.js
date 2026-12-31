// רכיבי ממשק בסיסיים: דיאלוג, תפריט, הודעה
import { placeFloating } from './float.js'
import { el } from '../util.js'

// Enter בשדה של ערך אחד הוא "אישור", כמו ב־Word. לא בחיפוש, לא בטבלת נתונים, ולא כשהחלון טיפל במקש בעצמו
const VALUE_FIELD =
  'input:is(:not([type]), [type=text], [type=number], [type=url], [type=password]):not([role=searchbox])'
function enterAccepts(e, foot) {
  if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.shiftKey) return
  const field = e.target,
    ok = foot.querySelectorAll('.pri:not(.danger, :disabled)')
  if (
    ok.length !== 1 ||
    !field.matches?.(VALUE_FIELD) ||
    field.readOnly ||
    field.closest('table, .settings, .style-manager')
  )
    return
  e.preventDefault()
  field.blur() // הערך שהוקלד נקלט (change) לפני האישור
  ok[0].click()
  if (field.isConnected) field.focus()
}

/** focus – השדה שמקבל את המיקוד בפתיחה (או פונקציה שמחזירה אותו); בלי – השדה הראשון.
 * @param {{ title: any, body: any, buttons?: any[], size?: string, onClose?: Function, beforeClose?: Function, focus?: HTMLElement | (() => HTMLElement | null) }} o */
export function dialog({ title, body, buttons = [], size = '', onClose, focus, beforeClose }) {
  const back = el('div', { class: 'dlg-back' })
  const box = el('div', { class: 'dlg ' + size, role: 'dialog', 'aria-modal': 'true', 'aria-label': title })
  const prevFocus = document.activeElement
  const finishClose = v => {
    if (!back.isConnected) return
    if (openMenu?._owner === back) closeMenu()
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
    // תפריט צף שמעל הדיאלוג סוגר את עצמו ומחזיר את המיקוד לפני טיפול בדיאלוג.
    if (e.target?.closest?.('.fp-office, .menu, .look-panel')) return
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
      if (e.target?.matches?.('.settings-organized .set-search') && e.target.value.trim()) return
      e.stopPropagation()
      e.preventDefault()
      close(null)
    }
  }
  document.addEventListener('keydown', onKey, true)
  box.addEventListener('keydown', e => enterAccepts(e, foot))
  document.body.append(back)
  // המיקוד אחרי שהדיאלוג על המסך, כדי שהמקש שפתח אותו לא יוקלד לתוך השדה
  setTimeout(() => {
    if (!box.isConnected) return
    const want = typeof focus === 'function' ? focus() : focus
    // בקבוצת בחירה המיקוד הוא באפשרות שנבחרה, ולא בראשונה
    const first = 'input:not([type=radio]:not(:checked)),select,textarea,button.pri'
    // השדה הראשון שרואים: בחלון עם לשוניות השדות של הלשוניות האחרות מוסתרים ולא מקבלים מיקוד
    const seen = [...box.querySelectorAll(first)].find(n => !n.disabled && n.getClientRects().length)
    ;(want || seen || b.querySelector('button') || box.querySelector('button'))?.focus()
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
      'aria-label': label || title,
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
    dialog({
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
  // לחיצה שנייה על אותו פקד סוגרת אותו, בלי לאבד את הבחירה בעורך.
  if (anchor instanceof HTMLElement && openMenu?.isConnected && openMenu._anchor === anchor) {
    const previous = openMenu._previous
    closeMenu()
    previous?.focus({ preventScroll: true })
    return
  }
  closeMenu()
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const owner = anchor instanceof HTMLElement ? anchor.closest('.dlg-back') : active?.closest('.dlg-back')
  const previous = owner && !owner.contains(active) && anchor instanceof HTMLElement ? anchor : active
  const all = []
  const clean = list =>
    list.filter(Boolean).reduce((out, it) => {
      if (it !== '-' || (out.length && out.at(-1) !== '-')) out.push(it)
      return out
    }, [])
  const finish = it => {
    closeMenu()
    previous?.focus({ preventScroll: true })
    it.run && it.run()
  }
  function build(list, parent = null) {
    const m = el('div', {
      class: 'menu' + (parent ? ' msub' : '') + (opts.commandRows ? ' command-menu' : ''),
      role: 'menu',
      tabindex: '-1'
    })
    // התפריט נבנה בגוף המסמך, ולכן עליו להיות מעל הדיאלוג שפתח אותו.
    if (owner) m.style.zIndex = String((Number(getComputedStyle(owner).zIndex) || 2000) + 1)
    list = clean(list)
    if (list.at(-1) === '-') list.pop()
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
      row.setAttribute('aria-expanded', 'true')
      const sub = build(it.sub.filter(Boolean), { row, menu: m, closeMe: closeChild })
      document.body.append(sub.el)
      placeBeside(row, sub.el)
      child = {
        row,
        ...sub,
        close: () => {
          row.classList.remove('open')
          row.setAttribute('aria-expanded', 'false')
          sub.close()
        }
      }
      if (focus) sub.focusFirst()
    }
    for (const it of list) {
      if (it === '-') {
        m.append(el('div', { class: 'msep' }))
        continue
      }
      const heading = it.cls === 'mhead'
      const row = el(
        'div',
        {
          role: heading ? 'presentation' : typeof it.checked === 'boolean' ? 'menuitemcheckbox' : 'menuitem',
          'aria-checked': !heading && typeof it.checked === 'boolean' ? String(it.checked) : null,
          'aria-disabled': it.disabled ? 'true' : null,
          tabindex: '-1',
          class: 'mi' + (it.cls ? ' ' + it.cls : '') + (it.sub ? ' has-sub' : '')
        },
        it.swatch ? el('span', { class: 'swatch' }) : null,
        !heading && !it.html && (opts.commandRows || it.icon || typeof it.checked === 'boolean')
          ? el('span', { class: 'mi-icon', 'aria-hidden': 'true', html: it.checked ? '✓ ' : it.icon || '' })
          : null,
        it.html
          ? el('span', { html: it.html })
          : el('span', { class: 'mi-label' }, it.label, it.note ? el('small', { class: 'mi-note' }, it.note) : null),
        it.sub ? el('span', { class: 'mi-subarrow', 'aria-hidden': 'true' }, ' ◂') : null,
        it.key ? el('span', { class: 'k' }, it.key) : null
      )
      if (it.color) row.style.setProperty('--nc', it.color)
      if (it.commandId) row.dataset.cmd = it.commandId
      if (it.title) row.title = it.title
      row.addEventListener('mousedown', e => e.preventDefault())
      if (heading || it.disabled) {
        row.addEventListener('mouseenter', () => {
          clearTimeout(timer)
          if (child) timer = setTimeout(closeChild, HOVER_MS)
        })
        m.append(row)
        continue
      }
      if (it.sub) {
        row.setAttribute('aria-haspopup', 'menu')
        row.setAttribute('aria-expanded', 'false')
        row.addEventListener('click', () => openChild(row, it, true))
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
    const rows = [...m.querySelectorAll('[role^=menuitem]:not([aria-disabled=true])')].filter(
      row => row instanceof HTMLElement
    )
    let typed = '',
      typedAt = 0
    const focusRow = row => {
      clearTimeout(timer)
      if (child && child.row !== row) closeChild()
      row.focus()
    }
    m.onkeydown = e => {
      const i = rows.findIndex(row => row === document.activeElement)
      const rtl = getComputedStyle(m).direction === 'rtl'
      const forward = rtl ? 'ArrowLeft' : 'ArrowRight',
        back = rtl ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === 'Escape' || (e.key === back && parent)) {
        e.preventDefault()
        e.stopPropagation()
        if (child && e.key === 'Escape') {
          const row = child.row
          closeChild()
          row.focus({ preventScroll: true })
          return
        }
        if (parent) {
          parent.closeMe()
          parent.row.focus({ preventScroll: true })
          return
        }
        closeMenu()
        previous?.focus({ preventScroll: true })
        return
      }
      if (e.key === 'Tab') {
        e.preventDefault()
        e.stopPropagation()
        closeMenu()
        previous?.focus({ preventScroll: true })
        return
      }
      if ((e.key === forward || e.key === 'Enter' || e.key === ' ') && rows[i]?._open) {
        e.preventDefault()
        e.stopPropagation()
        rows[i]._open(true)
        return
      }
      if (['Enter', ' '].includes(e.key)) {
        e.preventDefault()
        e.stopPropagation()
        rows[i]?.click()
        return
      }
      const target = { ArrowDown: i + 1, ArrowUp: i < 0 ? rows.length - 1 : i - 1, Home: 0, End: rows.length - 1 }[
        e.key
      ]
      if (target !== undefined && rows.length) {
        e.preventDefault()
        e.stopPropagation()
        focusRow(rows[(target + rows.length) % rows.length])
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && rows.length) {
        const letter = e.key.toLocaleLowerCase()
        const now = Date.now()
        typed = now - typedAt < 700 && typed !== letter ? typed + letter : letter
        typedAt = now
        const ordered = [...rows.slice(i + 1), ...rows.slice(0, i + 1)]
        const match = ordered.find(r =>
          (r.querySelector('.mi-label')?.textContent || r.textContent).trim().toLocaleLowerCase().startsWith(typed)
        )
        if (match) {
          e.preventDefault()
          e.stopPropagation()
          focusRow(match)
        }
      }
    }
    function close() {
      closeChild()
      m.remove()
      const at = all.indexOf(m)
      if (at >= 0) all.splice(at, 1)
    }
    return { el: m, close, focusFirst: () => (rows[0] || m).focus({ preventScroll: true }) }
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
  m._anchor = anchor
  m._owner = owner
  m._previous = previous
  if (anchor instanceof HTMLButtonElement) {
    anchor.setAttribute('aria-haspopup', 'menu')
    anchor.setAttribute('aria-expanded', 'true')
  }
  m._close = root.close
  document.addEventListener('mousedown', outside, true)
  function outside(e) {
    if (anchor instanceof HTMLButtonElement && anchor.contains(e.target)) return
    if (!all.some(x => x.contains(e.target))) closeMenu()
  }
  m._outside = outside
  return m
}
// תפריט משנה לצד הפריט: משמאל (בממשק מימין לשמאל), ואם אין מקום – מימין; ובגובה הפריט
function placeBeside(row, sub) {
  const rtl = getComputedStyle(row).direction === 'rtl'
  placeFloating(row, sub, { placement: rtl ? 'left-start' : 'right-start', gap: -2, crossAxis: true })
}
export function closeMenu() {
  if (openMenu) {
    if (openMenu._anchor instanceof HTMLButtonElement) openMenu._anchor.setAttribute('aria-expanded', 'false')
    document.removeEventListener('mousedown', openMenu._outside, true)
    const { _close, _closed } = openMenu
    openMenu = null
    _close()
    _closed?.()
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
