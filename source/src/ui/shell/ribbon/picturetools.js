// @ts-check
// הגלריות של התמונות ברצועה: "צורות" בלשונית הוספה, ו"צבע" ו"סגנונות" כשתמונה מסומנת.
import { el } from '../../../util.js'
import { docState } from '../../../ctx/doc.js'
import { runCommand } from '../../../commands.js'
import { ImageView } from '../../../editor/imageview.js'
import { cleanPicture } from '../../../editor/picturefx.js'
import { styleOf } from '../../../editor/picturestyles.js'
import { pictureIcon } from '../../pictures/icons.js'
import { lookCards, markCard, styleChoices, toneChoices, toneOf } from '../../pictures/lookfields.js'
import { shapeGrid } from '../../objects/gallery.js'
import { closePanel, openPanel } from './panel.js'

const keep = e => e.preventDefault()

/** כפתור גדול שפותח חלונית @param {string} tool @param {string} html @param {string} label @param {string} title @param {() => Node[] | null} content */
function panelButton(tool, html, label, title, content) {
  const button = el(
    'button',
    { type: 'button', class: 'rb big', 'data-tool': tool, title, 'aria-expanded': 'false', onmousedown: keep },
    el('span', { class: 'ic', html }),
    el('span', { class: 'lbl' }, label + ' ▾')
  )
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-expanded') === 'true') return closePanel()
    const nodes = content()
    if (nodes) openPanel(button, nodes, label)
  })
  return button
}
const link = (label, id) =>
  el(
    'button',
    {
      type: 'button',
      class: 'rb lblb',
      'data-cmd': id,
      onmousedown: keep,
      onclick: () => (closePanel(), runCommand(id))
    },
    label
  )

const shapes = () =>
  panelButton(
    'objectshapes',
    pictureIcon('shapes'),
    'צורות',
    'קו, חץ, מלבן, כוכב ועוד. לחיצה כפולה על צורה בדף פותחת אותה לעריכה',
    () => [
      shapeGrid(id => {
        closePanel()
        import('../../objects/open.js').then(m => m.quickShape(id))
      }),
      link('צורה עם טקסט והגדרות…', 'shape_insert')
    ]
  )

// כרטיסים עם התמונה המסומנת עצמה; הבחירה היא פקודה רגילה, שאפשר גם למצוא בחיפוש
function cards(choices, prefix, current, more) {
  const node = docState.view && ImageView.selected(docState.view)?.node
  if (!node) return null
  if (node.attrs.shape) {
    runCommand('object_edit')
    return null
  }
  const box = lookCards(node.attrs, choices, (_, id) => {
    closePanel()
    runCommand(prefix + (id || 'none'))
  })
  markCard(box, current(cleanPicture(node.attrs)))
  return [box, link(...more)]
}

export const PICTURE_TOOLS = {
  objectshapes: shapes,
  piccolor: () =>
    panelButton('piccolor', pictureIcon('tone'), 'צבע', 'גווני אפור, שחור־לבן, ספיה, בהירות, ניגודיות ושקיפות', () =>
      cards(toneChoices, 'image_tone_', toneOf, ['בהירות, ניגודיות ושקיפות…', 'image_adjust'])
    ),
  picstyles: () =>
    panelButton('picstyles', pictureIcon('look'), 'סגנונות', 'מסגרת, פינות מעוגלות וצל לתמונה', () =>
      cards(styleChoices, 'image_look_', styleOf, ['מסגרת וצל…', 'image_frame'])
    )
}
