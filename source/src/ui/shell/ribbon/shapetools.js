// צורת הדף ברצועה: הכפתור שב"בית" והגלריה שב"עימוד הספר". שניהם פותחים אותה חלונית.
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { runCommand } from '../../../commands.js'
import { currentTemplateKey } from '../../dialogs/mylayouts.js'
import { plBasic, plPrintPages } from '../../pages/printlayout.js'
import { PAGE_SHAPES, pageFigure, shapeCards, unnamed } from '../pageshapes.js'
import { closePanel, openPanel } from './panel.js'
import { TORANI_ICONS } from './toraniicons.js'

// צורות שמחליפות את תבנית העימוד בלבד. גודל הדף והטורים נקבעים ב"פריסה"
export const TEMPLATE_SHAPES = PAGE_SHAPES.filter(s => !['booklet', 'columns'].includes(s.id))
const HINT = 'איך ייראה הדף: רגיל, משנה ברורה, דף גמרא או שולחן ערוך. הטקסט וההערות לא משתנים'
const SHORT = { plain: 'רגיל', gemara: 'גמרא', sa: 'שו״ע' }

/** הצורה של החיבור: מזהה מ־PAGE_SHAPES, או מפתח התבנית כשאין לה ציור */
export function currentShape(meta = docState.meta) {
  if (!meta || plPrintPages(meta) || plBasic(meta)) return 'plain'
  const key = currentTemplateKey(meta)
  return { regular: 'plain', nehardea: 'gemara', friedman: 'sa' }[key] || key
}

const pick = id => {
  closePanel()
  services.ui.setPageShape(id)
}
const mark = (node, on) => {
  node.classList.toggle('on', on)
  node.setAttribute('aria-pressed', String(on))
}

/** @param {HTMLElement} button @param {() => HTMLElement} [allTemplates] */
function toggleShapes(button, allTemplates) {
  if (button.getAttribute('aria-expanded') === 'true') return closePanel()
  const link = (label, id) =>
    el('button', { type: 'button', class: 'rb lblb', onclick: () => (closePanel(), runCommand(id)) }, label)
  const cards = shapeCards(pick, TEMPLATE_SHAPES)
  for (const card of cards) mark(card, card.dataset.shape === currentShape())
  openPanel(
    button,
    [
      el('div', { class: 'ss-shapes' }, ...cards),
      el(
        'div',
        { class: 'shape-links' },
        allTemplates?.() || null,
        link('תבנית למסמך הנוכחי…', 'layout_doc_template'),
        link('יצירת תבנית משלי…', 'layout_wizard'),
        link('גודל הדף והשוליים…', 'page_setup'),
        link('טורים…', 'columns_document'),
        link('הגדרות עימוד…', 'layout_settings')
      )
    ],
    'צורת הדף'
  )
  document.querySelector('.ribbon-panel')?.classList.add('shape-panel')
}

const keep = e => e.preventDefault()

/** @param {(attrs: object, html: string, label: string) => HTMLElement} make כפתור גדול או קטן (toranitools.js) */
export function pageShape(make) {
  const button = make(
    { 'data-tool': 'pageshape', title: HINT, 'aria-expanded': 'false' },
    TORANI_ICONS.shape,
    'צורת הדף ▾'
  )
  button.onclick = () => toggleShapes(button)
  return button
}

/** @param {() => HTMLElement} allTemplates בורר התבניות המלא, עם התבניות האישיות */
export function shapeGallery(allTemplates) {
  const more = el(
    'button',
    {
      type: 'button',
      class: 'rb shape-more',
      title: 'כל צורות הדף',
      'aria-label': 'כל צורות הדף',
      'aria-expanded': 'false',
      onmousedown: keep
    },
    '▾'
  )
  more.onclick = () => toggleShapes(more, allTemplates)
  const box = el(
    'div',
    { class: 'shape-gal', 'data-tool': 'shapegallery', role: 'group', 'aria-label': 'צורת הדף' },
    ...TEMPLATE_SHAPES.map(s =>
      el(
        'button',
        {
          type: 'button',
          class: 'rb shape-cell',
          'data-shape': s.id,
          title: s.name + ': ' + s.desc,
          onmousedown: keep,
          onclick: () => pick(s.id)
        },
        pageFigure(s, unnamed),
        el('span', { class: 'shape-name' }, SHORT[s.id] || s.name)
      )
    ),
    more
  )
  markShapes(box)
  return box
}

/** הסימון של הצורה הנוכחית, גם אחרי ביטול או בחירה במקום אחר */
export function markShapes(root = document) {
  const cells = root.querySelectorAll('.shape-cell')
  if (!cells.length) return
  const current = currentShape()
  for (const cell of cells) mark(cell, cell.dataset.shape === current)
}
