// "כותרת עליונה" ו"כותרת תחתונה" ברצועה: כותרות מוכנות לבחירה בלחיצה, כמו הגלריה של Word, ומתחתיהן עריכה והסרה.
// "גודל": גדלי הנייר עם המידות שלהם
import { runCommand } from '../../../commands.js'
import { wordCommandLimit } from '../../../commands/availability.js'
import { useLook } from '../../../commands/headers.js'
import { paperNow, setPaper } from '../../../commands/pageSize.js'
import { docState } from '../../../ctx/doc.js'
import { looksOf } from '../../../doc/headerlooks.js'
import { documentFields } from '../../../doc/headerfields.js'
import { fillZone, zoneKey } from '../../../doc/headers.js'
import { PAPER_GROUPS, paperName, sizeText } from '../../../doc/papersizes.js'
import { zoneSpans } from '../../../layout/hfzones.js'
import { el } from '../../../util.js'
import { menu } from '../../dom.js'
import { PAGE_ICONS } from '../../pageicons.js'
import { closePanel, openPanel } from './panel.js'

const opener = (name, icon, tool, open) => {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'rb big has-menu',
      title: name,
      'aria-haspopup': tool === 'papersize' ? 'menu' : 'true',
      'data-tool': tool,
      onmousedown: e => e.preventDefault()
    },
    el('span', { class: 'ic', html: icon }),
    el('span', { class: 'lbl' }, name + ' ▾')
  )
  button.onclick = () => open(button)
  return button
}

/** כרטיס של כותרת מוכנה: ראש או תחתית של עמוד, כמו שתיראה בחיבור הזה */
function lookCard(part, look) {
  const meta = docState.meta,
    /** @type {any} בחיבור חדש אין עוד פרק או מחבר, ולכן מוצגת דוגמה */
    sample = { ...documentFields(meta), page: '7', pages: '20', chapter: 'פרק א', h1: 'פרק א', h2: 'סימן א' }
  sample.author ||= 'שם המחבר'
  const line = (zones, kind) => {
    const looks = Object.fromEntries(Object.entries(look.looks || {}).map(([i, v]) => [zoneKey(part, kind, +i), v])),
      row = el('span', { class: 'hl-line' + (look.rule ? ' rule' : '') })
    row.append(
      ...zoneSpans(
        zones.map(t => fillZone(t, sample)),
        { hfZones: { looks } },
        part,
        kind
      )
    )
    return row
  }
  const pages = [line(look.odd, 'odd'), ...(look.even ? [line(look.even, 'even')] : [])]
  return el(
    'button',
    {
      type: 'button',
      class: 'hl-card ' + part,
      title: look.name,
      'data-look': part + '.' + look.id,
      onmousedown: e => e.preventDefault(),
      onclick: () => {
        closePanel()
        useLook(part, look.id)
      }
    },
    el('span', { class: 'hl-page' }, ...pages),
    el('span', { class: 'hl-name' }, look.name)
  )
}

const gallery = part => button => {
  const act = (id, label) =>
    el(
      'button',
      {
        type: 'button',
        class: 'btn sm',
        onmousedown: e => e.preventDefault(),
        onclick: () => {
          closePanel()
          runCommand(id)
        }
      },
      label
    )
  const limit = wordCommandLimit('header_footer', docState),
    names = part === 'top' ? ['header', 'כותרת עליונה'] : ['footer', 'כותרת תחתונה']
  if (limit) return void runCommand('header_footer')
  if (docState.meta?.word) return void runCommand(names[0] + '_edit')
  openPanel(
    button,
    el(
      'div',
      { class: 'hl-panel' },
      el('div', { class: 'hl-cards' }, ...looksOf(part).map(look => lookCard(part, look))),
      el('div', { class: 'hl-acts' }, act(names[0] + '_edit', 'עריכה…'), act(names[0] + '_remove', 'הסרה'))
    ),
    names[1]
  )
}

function paperMenu(button) {
  const { w, h } = paperNow(),
    now = paperName(w, h),
    limit = wordCommandLimit('page_setup', docState),
    wide = w > h
  menu(button, [
    ...PAPER_GROUPS.flatMap(([group, sizes]) => [
      { label: group, cls: 'mhead' },
      ...sizes.map(([name, [a, b]]) => ({
        label: name,
        key: sizeText(a, b),
        checked: now === name,
        disabled: !!limit,
        title: limit,
        // הכיוון נשאר; מעטפה רחבה מטבעה
        run: () => (wide && a < b ? setPaper(b, a) : setPaper(a, b))
      }))
    ]),
    '-',
    {
      label: 'גדלים נוספים…',
      commandId: 'page_setup',
      disabled: !!limit,
      title: limit,
      run: () => runCommand('page_setup')
    }
  ])
}

/** @type {Record<string, () => HTMLElement>} */
export const HEADER_TOOLS = {
  headerlooks: () => opener('כותרת עליונה', PAGE_ICONS.header, 'headerlooks', gallery('top')),
  footerlooks: () => opener('כותרת תחתונה', PAGE_ICONS.footer, 'footerlooks', gallery('bottom')),
  papersize: () => opener('גודל', PAGE_ICONS.size, 'papersize', paperMenu)
}
