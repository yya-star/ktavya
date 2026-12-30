// @ts-check
// הכלים של לשונית "עיצוב": גלריית ערכות הסגנון, ותפריטי צבעי הערכה, גופני הערכה וריווח הפסקאות
import { commands, runCommand } from '../../../commands.js'
import { deleteSet, mySets, nowSet, useFonts, useSet } from '../../../commands/design.js'
import { wordCommandLimit } from '../../../commands/availability.js'
import { docState } from '../../../ctx/doc.js'
import { cssFont } from '../../../doc/schema.js'
import { STYLE_SETS, setFields } from '../../../doc/stylesets.js'
import { FONT_PAIRS, PALETTES, PARA_SPACINGS, themeFonts } from '../../../doc/theme.js'
import { el } from '../../../util.js'
import { commandMenuItem } from '../../commandmenu.js'
import { DESIGN_ICONS } from '../../designicons.js'
import { menu } from '../../dom.js'
import { printLayoutOn } from '../../pages/printlayout.js'
import { setThumb } from '../../styles/setthumb.js'
import { closePanel, openPanel } from './panel.js'

const keep = e => e.preventDefault()
const limitOf = () => wordCommandLimit('style_set_' + STYLE_SETS[0].id, docState)

/** @param {{ id: string, name: string, look: Record<string, any> }} set @param {() => void} pick */
function card(set, pick) {
  const limit = limitOf()
  return el(
    'button',
    {
      type: 'button',
      class: 'dset-card',
      'data-set': set.id,
      disabled: !!limit,
      title: limit || set.name,
      'aria-label': 'ערכת סגנון: ' + set.name,
      'aria-pressed': String(nowSet() === set.id),
      onmousedown: keep,
      onclick: pick
    },
    setThumb(set.look, !printLayoutOn())
  )
}
const ready = () =>
  STYLE_SETS.map(set => ({
    set: { id: set.id, name: set.name, look: setFields(set) },
    pick: () => runCommand('style_set_' + set.id)
  }))

/** כל הערכות, ובהן אלה ששמר המשתמש @param {HTMLElement} anchor */
function openSets(anchor) {
  const figure = ({ set, pick }, extra = null) =>
    el(
      'figure',
      {},
      card(set, () => {
        closePanel()
        pick()
      }),
      el('figcaption', {}, set.name, extra)
    )
  const mine = mySets().map(set =>
    figure(
      { set, pick: () => useSet(set) },
      el(
        'button',
        {
          type: 'button',
          class: 'dset-del',
          title: 'מחיקת הערכה ' + set.name,
          'aria-label': 'מחיקת הערכה ' + set.name,
          onmousedown: keep,
          onclick: () => {
            closePanel()
            deleteSet(set.id)
          }
        },
        '✕'
      )
    )
  )
  const action = id => {
    const { name } = commands.get(id),
      limit = wordCommandLimit(id, docState)
    return el(
      'button',
      {
        type: 'button',
        disabled: !!limit,
        title: limit || null,
        onmousedown: keep,
        onclick: () => {
          closePanel()
          runCommand(id)
        }
      },
      name
    )
  }
  openPanel(
    anchor,
    el(
      'div',
      { class: 'dset-panel' },
      ...(mine.length ? [el('h4', {}, 'הערכות שלי'), el('div', { class: 'dset-all' }, ...mine)] : []),
      el('h4', {}, 'ערכות מוכנות'),
      el('div', { class: 'dset-all' }, ...ready().map(entry => figure(entry))),
      el('div', { class: 'dset-foot' }, action('style_set_save'), action('style_set_reset'))
    ),
    'ערכות סגנון'
  )
}

function setGallery() {
  const more = el(
    'button',
    {
      type: 'button',
      class: 'rb dset-more',
      title: 'כל ערכות הסגנון',
      'aria-label': 'כל ערכות הסגנון',
      'aria-haspopup': 'dialog',
      onmousedown: keep,
      onclick: () => openSets(more)
    },
    '▾'
  )
  return el(
    'div',
    { class: 'dset-gallery', role: 'group', 'aria-label': 'ערכות סגנון' },
    el('div', { class: 'dset-strip' }, ...ready().map(({ set, pick }) => card(set, pick))),
    more
  )
}

/** @param {string} tool @param {string} label @param {string} icon @param {() => any[]} items */
function menuButton(tool, label, icon, items) {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'rb lblb ux-label has-menu',
      title: label,
      'aria-haspopup': 'menu',
      'data-tool': tool,
      onmousedown: keep,
      onclick: () => menu(button, items())
    },
    el('span', { class: 'ic-s', html: icon }),
    el('span', { class: 'lbl' }, label),
    el('span', { class: 'mchev' }, '▾')
  )
  return button
}

const swatch = p =>
  `<span class="tc-dots">${[...p.heads.slice(0, 2), p.tint].map(c => `<i style="background:${c || '#1a1a1a'}"></i>`).join('')}</span>`
const colorItems = () => PALETTES.map(p => commandMenuItem('theme_color_' + p.id, { label: p.name, icon: swatch(p) }))
const fontItems = () => {
  const now = themeFonts(docState.meta),
    limit = limitOf()
  return [
    ...FONT_PAIRS.map(([name, heading, body]) => ({
      label: name,
      icon: `<span style="font-family:${cssFont(heading).replace(/"/g, "'")};font-weight:700">א</span><span style="font-family:${cssFont(body).replace(/"/g, "'")}">ב</span>`,
      checked: now.heading === heading && now.body === body,
      disabled: !!limit,
      title: limit,
      run: () => useFonts(heading, body)
    })),
    '-',
    commandMenuItem('theme_fonts')
  ]
}
const spacingItems = () => [
  ...PARA_SPACINGS.map(([id, name]) => commandMenuItem('doc_spacing_' + id, { label: name })),
  '-',
  commandMenuItem('doc_spacing_reset')
]

/** @type {Record<string, () => HTMLElement>} */
export const DESIGN_TOOLS = {
  stylesets: setGallery,
  // שלושת התפריטים זה מתחת לזה, עם השמות שלהם
  designtheme: () =>
    el(
      'div',
      { class: 'dset-themes' },
      menuButton('themecolors', 'צבעים', DESIGN_ICONS.colors, colorItems),
      menuButton('themefonts', 'גופנים', DESIGN_ICONS.fonts, fontItems),
      menuButton('docspacing', 'ריווח פסקאות', DESIGN_ICONS.spacing, spacingItems)
    )
}
