// @ts-check
// הוספה ועריכה של ציור (צורה, תיבת טקסט, כתב מעוצב, תרשים): חלון עם תצוגה מקדימה, משותף לכל הסוגים.
// השדות של כל סוג – shapefields.js, artfields.js, chartfields.js.
import { el, debounce } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { canWrite } from '../../commands/transaction.js'
import { dialog, toast } from '../dom.js'
import { ImageView } from '../../editor/imageview.js'
import { pictureAttrs } from '../../editor/pictureplace.js'
import { KIND_NAMES, newObject } from '../../objects/model.js'
import { insertObject, objectAttrs, objectOf } from '../../objects/node.js'
import { renderObject } from '../../objects/render.js'
import { shapeFields } from './shapefields.js'
import { artFields } from './artfields.js'
import { chartFields } from './chartfields.js'

const FIELDS = { shape: shapeFields, text: shapeFields, art: artFields, chart: chartFields }

/** @param {any} s האובייקט שבעריכה @param {string} action @param {(attrs: any) => boolean | void} commit */
function objectDialog(s, action, commit) {
  const stage = el('div', { class: 'obj-stage' }),
    note = el('div', { class: 'hint obj-note', role: 'status' })
  let turn = 0
  const draw = async () => {
    const mine = ++turn
    try {
      const made = await renderObject(s)
      if (mine !== turn) return
      stage.replaceChildren(el('img', { src: made.src, alt: '', width: made.natW }))
      note.textContent = fields.note?.(made.shape) || ''
    } catch (error) {
      console.error(error)
      note.textContent = 'לא ניתן לצייר את הנתונים האלה.'
    }
  }
  const later = debounce(draw, 120)
  const fields = FIELDS[s.kind](s, later)
  const d = dialog({
    title: KIND_NAMES[s.kind],
    size: 'wide obj-dlg',
    body: el(
      'div',
      { class: 'obj' },
      el('div', { class: 'obj-side' }, fields.body),
      el('div', { class: 'obj-main' }, stage, note)
    ),
    focus: fields.focus,
    buttons: [
      {
        label: action,
        cls: 'pri',
        click: async () => commit(await objectAttrs(s, docState.meta))
      },
      { label: 'ביטול' }
    ]
  })
  draw()
  return d
}

// המקום שבו עמד הסמן כשהתחילה ההוספה, גם אם המיקוד עבר בינתיים. חיבור שהשתנה – לא מוסיפים במקום לא נכון
function insertAt(view, state) {
  return attrs => {
    if (docState.view !== view || !canWrite(view) || view.state.doc !== state.doc)
      return void toast('החיבור השתנה. הציבו שוב את הסמן במקום הרצוי.')
    insertObject(view, attrs, state.selection.to)
  }
}

function writable(view) {
  if (docState.meta?.leaflet) toast('בעלון מוסיפים צורות וטקסט מהלשונית "עלון".')
  return canWrite(view)
}

/** @param {string} kind */
export function createObject(kind) {
  const view = docState.view
  if (!writable(view)) return false
  objectDialog(newObject(kind), 'הוספה', insertAt(view, view.state))
  return true
}

/** הוספה מיידית מהגלריה, בלי חלון; לחיצה כפולה על הצורה פותחת אותה לעריכה @param {string} type */
export async function quickShape(type) {
  const view = docState.view
  if (!writable(view)) return
  const insert = insertAt(view, view.state)
  insert(await objectAttrs(newObject('shape', { type }), docState.meta))
}

/** @param {any} view @param {number} pos */
export function editObject(view, pos) {
  const node = view.state.doc.nodeAt(pos),
    tab = docState.tab
  if (!node?.attrs.shape || !canWrite(view)) return false
  objectDialog(objectOf(pictureAttrs(view.state.doc, pos, docState.meta), docState.meta), 'אישור', attrs => {
    if (docState.tab !== tab || view.isDestroyed || view.state.doc.nodeAt(pos) !== node)
      return void toast('הצורה או החיבור השתנו. פתחו אותה שוב לעריכה.')
    ImageView.setAttrs(view, pos, attrs)
  })
  return true
}
