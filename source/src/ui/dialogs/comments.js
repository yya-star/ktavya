// הערות מגיה – הוספה על טקסט מסומן, מחיקה, עדכון הרשימה. הרשימה עצמה – בחלונית הצד (ui/shell/commentspane.js). doc/comments.js
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { el, newId } from '../../util.js'
import { schema } from '../../doc/schema.js'
import { commentsOf } from '../../doc/comments.js'
import { MetadataStep } from '../../editor/metastep.js'
import { dialog, toast } from '../dom.js'

export const setComments = list => {
  docState.meta.settings.comments = list
  editorHooks.metaChanged()
}
const setList = setComments
// שינוי בטקסט (סימון ההערה) וברשימת ההערות בעסקה אחת – ביטול אחד מחזיר את שניהם
function commit(list, docChange) {
  const view = docState.view,
    tab = docState.tab
  const old = tab.metaSnapshot || JSON.stringify(tab.meta)
  docState.meta.settings.comments = list
  const tr = view.state.tr
  docChange(tr)
  const next = JSON.stringify(tab.meta)
  if (next !== old) tr.step(new MetadataStep(old, next))
  view.dispatch(tr)
}

function textBox(val) {
  return el('textarea', { rows: 4, style: { width: '100%', boxSizing: 'border-box' } }, val || '')
}
function authorBox() {
  const i = el('input', {
    type: 'text',
    value: userPrefs.prefs.authorName || '',
    placeholder: 'שם המגיה (נשמר בהעדפות)',
    style: { width: '100%' }
  })
  i.addEventListener('change', () => {
    userPrefs.prefs.authorName = i.value.trim().slice(0, 80)
    userPrefs.savePrefs()
  })
  return i
}

export function addComment() {
  const v = docState.activeView?.() || docState.view,
    { from, to, empty } = v.state.selection // גם בתוך ביאור פתוח
  if (empty) {
    toast('סמנו את הטקסט שעליו ההערה')
    return false
  }
  const t = textBox(''),
    a = authorBox()
  dialog({
    title: 'הערת מגיה',
    size: 'small cmt-dialog',
    focus: t,
    body: el(
      'div',
      {},
      el('div', { class: 'hint' }, '„' + v.state.doc.textBetween(from, to, ' ').slice(0, 80) + '”'),
      t,
      el('div', { style: { marginTop: '6px' } }, a)
    ),
    buttons: [
      {
        label: 'הוספה',
        cls: 'pri',
        click: () => {
          const text = t.value.trim()
          if (!text) return false
          const id = newId('c')
          const list = [
            ...commentsOf(docState.meta),
            {
              id,
              author: a.value.trim() || userPrefs.prefs.authorName || '',
              date: new Date().toISOString(),
              text,
              done: false
            }
          ]
          const mark = schema.marks.comment.create({ id })
          if (v === docState.view) commit(list, tr => tr.addMark(from, to, mark))
          else {
            v.dispatch(v.state.tr.addMark(from, to, mark))
            setList(list)
          } // בתוך ביאור: העורך הפנימי מעביר את השינוי לחיבור
          v.focus()
        }
      },
      { label: 'ביטול' }
    ]
  })
  return true
}

export function removeComment(id) {
  commit(
    commentsOf(docState.meta).filter(c => c.id !== id),
    tr => {
      tr.doc.descendants((n, pos) => {
        if (n.isText)
          for (const m of n.marks)
            if (m.type.name === 'comment' && m.attrs.id === id) tr.removeMark(pos, pos + n.nodeSize, m)
        return true
      })
    }
  )
}

// רשימת ההערות עברה לחלונית הצד (ui/shell/commentspane.js); הפקודה פותחת את הלשונית שם
export function commentsPanel() {
  services.ui.sidePane('comments')
}

// הערה שתחת הסמן (לחיצה כפולה / Ctrl+לחיצה)
export function commentAt(state) {
  const $p = state.selection.$from
  const m = [...$p.marks(), ...($p.nodeAfter?.marks || [])].find(x => x.type.name === 'comment')
  return m ? commentsOf(docState.meta).find(c => c.id === m.attrs.id) : null
}
