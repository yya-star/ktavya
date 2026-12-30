// @ts-check
// חלון ספירת מילים כמו ב־Word: עמודים, מילים, תווים, פסקאות ושורות – בקטע המסומן ובכל החיבור, ופירוט לפי סוג ביאור
import { docState } from '../../ctx/doc.js'
import { countDoc, countSelection, total } from '../../doc/textcount.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { chk } from './controls.js'
import { countLines, linesKnown } from '../view/lines.js'
import { pageOfPos, pagesNow, writingBreaks } from '../view/pagenow.js'

let withNotes = true

function selectedPages({ from, to }) {
  const breaks = writingBreaks()
  return pageOfPos(breaks, to) - pageOfPos(breaks, from) + 1
}

const show = n => (n == null ? '—' : n.toLocaleString('he-IL'))

export function wordCount() {
  const view = docState.view,
    active = docState.activeView() || view,
    { doc, selection } = view.state,
    all = countDoc(doc),
    picked = countSelection(active.state),
    inBody = picked && active === view,
    now = pagesNow(),
    pages = [inBody && now?.source === 'writing' ? selectedPages(selection) : null, now?.count ?? null],
    known = linesKnown(),
    lines = [
      inBody && known ? countLines(selection.from, selection.to) : null,
      known ? countLines(0, doc.content.size) : null
    ]
  const table = el('table', { class: 'tbl wc-tbl' })
  const head = el('tr', {}, el('th', {}, ''), picked ? el('th', {}, 'במסומן') : null, el('th', {}, 'בכל החיבור'))
  function draw() {
    const sums = [picked && total(picked, withNotes), total(all, withNotes)]
    /** @type {Array<[string, Array<number | null>]>} */
    const rows = [
      ['עמודים', pages],
      ['מילים', sums.map(s => s && s.words)],
      ['תווים (בלי רווחים)', sums.map(s => s && s.bare)],
      ['תווים (עם רווחים)', sums.map(s => s && s.chars)],
      ['פסקאות', sums.map(s => s && s.paras)],
      ['שורות בגוף', lines]
    ]
    table.replaceChildren(
      head,
      ...rows.map(([name, [mine, whole]]) =>
        el('tr', {}, el('td', {}, name), picked ? el('td', {}, show(mine)) : null, el('td', {}, show(whole)))
      )
    )
  }
  draw()
  const systems = docState.meta.systems.filter(s => all.systems.has(s.id))
  const include = chk(
    withNotes,
    on => {
      withNotes = on
      draw()
    },
    'לספור גם את הביאורים'
  )
  dialog({
    title: 'ספירת מילים',
    size: 'small wc-dlg',
    body: el(
      'div',
      {},
      table,
      systems.length ? el('div', { class: 'wc-notes' }, include, perSystem(systems, all)) : null
    ),
    buttons: [{ label: 'סגירה', cls: 'pri' }]
  })
}

/** @param {any[]} systems @param {import('../../doc/textcount.js').Count} all */
function perSystem(systems, all) {
  const row = (name, sum, notes) =>
    el(
      'tr',
      {},
      el('td', {}, name),
      el('td', {}, show(sum.words)),
      el('td', {}, show(sum.bare)),
      el('td', {}, notes ? show(sum.notes) : '')
    )
  return el(
    'details',
    {},
    el('summary', {}, 'פירוט לפי סוג'),
    el(
      'table',
      { class: 'tbl' },
      el('tr', {}, ...['', 'מילים', 'תווים (בלי רווחים)', 'ביאורים'].map(t => el('th', {}, t))),
      row('גוף החיבור', all.body, false),
      ...systems.map(s => row(s.name, all.systems.get(s.id), true))
    )
  )
}
