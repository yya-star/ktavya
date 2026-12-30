// בורר גופנים עם תצוגה מקדימה – כל גופן מוצג בשמו ובדוגמה עברית באותו גופן (המוטמעים וגם המותקנים במחשב).
// רשימת select רגילה ב־Windows לא מציירת כל אפשרות בגופן שלה, ולכן לחיצה בעכבר על בורר גופן פותחת חלונית משלנו.
// ה־select נשאר המקור: הבחירה כותבת אליו ושולחת change, כך שכל מי שמאזין לו (רצועה, חלונות) לא משתנה.
// הגופנים נטענים לתצוגה רק כשהשורה נראית (IntersectionObserver) – יש מחשבים עם מאות גופנים.
import { docState } from '../ctx/doc.js'
import { selectedText } from './fontselection.js'
import { el } from '../util.js'
import { setFontPicker } from '../doc/fonts.js'
import { placeFloating } from './float.js'

const SAMPLE = 'אבגד הוזח טיכל'
let open = null
const recent = []
const richPicker = select =>
  select.matches('body.office-active :is(.ribbon, .minibar) [data-k=font], .office-font select[data-font-picker]')

export function rememberFont(v) {
  if (!v) return
  const i = recent.indexOf(v)
  if (i >= 0) recent.splice(i, 1)
  recent.unshift(v)
  recent.length = Math.min(recent.length, 4)
}

function close() {
  if (!open) return
  document.removeEventListener('mousedown', open.outside, true)
  window.removeEventListener('resize', close)
  if (open.box.classList.contains('fp-office')) open.select.setAttribute('aria-expanded', 'false')
  open.io.disconnect()
  const box = open.box
  open = null
  box.remove()
}

