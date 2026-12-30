// @ts-check
// חלון "סמל": לוח תווים לפי נושא, חיפוש לפי שם או קוד, ואחרונים. לחיצה מוסיפה במקום הסמן והחלון נשאר פתוח.
import { el } from '../../util.js'
import { insertText } from '../../commands.js'
import { recentSymbols, rememberSymbol } from './recent.js'
import { dialog } from '../dom.js'
import { SYMBOL_GROUPS, codeOf, findSymbols, symbolOf } from './data.js'

const COLUMNS = 14
let lastGroup = SYMBOL_GROUPS[0].id

/** כפתור של תו אחד @param {import('./data.js').Sym} sym @param {(sym: import('./data.js').Sym, button: HTMLElement) => void} pick */
export function symbolButton(sym, pick) {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'sym' + ([...sym.shown].length > 2 ? ' sym-word' : ''),
      title: sym.name,
      'aria-label': sym.name,
      onclick: () => pick(sym, button)
    },
    sym.shown
  )
  return button
}

/** @param {string} [group] הקטגוריה שנפתחת ראשונה */
export function symbolDialog(group) {
  if (group) lastGroup = group
  const grid = el('div', { class: 'sym-grid', role: 'group', 'aria-label': 'סמלים' }),
    recent = el('div', { class: 'sym-grid sym-recent', role: 'group', 'aria-label': 'סמלים אחרונים' }),
    big = el('div', { class: 'sym-big', 'aria-hidden': 'true' }),
    name = el('div', { class: 'sym-name' }),
    code = el('div', { class: 'sym-code', dir: 'ltr' }),
    said = el('div', { class: 'hint sym-said', role: 'status' })
  const search = el('input', {
    type: 'text',
    placeholder: 'חיפוש לפי שם או קוד, למשל: חץ, שקל, 05BE',
    'aria-label': 'חיפוש סמל',
    oninput: () => draw()
  })
  let times = 0,
    last = ''
  const show = sym => {
    big.textContent = sym.shown
    name.textContent = sym.name
    code.textContent = codeOf(sym.ch)
  }
  const pick = sym => {
    if (!insertText(sym.ch)) return
    times = sym.ch === last ? times + 1 : 1
    last = sym.ch
    said.textContent = 'נוסף לטקסט' + (times > 1 ? ' ' + times + ' פעמים' : '')
    rememberSymbol(sym.ch)
    drawRecent()
  }
  const fill = (host, list) => {
    host.replaceChildren(
      ...list.map(sym => {
        const button = symbolButton(sym, pick)
        for (const event of ['mouseenter', 'focus']) button.addEventListener(event, () => show(sym))
        return button
      })
    )
  }
  const drawRecent = () => {
    const list = recentSymbols().slice(0, COLUMNS)
    // האחרון שנלחץ עובר לראש, ולכן הרשימה נבנית מחדש רק כשהיא השתנתה, והמיקוד נשאר בלוח
    if (list.join('|') !== recent.dataset.list) fill(recent, list.map(symbolOf))
    recent.dataset.list = list.join('|')
    recentBox.hidden = !list.length
  }
  const recentBox = el('div', { class: 'sym-recents' }, el('h4', {}, 'אחרונים'), recent)
  const tabs = el(
    'div',
    { class: 'sym-tabs', role: 'group', 'aria-label': 'קטגוריות' },
    ...SYMBOL_GROUPS.map(g =>
      el(
        'button',
        {
          type: 'button',
          class: 'sym-tab',
          'data-group': g.id,
          onclick: () => {
            lastGroup = g.id
            search.value = ''
            draw()
          }
        },
        g.name
      )
    )
  )
  const draw = () => {
    const found = search.value.trim() ? findSymbols(search.value) : null,
      current = SYMBOL_GROUPS.find(g => g.id === lastGroup) || SYMBOL_GROUPS[0]
    fill(grid, found || current.list)
    if (found && !found.length)
      grid.append(el('p', { class: 'hint' }, 'לא נמצא סמל כזה. אפשר לחפש גם לפי קוד, למשל 2192.'))
    grid.scrollTop = 0
    for (const b of tabs.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(!found && b.dataset.group === current.id))
    const first = (found || current.list)[0]
    if (first) show(first)
  }
  grid.addEventListener('keydown', e => moveIn(grid, e))
  recent.addEventListener('keydown', e => moveIn(recent, e))
  search.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const first = grid.querySelector('button')
    if (e.key === 'Enter') first?.click()
    else first?.focus()
  })
  draw()
  drawRecent()
  dialog({
    title: 'סמל',
    size: 'symbols-dlg',
    focus: search,
    body: el(
      'div',
      { class: 'symbols' },
      search,
      el('div', { class: 'sym-main' }, tabs, grid),
      recentBox,
      el('div', { class: 'sym-info' }, big, el('div', {}, name, code), said)
    ),
    buttons: [{ label: 'סגירה' }]
  })
}

// חצים בלוח: שורה למעלה ולמטה לפי מה שרואים
function moveIn(host, e) {
  const list = [...host.querySelectorAll('button')],
    at = list.indexOf(document.activeElement)
  if (at < 0) return
  const here = list[at].getBoundingClientRect(),
    side = { ArrowLeft: 1, ArrowRight: -1 }[e.key],
    down = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  let next = null
  if (side) next = list[at + side]
  else if (down) {
    const row = (down > 0 ? list.slice(at) : list.slice(0, at).reverse()).filter(
      b => Math.abs(b.getBoundingClientRect().left - here.left) < 4 && b !== list[at]
    )
    next = row[0]
  } else return
  e.preventDefault()
  next?.focus()
}
