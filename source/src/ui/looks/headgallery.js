// @ts-check
// גלריית צורות הכותרת ברצועה: רצועה נגללת (headStrip), או חלונית עם כל הצורות והשמות שלהן (headPanel).
// לחיצה מחילה על הכותרות שנבחרו, ולחיצה ימנית קובעת צורה לכל הכותרות ברמה אחת
import { curBlock, effective, setHeadingDeco } from '../../commands/format.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { headInk } from '../../ornaments/looks.js'
import { el } from '../../util.js'
import { menu } from '../dom.js'
import { headLooks, lookGrid } from './lookgrid.js'
import { headThumb } from './thumbs.js'

/** הכותרת שהסמן בה: הצורה והצבע שלה */
function here() {
  const block = docState.view && curBlock(),
    own = block?.type.name === 'heading' ? block : null,
    st = docState.meta?.styles.heading[own?.attrs.level || 1]
  return { deco: own ? effective(own, 'deco') || 'plain' : '', color: headInk(st) }
}
/** @param {HTMLElement} node @param {string} deco */
function levelMenu(node, deco) {
  node.addEventListener('contextmenu', e => {
    e.preventDefault()
    menu(
      { x: e.clientX, y: e.clientY },
      [1, 2, 3, 4].map(l => ({
        label: 'ברירת מחדל לכותרות רמה ' + l,
        run: () => {
          docState.meta.styles.heading[l].deco = deco
          editorHooks.metaChanged()
        }
      }))
    )
  })
}

export function headStrip() {
  const { color } = here()
  return el(
    'div',
    { class: 'hgal' },
    ...headLooks().map(({ id, name }) => {
      const item = el(
        'div',
        {
          ...{ class: 'hgal-item ky-doc', 'data-look': id },
          title: 'עיצוב כותרת: ' + name + ' (לחיצה ימנית: קביעה כברירת מחדל לרמה)',
          onmousedown: e => e.preventDefault(),
          onclick: () => setHeadingDeco(id)
        },
        headThumb(id, 'סימן א', { size: 12.5, color })
      )
      levelMenu(item, id)
      return item
    })
  )
}

/** @param {() => void} close */
export function headPanel(close) {
  const { deco, color } = here(),
    grid = lookGrid(
      headLooks(color),
      deco,
      id => {
        close()
        setHeadingDeco(id)
      },
      'עיצוב הכותרת'
    )
  for (const cell of /** @type {NodeListOf<HTMLElement>} */ (grid.querySelectorAll('.look-cell'))) {
    // המיקוד נשאר בכותרת שבחיבור
    cell.addEventListener('mousedown', e => e.preventDefault())
    levelMenu(cell, cell.dataset.look || 'plain')
  }
  return grid
}
