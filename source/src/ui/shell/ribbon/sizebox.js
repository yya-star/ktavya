import { placeFloating } from '../../float.js'
import { el } from '../../../util.js'

// בורר גודל כמו ב־Word: שדה שמקלידים בו כל גודל, וחץ שפותח את כל הרשימה (לא רק מה שמתאים להקלדה),
// עם הגודל הנוכחי מסומן. בוחרים בעכבר או בחצים ו־Enter; Escape סוגר.
export const SIZES = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72]

/** @param {{ apply: (value: string) => boolean, cancel: () => void, office: boolean }} handlers */
export function sizeBox({ apply, cancel, office }) {
  const input = el('input', {
    class: 'rsel rsize',
    title: 'גודל הגופן (נקודות) – בחירה מהרשימה או הקלדה',
    'aria-label': 'גודל הגופן',
    placeholder: 'גודל',
    inputmode: 'decimal',
    role: 'combobox',
    'aria-expanded': 'false',
    'aria-autocomplete': 'none',
    'data-k': 'size'
  })
  const arrow = el(
    'button',
    { type: 'button', class: 'rsize-arrow', tabindex: '-1', 'aria-label': 'רשימת הגדלים' },
    '▾'
  )
  const box = el('span', { class: 'rsize-box' }, input, arrow)
  if (office) {
    input.title = 'גודל הגופן (Ctrl+Shift+P)'
    input.setAttribute('aria-keyshortcuts', 'Control+Shift+P')
  }
  const restore = () => {
    if (office) input.value = input.dataset.currentSize ?? ''
  }
  let list = null
  let active = -1

  function close() {
    list?.remove()
    list = null
    input.setAttribute('aria-expanded', 'false')
    document.removeEventListener('mousedown', outside, true)
    window.removeEventListener('resize', close)
  }
  function outside(e) {
    if (!box.contains(e.target) && !list?.contains(e.target)) close()
  }
  function mark(i) {
    active = Math.max(0, Math.min(SIZES.length - 1, i))
    list.querySelectorAll('.rsize-item').forEach((n, k) => n.classList.toggle('on', k === active))
    list.children[active]?.scrollIntoView({ block: 'nearest' })
  }
  function choose(value) {
    input.value = String(value)
    close()
    if (!apply(input.value) && office) {
      input.focus()
      input.select()
    }
  }
  function open() {
    if (list) return close()
    const r = box.getBoundingClientRect()
    list = el(
      'div',
      { class: 'rsize-list', role: 'listbox', 'aria-label': 'גודל הגופן' },
      ...SIZES.map(z =>
        el(
          'div',
          {
            class: 'rsize-item',
            role: 'option',
            onmousedown: e => e.preventDefault(),
            onclick: () => choose(z)
          },
          String(z)
        )
      )
    )
    Object.assign(list.style, {
      top: Math.round(r.bottom + 1) + 'px',
      left: Math.round(r.left) + 'px',
      minWidth: Math.round(r.width) + 'px'
    })
    document.body.append(list)
    input.setAttribute('aria-expanded', 'true')
    if (office) {
      placeFloating(box, list)
      window.addEventListener('resize', close)
    }
    const now = parseFloat(input.value.replace(',', '.'))
    const at = SIZES.indexOf(now)
    const next = SIZES.findIndex(z => z >= now)
    mark(at >= 0 ? at : next >= 0 ? next : now > 0 ? SIZES.length - 1 : 0)
    document.addEventListener('mousedown', outside, true)
  }

  arrow.addEventListener('mousedown', e => e.preventDefault())
  arrow.addEventListener('click', () => {
    open()
    input.focus()
    input.select()
  })
  input.addEventListener('focus', () => input.select())
  input.addEventListener('keydown', e => {
    if (e.isComposing) return
    if (e.key === 'ArrowDown' && (e.altKey || (office && !list))) {
      e.preventDefault()
      open()
    } else if (list && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      mark(active + (e.key === 'ArrowDown' ? 1 : -1))
      input.value = String(SIZES[active])
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(input.value)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      restore()
      cancel()
    }
  })
  input.addEventListener('blur', () => {
    if (office) {
      close()
      restore()
    } else setTimeout(close, 150)
  })
  return box
}
