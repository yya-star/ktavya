// @ts-check
// "סגנון חדש מהפסקה", כמו "צור סגנון" ב־Word: שם ותצוגה מקדימה של כל העיצוב שנלקח מהבחירה, והפסקאות המסומנות עוברות
// אליו. "עוד…" יוצר את הסגנון ופותח את העורך המלא שלו
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { addParaStyle } from '../../doc/stylebook.js'
import { editDocument } from '../../commands/metaedit.js'
import { effectiveLook, selectionLook, settleStyle } from '../../commands/stylelook.js'
import { dialog } from '../dom.js'
import { row, txt } from '../dialogs/controls.js'
import { describe, displayName, styleEntries } from './stylelist.js'
import { renderParagraphPreview } from './stylepreview.js'
import { editStyleCard } from './stylecard.js'

/** האם יש כבר סגנון שמוצג בשם הזה @param {string} name @param {string} [except] */
export const styleNameTaken = (name, except) =>
  Object.entries(docState.meta.styles.para).some(
    ([id, st]) =>
      id !== except && [st.name, displayName(st, id)].some(n => n?.trim().toLowerCase() === name.toLowerCase())
  )

/** @returns {Promise<boolean>} האם נוצר סגנון */
export async function newStyleFromPara() {
  const from = docState.view && !docState.activeInner ? selectionLook() : null
  if (!from) {
    services.toast(
      docState.activeInner ? 'סגנון חדש נוצר מפסקה בגוף החיבור. הציבו שם את הסמן.' : 'יש להציב את הסמן בפסקה'
    )
    return false
  }
  const { view } = docState,
    { doc } = view.state,
    st = effectiveLook(from, false)
  const sample = el('div', { class: 'style-specimen', dir: 'rtl' })
  renderParagraphPreview(
    sample,
    { ...st, lead: st.leadEnd ? 'until' : st.lead },
    { text: from.node.textContent.trim().slice(0, 120), leadBase: docState.meta.styles.chars?.lead }
  )
  const name = txt('', () => {}, { maxlength: 80, 'aria-label': 'שם הסגנון' }),
    problem = el('p', { class: 'hint sn-problem', role: 'alert' })
  return new Promise(resolve => {
    let made = ''
    const create = () => {
      const title = name.value.trim()
      problem.textContent = !title ? 'יש לכתוב שם לסגנון' : styleNameTaken(title) ? 'כבר יש סגנון בשם הזה' : ''
      if (problem.textContent) {
        name.focus()
        return false
      }
      if (view.isDestroyed || view.state.doc !== doc) {
        services.toast('הטקסט השתנה בינתיים, ולכן הסגנון לא נוצר')
        return true
      }
      editDocument((meta, tr) => {
        const base = docState.meta.styles.para[from.key || '']?.word
        made = addParaStyle(meta, { ...st, name: title, ...(base ? { basedOn: base } : {}) })
        settleStyle(tr, from, made)
      })
      services.toast(`נוצר הסגנון "${title}" והוחל על הפסקה` + (docState.meta.word ? ' (יישמר גם בקובץ ה־Word)' : ''))
      view.focus()
      return true
    }
    const more = () => {
      if (!create()) return false
      const entry = styleEntries().find(e => e.id === made)
      if (entry) queueMicrotask(() => editStyleCard(entry))
      return true
    }
    const dlg = dialog({
      title: 'סגנון חדש',
      size: 'small style-new',
      focus: name,
      body: el(
        'div',
        {},
        el('div', { class: 'frm' }, ...row('שם הסגנון', name)),
        problem,
        el('div', { class: 'style-preview-box' }, sample),
        el('p', { class: 'hint' }, describe(st)),
        el('p', { class: 'hint' }, 'העיצוב נלקח מהפסקה שבה הסמן, כולל עיצוב שחל על כל הטקסט המסומן.')
      ),
      buttons: [
        { label: 'יצירה', cls: 'pri', click: create },
        { label: 'עוד…', title: 'יצירת הסגנון ופתיחת כל ההגדרות שלו', click: more },
        { label: 'ביטול' }
      ],
      onClose: () => resolve(!!made)
    })
    name.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing) return
      e.preventDefault()
      if (create()) dlg.close(true)
    })
  })
}
