// בורר גופנים עם תצוגה מקדימה – כל גופן מוצג בשמו ובדוגמה עברית באותו גופן (המוטמעים וגם המותקנים במחשב).
// רשימת select רגילה ב־Windows לא מציירת כל אפשרות בגופן שלה, ולכן לחיצה בעכבר על בורר גופן פותחת חלונית משלנו.
// ה־select נשאר המקור: הבחירה כותבת אליו ושולחת change, כך שכל מי שמאזין לו (רצועה, חלונות) לא משתנה.
// במקלדת ה־select עובד כרגיל. הגופנים נטענים לתצוגה רק כשהשורה נראית (IntersectionObserver) – יש מחשבים עם מאות גופנים.
import { el } from '../util.js'
import { setFontPicker } from '../doc/fonts.js'
import { placeFloating } from './float.js'

const SAMPLE = 'אבגד הוזח טיכל'
let open = null

function close() {
  if (!open) return
  document.removeEventListener('mousedown', open.outside, true)
  open.io.disconnect()
  open.box.remove()
  open = null
}

function show(select) {
  close()
  const box = el('div', { class: 'fp-box', role: 'listbox', 'aria-label': 'גופנים' })
  const search = el('input', {
    type: 'search',
    class: 'fp-search',
    placeholder: 'חיפוש גופן',
    'aria-label': 'חיפוש גופן'
  })
  const list = el('div', { class: 'fp-list' })
  box.append(search, list)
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
    if (select.value !== v) {
      select.value = v
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }
  const row = o => {
    const r = el(
      'div',
      {
        class: 'fp-row' + (o.value === select.value ? ' cur' : ''),
        role: 'option',
        'data-f': o.value,
        title: o.title || o.textContent
      },
      el('span', { class: 'fp-name' }, o.textContent),
      o.value ? el('span', { class: 'fp-sample' }, SAMPLE) : null
    )
    r.addEventListener('mousedown', e => e.preventDefault())
    r.addEventListener('click', () => pick(o.value))
    if (o.value) io.observe(r)
    return r
  }
  const paint = () => {
    const q = search.value.trim().toLowerCase()
    list.replaceChildren()
    for (const node of select.children) {
      const opts = node.tagName === 'OPTGROUP' ? [...node.children] : [node]
      const shown = opts.filter(o => !q || (o.textContent + ' ' + o.value).toLowerCase().includes(q))
      if (!shown.length) continue
      if (node.tagName === 'OPTGROUP') list.append(el('div', { class: 'fp-group' }, node.label))
      list.append(...shown.map(row))
    }
    if (!list.children.length) list.append(el('p', { class: 'fp-empty' }, 'לא נמצא גופן'))
  }
  search.oninput = paint
  search.onkeydown = e => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      select.focus()
    }
    if (e.key === 'Enter') {
      const first = list.querySelector('.fp-row')
      if (first) {
        e.preventDefault()
        pick(first.dataset.f)
      }
    }
  }
  paint()
  document.body.append(box)
  placeFloating(select, box, { placement: 'bottom-end' })
  list.querySelector('.fp-row.cur')?.scrollIntoView({ block: 'center' })
  search.focus({ preventScroll: true })
  const outside = e => {
    if (!box.contains(e.target) && e.target !== select) close()
  }
  document.addEventListener('mousedown', outside, true)
  open = { box, io, outside }
}

function attach(select) {
  select.addEventListener('mousedown', e => {
    if (e.button !== 0 || select.disabled) return
    e.preventDefault()
    if (open) close()
    else show(select)
  })
}

export function installFontPicker() {
  setFontPicker(attach)
}
