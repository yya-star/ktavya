// חלון "טאבים", כמו ב־Word: מיקום בס״מ, יישור ומוליך לכל תחנה, הגדרה, ניקוי וניקוי הכול, ומרחק ברירת המחדל של החיבור.
// התחנות נשמרות במאפיין tabs של כל הפסקאות שבבחירה (doc/paraframe.js), ומרחק ברירת המחדל – ב־meta.settings.tabStop
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { eachTextblock } from '../../commands/format.js'
import { stillSelected } from '../../commands/transaction.js'
import { LEADERS, TAB_ALIGNS, formatTabs, parseTabs, tabsOf } from '../../doc/paraframe.js'
import { TAB_GAP, tabGap, tabsAttr } from '../../doc/tabplan.js'
import { lineEndOf } from '../../layout/tabfit.js'
import { dialog } from '../dom.js'

const MAX_CM = 55
const round = n => Math.round(n * 100) / 100
let groups = 0

function choices(title, options, value, on) {
  const name = 'ky-tabs-' + ++groups,
    box = el('fieldset', { class: 'ts-group' }, el('legend', {}, title))
  const inputs = options.map(([key, label]) => {
    const input = el('input', { type: 'radio', name, value: key, onchange: () => on(key) })
    box.append(el('label', {}, input, el('span', {}, label)))
    return input
  })
  const set = key => inputs.forEach(i => (i.checked = i.value === key))
  set(value)
  return { box, set }
}

/** @param {number} [select] המיקום (מ״מ) של תחנה שנבחרת מיד */
export function tabsDialog(select) {
  const view = docState.view,
    state = view.state,
    meta = docState.meta
  /** @type {any} */
  let first = null,
    at = 0
  eachTextblock(state, (n, pos) => {
    if (!first) [first, at] = [n, pos]
  })
  if (!first) {
    services.toast('יש להציב את הסמן בפסקה.')
    return
  }
  let list = parseTabs(tabsOf(first, meta)),
    align = 'start',
    leader = 'none'
  const before = formatTabs(list)

  const position = el('input', {
      type: 'number',
      dir: 'ltr',
      min: 0.1,
      max: MAX_CM,
      step: 'any',
      'aria-label': 'מיקום התחנה בס״מ'
    }),
    stops = el('select', { size: 7, class: 'ts-list', 'aria-label': 'התחנות שנקבעו' }),
    gap = el('input', {
      type: 'number',
      dir: 'ltr',
      min: 0.1,
      max: 20,
      step: 'any',
      value: round((tabGap(meta) || TAB_GAP) / 10),
      disabled: meta.word ? true : null,
      title: meta.word ? 'בקובץ Word המרחק הזה נשמר כמו שהוא' : null,
      'aria-label': 'מרחק ברירת המחדל בס״מ'
    }),
    aligns = choices('יישור', TAB_ALIGNS, align, v => (align = v)),
    leaders = choices('מוליך', LEADERS, leader, v => (leader = v))
  const nameOf = (options, key) => options.find(([k]) => k === key)?.[1] || ''
  const picked = () => list.find(t => String(t.pos) === stops.value)

  function draw(select) {
    stops.replaceChildren(
      ...list.map(t =>
        el(
          'option',
          { value: t.pos },
          `${round(t.pos / 10)} ס״מ · ${nameOf(TAB_ALIGNS, t.align)}${t.leader === 'none' ? '' : ' · ' + nameOf(LEADERS, t.leader)}`
        )
      )
    )
    stops.value = select == null ? '' : String(select)
  }
  const showPicked = () => {
    const t = picked()
    if (!t) return
    position.value = String(round(t.pos / 10))
    aligns.set((align = t.align))
    leaders.set((leader = t.leader))
  }
  stops.addEventListener('change', showPicked)
  /** מוסיף את התחנה שבשדות, או מעדכן את זו שבאותו מקום. false – הערך שבשדה לא תקין */
  function define() {
    if (position.value === '' || !position.reportValidity()) return false
    const pos = Math.round(position.valueAsNumber * 100) / 10
    list = [...list.filter(t => t.pos !== pos), { pos, align, leader, fixed: true }].sort((a, b) => a.pos - b.pos)
    draw(pos)
    position.focus()
    position.select()
    return true
  }
  const remove = () => {
    const t = picked() || list.find(x => round(x.pos / 10) === position.valueAsNumber)
    if (!t) return
    list = list.filter(x => x !== t)
    position.value = ''
    draw()
  }
  position.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    define()
  })
  const button = (label, click, title) => el('button', { type: 'button', class: 'btn', onclick: click, title }, label)
  const toLineEnd = () => {
    const dom = view.nodeDOM(at)
    if (!(dom instanceof HTMLElement)) return
    position.value = String(round(lineEndOf(dom) / 10))
    aligns.set((align = 'end'))
  }
  draw(select)
  showPicked()

  dialog({
    title: 'טאבים',
    size: 'para-tabs',
    focus: position,
    body: el(
      'div',
      { class: 'ts-body' },
      el(
        'div',
        { class: 'ts-stops' },
        el('label', {}, 'מיקום התחנה (ס״מ)', position),
        button('בסוף השורה', toLineEnd, 'המקום של סוף השורה, למשל לשם ומספר עמוד'),
        stops
      ),
      el(
        'div',
        { class: 'ts-look' },
        aligns.box,
        leaders.box,
        el('label', { class: 'ts-gap' }, 'מרחק ברירת המחדל (ס״מ)', gap)
      ),
      el(
        'div',
        { class: 'ts-actions' },
        button('הגדרה', define),
        button('ניקוי', remove),
        button('ניקוי הכול', () => {
          list = []
          position.value = ''
          draw()
        })
      )
    ),
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: () => {
          if (!gap.reportValidity() || !stillSelected(view, state)) return false
          // מיקום שהוקלד ועוד לא נקבע נכנס גם הוא, כמו ב־Word
          const typed = position.value !== '' && !list.some(t => round(t.pos / 10) === position.valueAsNumber)
          if (typed && !define()) return false
          const tabs = formatTabs(list)
          if (tabs !== before) {
            const tr = state.tr
            eachTextblock(state, (n, pos) => tr.setNodeMarkup(pos, null, { ...n.attrs, tabs: tabsAttr(list, n, meta) }))
            view.dispatch(tr)
          }
          const mm = Math.round(gap.valueAsNumber * 100) / 10
          if (!gap.disabled && mm !== (tabGap(meta) || TAB_GAP)) {
            meta.settings.tabStop = mm
            editorHooks.metaChanged()
          }
          view.focus()
        }
      },
      { label: 'ביטול' }
    ]
  })
}
