// חלון "גבולות והצללה" לפסקה, כמו ב־Word: בוחרים קו, ולוחצים על הצדדים בתצוגה המקדימה. המרחק מהטקסט נקבע לכל צד,
// ובלשונית שנייה צבע הרקע. ההחלה על כל הפסקאות שבבחירה (doc/paraborders.js)
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { eachTextblock } from '../../commands/format.js'
import { currentLine, edgesAt, rememberLine, withEdges } from '../../commands/paraborders.js'
import {
  AUTO,
  BOX,
  LINE_STYLES,
  LINE_WIDTHS,
  SIDES,
  betweenCss,
  cleanEdge,
  edgesCss,
  formatEdges,
  newEdge
} from '../../doc/paraborders.js'
import { stillSelected } from '../../commands/transaction.js'
import { dialog } from '../dom.js'
import { num, row, sel } from './controls.js'
import { innerTabs } from './innertabs.js'
import { colorField } from './paraframe.js'

const NAMES = { top: 'למעלה', bottom: 'למטה', right: 'מימין', left: 'משמאל', between: 'בין הפסקאות' }
const widthName = w => ({ 0.25: '¼', 0.5: '½', 0.75: '¾', 1.5: '1½', 2.25: '2¼', 4.5: '4½' })[w] || String(w)

/** @param {'borders' | 'shade'} [page] */
export function bordersDialog(page = 'borders') {
  const view = docState.view,
    state = view.state
  /** @type {any} */
  let first = null
  eachTextblock(state, n => (first ||= n))
  if (!first) {
    services.toast('יש להציב את הסמן בפסקה.')
    return
  }
  let edges = edgesAt(first),
    shade = first.attrs.shade
  const before = formatEdges(edges),
    shadeBefore = shade,
    known = edges[BOX.find(s => edges[s]) || 'between'] || currentLine(),
    line = cleanEdge({ width: 0.5, ...known })

  // ---- התצוגה המקדימה: דף קטן עם שתי פסקאות, ולחצן על כל צד ----
  const upper = el('p', {}, 'פסקה ראשונה: כך ייראו הקווים והרקע סביב הטקסט.'),
    lower = el('p', {}, 'פסקה שנייה עם אותם גבולות. שתיהן במסגרת אחת.'),
    sample = el('div', { class: 'pb-sample', dir: 'rtl' }, upper, lower)
  const sideButton = side =>
    el('button', {
      type: 'button',
      class: 'pb-side pb-' + side,
      'data-side': side,
      title: 'קו ' + NAMES[side],
      'aria-label': 'קו ' + NAMES[side],
      onclick: () => toggle(side)
    })
  const sides = SIDES.map(sideButton),
    sheet = el('div', { class: 'pb-sheet', role: 'group', 'aria-label': 'תצוגה מקדימה' }, sample, ...sides)

  const same = (a, b) => ['style', 'width', 'color'].every(k => a[k] === b[k])
  function toggle(side) {
    const now = edges[side]
    if (now && same(now, line)) delete edges[side]
    else edges[side] = { ...newEdge(side, line), ...(now ? { space: now.space } : {}) }
    draw()
  }
  const presets = /** @type {Array<[string, string, () => any]>} */ ([
    ['none', 'בלי', () => ({})],
    ['box', 'מסגרת', () => Object.fromEntries(BOX.map(s => [s, newEdge(s, line)]))]
  ]).map(([key, name, make]) =>
    el(
      'button',
      {
        type: 'button',
        class: 'btn pb-preset',
        'data-preset': key,
        onclick: () => {
          edges = make()
          draw()
        }
      },
      name
    )
  )
  const spaces = Object.fromEntries(
    BOX.map(side => [
      side,
      num(
        null,
        v => {
          if (edges[side]) edges[side] = cleanEdge({ ...edges[side], space: v || 0 })
          draw()
        },
        1,
        0,
        31
      )
    ])
  )
  function draw() {
    const css = edgesCss(formatEdges(edges) || 'none'),
      fill = shade ? ['background:' + shade] : []
    upper.style.cssText = [...css, ...fill, 'border-bottom:none'].join(';')
    lower.style.cssText = [...css, ...fill, ...betweenCss(edges)].join(';')
    for (const b of sides) b.setAttribute('aria-pressed', String(!!edges[b.dataset.side]))
    const text = formatEdges(edges)
    presets[0].setAttribute('aria-pressed', String(!text))
    presets[1].setAttribute('aria-pressed', String(text === formatEdges(boxOf())))
    for (const [side, field] of Object.entries(spaces)) {
      field.disabled = !edges[side]
      if (document.activeElement !== field) field.value = edges[side] ? String(edges[side].space) : ''
    }
  }
  const boxOf = () => Object.fromEntries(BOX.map(s => [s, { ...newEdge(s, line), space: edges[s]?.space ?? 1 }]))

  const styles = LINE_STYLES.some(([k]) => k === line.style)
      ? LINE_STYLES
      : [...LINE_STYLES, [line.style, 'כמו בקובץ']],
    widths = LINE_WIDTHS.includes(line.width) ? LINE_WIDTHS : [...LINE_WIDTHS, line.width].sort((a, b) => a - b)
  const borderPage = [
    ...row('הגדרה', el('div', { class: 'pb-presets', role: 'group', 'aria-label': 'הגדרה' }, ...presets)),
    ...row(
      'סגנון הקו',
      sel(styles, line.style, v => (line.style = v))
    ),
    ...row(
      'עובי',
      sel(
        widths.map(w => [String(w), widthName(w) + ' נק׳']),
        line.width,
        v => (line.width = +v)
      )
    ),
    ...row(
      'צבע',
      colorField(line.color === AUTO ? null : line.color, v => (line.color = v || AUTO), 'אוטומטי')
    ),
    ...row(
      'מרחק מהטקסט (נק׳)',
      el('div', { class: 'pb-spaces' }, ...BOX.map(side => el('label', {}, NAMES[side], spaces[side])))
    ),
    el('p', { class: 'hint' }, 'בחרו סגנון, עובי וצבע, ואז לחצו בתצוגה המקדימה על הצדדים שיקבלו את הקו.')
  ]
  const shadePage = [
    ...row(
      'רקע',
      colorField(shade, v => {
        shade = v
        draw()
      })
    )
  ]
  const tabs = innerTabs([
    ['גבולות', borderPage],
    ['הצללה', shadePage]
  ])
  if (page === 'shade') tabs.querySelectorAll('[role=tabpanel]')[1].dispatchEvent(new Event('show-panel'))
  draw()

  dialog({
    title: 'גבולות והצללה',
    size: 'mid para-borders',
    body: el('div', { class: 'pb-body' }, tabs, sheet),
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: () => {
          if (!stillSelected(view, state)) return false
          rememberLine(line)
          const tr = state.tr,
            framed = formatEdges(edges) !== before
          eachTextblock(state, (n, pos) => {
            const attrs = framed ? withEdges(n, edges) : { ...n.attrs }
            if (shade !== shadeBefore) attrs.shade = shade
            tr.setNodeMarkup(pos, null, attrs)
          })
          if (framed || shade !== shadeBefore) view.dispatch(tr)
          view.focus()
        }
      },
      { label: 'ביטול' }
    ]
  })
}
