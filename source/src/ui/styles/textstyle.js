// סגנון טקסט בשם חופשי: חלון יצירה מהטקסט המסומן, עריכה ומחיקה. ההגדרות – doc/textstyles.js
import { el } from '../../util.js'
import { cssFont, schema } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { V } from '../../commands/registry.js'
import { applyTextStyle, spansOf } from '../../commands/format.js'
import { addTextStyle, freeName, lookOf, removeTextStyle, textStyleOf } from '../../doc/textstyles.js'
import { confirmDlg, dialog } from '../dom.js'
import { chk, fontOpts, num, row, sel, txt } from '../dialogs/controls.js'
import { validateStyleFields } from './stylecard.js'

const DIRECT = ['bold', 'italic', 'underline', 'color', 'font', 'size']

/** העיצוב שמשותף לכל הטקסט המסומן – ממנו נבנה הסגנון החדש */
function selectedLook(state) {
  let look = null
  const add = node => {
    const own = docState.meta.styles.wchars?.[textStyleOf(node.marks)],
      by = Object.fromEntries(node.marks.map(m => [m.type.name, m.attrs]))
    const one = {
      ...lookOf(own),
      ...lookOf({
        bold: by.bold ? true : null,
        italic: by.italic ? true : null,
        underline: by.underline ? true : null,
        color: by.color?.color,
        font: by.font?.family,
        size: by.size?.pt
      })
    }
    look = look ? Object.fromEntries(Object.entries(look).filter(([k, v]) => one[k] === v)) : one
  }
  if (state.selection.empty) return {}
  for (const [from, to] of spansOf(state.selection))
    state.doc.nodesBetween(from, to, node => {
      if (node.isText) add(node)
    })
  return look || {}
}

/** השדות של סגנון טקסט, בלי לשנות אותו עד apply. id ריק – סגנון חדש
 * @param {any} st @param {string} [id] */
export function createTextStyleEditor(st, id = '') {
  const draft = { name: st.name || '', ...lookOf(st) }
  const word = el('span', { class: 'style-preview-lead' }, 'הדברים שנתבארו')
  const paint = () =>
    Object.assign(word.style, {
      fontFamily: draft.font ? cssFont(draft.font) : '',
      fontSize: draft.size ? draft.size + 'pt' : '',
      fontWeight: draft.bold ? '700' : '400',
      fontStyle: draft.italic ? 'italic' : 'normal',
      textDecoration: draft.underline ? 'underline' : 'none',
      color: draft.color || ''
    })
  const set = (k, v) => {
    draft[k] = v
    paint()
  }
  // הסרת הסימון: "לא מודגש" נשאר רק אם כך הוגדר הסגנון; אחרת – כמו בפסקה
  const flag = k => chk(draft[k], v => set(k, v || (st[k] === false ? false : null)))
  const name = txt(draft.name, v => set('name', v), { maxlength: 80, 'aria-label': 'שם הסגנון' })
  name.addEventListener('input', () => name.setCustomValidity(''))
  const color = el('input', { type: 'color', value: draft.color || '#000000', 'aria-label': 'צבע הטקסט' })
  color.disabled = !draft.color
  color.addEventListener('input', () => set('color', color.value))
  const body = el(
    'div',
    { class: 'style-ed' },
    el(
      'div',
      { class: 'style-ed-main' },
      el(
        'div',
        { class: 'frm' },
        ...row('שם הסגנון', name),
        ...row(
          'גופן',
          sel(fontOpts, draft.font, v => set('font', v))
        ),
        ...row(
          'גודל (ריק – כמו בפסקה)',
          num(draft.size, v => set('size', v), 0.5, 4, 200)
        ),
        ...row('מודגש', flag('bold')),
        ...row('נטוי', flag('italic')),
        ...row('קו תחתון', flag('underline')),
        ...row(
          'צבע משלו',
          chk(draft.color, v => {
            color.disabled = !v
            set('color', v ? color.value : null)
          })
        ),
        ...row('הצבע', color)
      )
    ),
    el(
      'div',
      { class: 'style-preview-box' },
      el('p', { class: 'style-specimen' }, 'לפי ', word, ' לעיל, אפשר להמשיך ולעיין.')
    )
  )
  paint()
  return {
    body,
    name,
    /** @returns {string | false} מזהה הסגנון */
    apply: () => {
      draft.name = name.value.trim()
      name.setCustomValidity(freeName(docState.meta, draft.name, id) ? '' : 'יש לבחור שם שאינו ריק ושאין כבר')
      if (!validateStyleFields(body)) return false
      if (!id) return addTextStyle(docState.meta, draft)
      const now = docState.meta.styles.wchars[id]
      for (const k of DIRECT) delete now[k]
      Object.assign(now, { name: draft.name }, lookOf(draft))
      editorHooks.metaChanged()
      return id
    }
  }
}

/** סגנון חדש: העיצוב נלקח מהטקסט המסומן, והסגנון מוחל עליו במקום העיצוב הישיר */
export function newTextStyle() {
  if (docState.meta.word) {
    services.toast('במסמך Word אפשר להשתמש בסגנונות שכבר בו. ליצירת סגנון – המרה לעותק רושם')
    return
  }
  const view = V()
  const { doc, selection } = view.state
  const ed = createTextStyleEditor(selectedLook(view.state))
  dialog({
    title: 'סגנון טקסט חדש',
    size: 'small',
    focus: ed.name,
    body: ed.body,
    buttons: [
      {
        label: selection.empty ? 'יצירה' : 'יצירה והחלה על המסומן',
        cls: 'pri',
        click: () => {
          const id = ed.apply()
          if (!id) return false
          if (!selection.empty && view.state.doc.eq(doc)) {
            const tr = view.state.tr
            for (const [from, to] of spansOf(selection)) {
              for (const k of DIRECT) tr.removeMark(from, to, schema.marks[k])
              applyTextStyle(tr, from, to, id)
            }
            view.dispatch(tr)
          }
          editorHooks.metaChanged()
          return true
        }
      },
      { label: 'ביטול' }
    ]
  })
}

export function editTextStyle(id) {
  const st = docState.meta.styles.wchars[id]
  const ed = createTextStyleEditor(st, id)
  dialog({
    title: 'סגנון טקסט: ' + st.name,
    size: 'small',
    focus: ed.name,
    body: ed.body,
    buttons: [
      { label: 'שמירה', cls: 'pri', click: () => !!ed.apply() },
      {
        label: 'מחיקת הסגנון',
        click: async () => {
          if (!(await confirmDlg('מחיקת סגנון', `הטקסט בסגנון "${st.name}" יישאר, ויחזור למראה של הפסקה.`, 'מחיקה')))
            return
          const { view, meta } = docState
          view.dispatch(removeTextStyle(meta, id, view.state.tr))
          editorHooks.metaChanged()
        }
      },
      { label: 'ביטול' }
    ]
  })
}