export function showFontPicker(select) {
  close()
  const office = richPicker(select)
  const returnFocus = () => {
    if (office && select.closest('.ribbon, .minibar')) docState.activeView()?.focus()
    else select.focus()
  }
  const box = el('div', { class: 'fp-box', role: 'listbox', 'aria-label': 'גופנים' })
  const search = el('input', {
    type: 'search',
    class: 'fp-search',
    placeholder: 'חיפוש גופן',
    'aria-label': 'חיפוש גופן'
  })
  const list = el('div', { class: 'fp-list' })
  const preview = el(
    'div',
    { class: 'fp-preview', dir: 'auto' },
    office ? selectedText(docState.activeView()?.state, SAMPLE) : ''
  )
  const sample = el('div', { class: 'fp-example' }, preview)
  const reset = el(
    'button',
    { type: 'button', class: 'fp-reset', onmousedown: e => e.preventDefault(), onclick: () => pick('') },
    'גופן לפי הסגנון'
  )
  if (office) {
    box.classList.add('fp-office')
    box.setAttribute('role', 'dialog')
    list.id = 'ribbon-font-options'
    list.setAttribute('role', 'listbox')
    list.setAttribute('aria-label', 'גופנים')
    search.setAttribute('role', 'combobox')
    search.setAttribute('aria-controls', list.id)
    search.setAttribute('aria-expanded', 'true')
    select.setAttribute('aria-expanded', 'true')
    box.append(search, sample, list, reset)
  } else box.append(search, list)
  let active
  const highlight = (node, scroll = false) => {
    active?.classList.remove('fp-active')
    active = node
    sample.hidden = !node
    if (!node) {
      search.removeAttribute('aria-activedescendant')
      return
    }
    node.classList.add('fp-active')
    search.setAttribute('aria-activedescendant', node.id)
    preview.style.fontFamily = '"' + node.dataset.f + '", serif'
    if (scroll) node.scrollIntoView({ block: 'nearest' })
  }
  const io = new IntersectionObserver(
    es => {
      for (const e of es)
        if (e.isIntersecting) {
          const s = e.target.querySelector('.fp-sample')
          if (!(s instanceof HTMLElement) || !(e.target instanceof HTMLElement)) continue
          s.style.fontFamily = `"${e.target.dataset.f}", serif`
          io.unobserve(e.target)
        }
    },
    { root: list }
  )
  const pick = v => {
    close()
    if (office && select.closest('.ribbon, .minibar')) rememberFont(v)
    if (select.value !== v || (office && (!v || select.closest('.office-font')))) {
      select.value = v
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }
    if (office) returnFocus()
  }
  let seq = 0
  const row = o => {
    const r = el(
      'div',
      {
        class: 'fp-row' + (o.value === select.value ? ' cur' : ''),
        role: 'option',
        'data-f': o.value,
        title: o.title || o.textContent
      },
      el('span', { class: 'fp-name' }, o.dataset.fullName || o.textContent),
      o.value ? el('span', { class: 'fp-sample' }, SAMPLE) : null
    )
    r.addEventListener('mousedown', e => e.preventDefault())
    r.addEventListener('click', () => pick(o.value))
    if (office) {
      r.id = 'fp-choice-' + ++seq
      r.setAttribute('aria-selected', String(o.value === select.value))
      r.addEventListener('mousemove', e => {
        if (r !== active && (e.movementX || e.movementY)) highlight(r)
      })
    }
    if (o.value) io.observe(r)
    return r
  }
  const paint = () => {
    const q = search.value.trim().toLowerCase()
    io.disconnect()
    list.replaceChildren()
    const options = office && !q && recent.length ? Array.from(select.options) : []
    const top = recent.map(v => options.find(o => o.value === v)).filter(Boolean)
    if (top.length) list.append(el('div', { class: 'fp-group' }, 'גופנים אחרונים'), ...top.map(row))
    for (const node of select.children) {
      const opts = node.tagName === 'OPTGROUP' ? [...node.children] : [node]
      const shown = opts.filter(
        o =>
          (!office || (o.value && !top.includes(o))) &&
          (!q || ((o.dataset.fullName || o.textContent) + ' ' + o.value).toLowerCase().includes(q))
      )
      if (!shown.length) continue
      if (node.tagName === 'OPTGROUP') list.append(el('div', { class: 'fp-group' }, node.label))
      list.append(...shown.map(row))
    }
    if (office) {
      const items = [...list.querySelectorAll('.fp-row')]
      const match = q
        ? items.find(
            r => r.dataset.f.toLowerCase() === q || r.querySelector('.fp-name').textContent.toLowerCase() === q
          )
        : list.querySelector('.cur')
      highlight(match || items[0])
      list.scrollTop = 0
      if (q && match) match.scrollIntoView({ block: 'nearest' })
    }
    if (!list.children.length) list.append(el('p', { class: 'fp-empty' }, 'לא נמצא גופן'))
  }
  search.oninput = paint
  search.onkeydown = e => {
    if (e.isComposing) return
    if (office && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(e.key)) {
      e.preventDefault()
      e.stopPropagation()
      const items = [...list.querySelectorAll('.fp-row')]
      const step =
        (e.key.endsWith('Up') ? -1 : 1) *
        (e.key.startsWith('Page') ? Math.max(1, Math.floor(list.clientHeight / 34) - 1) : 1)
      highlight(items[Math.max(0, Math.min(items.length - 1, items.indexOf(active) + step))], true)
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      returnFocus()
    }
    if (e.key === 'Enter') {
      if (office) {
        e.preventDefault()
        e.stopPropagation()
      }
      const first = office ? active : list.querySelector('.fp-row')
      if (first) {
        e.preventDefault()
        pick(first.dataset.f)
      }
    }
  }
  paint()
  document.body.append(box)
  placeFloating(select, box, { placement: 'bottom-end' })
  if (!office || !recent.length) list.querySelector('.fp-row.cur')?.scrollIntoView({ block: 'center' })
  if (office) {
    window.addEventListener('resize', close)
    box.addEventListener('focusout', () =>
      queueMicrotask(() => {
        if (open?.box === box && !box.contains(document.activeElement)) close()
      })
    )
    box.addEventListener('keydown', e => {
      if (e.key === 'Tab' && select.closest('.office-font')) {
        e.preventDefault()
        if ((e.target === reset && !e.shiftKey) || (e.target === search && e.shiftKey)) {
          close()
          returnFocus()
        } else (e.target === reset ? search : reset).focus()
      }
    })
    reset.onkeydown = e => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close()
        returnFocus()
      }
    }
  }
  search.focus({ preventScroll: true })
  const outside = e => {
    if (!box.contains(e.target) && e.target !== select) close()
  }
  document.addEventListener('mousedown', outside, true)
  open = { box, io, outside, select }
}

function attach(select) {
  select.addEventListener('keydown', e => {
    if (!richPicker(select) || select.disabled || !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    showFontPicker(select)
  })
  select.addEventListener('mousedown', e => {
    if (e.button !== 0 || select.disabled) return
    e.preventDefault()
    if (open?.select === select) close()
    else showFontPicker(select)
  })
}

export function installFontPicker() {
  setFontPicker(attach)
}
