// הערות מגיה – הוספה, תשובה, "טופל", מחיקה ועדכון הרשימה. הרשימה עצמה – בחלונית הצד (ui/shell/commentspane.js),
// מעבר בין הערות – ui/shell/commentgo.js. doc/comments.js
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { el, newId } from '../../util.js'
import { schema } from '../../doc/schema.js'
import { commentById, commentsOf, commentRanges } from '../../doc/comments.js'
import { authorName, setAuthor } from '../../doc/author.js'
import { MetadataStep } from '../../editor/metastep.js'
import { wordAt } from '../../commands/textrange.js'
import { confirmDlg, dialog, toast } from '../dom.js'

export const setComments = list => {
  docState.meta.settings.comments = list
  editorHooks.metaChanged()
}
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

const canEdit = () => !!docState.view?.editable
function newEntry(text, author = authorName()) {
  const own = userPrefs.prefs.authorInitials
  return { id: newId('c'), author, ...(own ? { initials: own } : {}), date: new Date().toISOString(), text }
}

/** שם הכותב, בהערות ובמעקב אחר שינויים */
export function authorBox() {
  const name = el('input', {
    type: 'text',
    value: authorName(),
    placeholder: 'שם הכותב (נשמר בהעדפות)',
    'aria-label': 'שם הכותב',
    style: { width: '100%' },
    onchange: () => setAuthor(name.value)
  })
  return name
}

/** חלון קצר לכתיבת הערה או תשובה, עם שם הכותב @param {(text: string, author: string) => void} done */
function writeBox(title, quote, action, done) {
  const text = el('textarea', { rows: 4, 'aria-label': title, style: { width: '100%', boxSizing: 'border-box' } })
  const author = authorBox()
  dialog({
    title,
    size: 'small cmt-dialog',
    focus: text,
    body: el(
      'div',
      {},
      el('div', { class: 'hint', translate: 'no' }, '„' + quote.slice(0, 80) + '”'),
      text,
      el('div', { style: { marginTop: '6px' } }, author)
    ),
    buttons: [
      {
        label: action,
        cls: 'pri',
        click: () => (text.value.trim() ? done(text.value.trim(), author.value.trim()) : false)
      },
      { label: 'ביטול' }
    ]
  })
}

/** הטקסט שההערה תחול עליו: הבחירה, או המילה שבסמן */
function commentSpan(state) {
  const { from, to, empty } = state.selection
  if (empty) return wordAt(state, true)
  let hasText = false
  state.doc.nodesBetween(from, to, n => {
    hasText ||= n.isText
    return !hasText
  })
  return hasText ? [from, to] : null
}

export function addComment() {
  const view = docState.activeView?.() || docState.view // גם בתוך ביאור פתוח
  if (!canEdit()) return false
  if (docState.meta.word && view !== docState.view) {
    toast('במסמך Word אפשר להוסיף הערת מגיה על הטקסט עצמו, ולא בתוך הערת שוליים.')
    return false
  }
  const span = commentSpan(view.state)
  if (!span) {
    toast('סמנו את הטקסט שעליו ההערה, או עמדו עם הסמן בתוך מילה')
    return false
  }
  const [from, to] = span,
    before = view.state.doc
  writeBox('הערת מגיה', before.textBetween(from, to, ' '), 'הוספה', (text, author) => {
    if (view.isDestroyed || view.state.doc !== before) return toast('הטקסט השתנה. סמנו אותו שוב.')
    const comment = { ...newEntry(text, author), done: false }
    const mark = schema.marks.comment.create({ id: comment.id })
    const list = [...commentsOf(docState.meta), comment]
    if (view === docState.view) commit(list, tr => tr.addMark(from, to, mark))
    else {
      view.dispatch(view.state.tr.addMark(from, to, mark))
      setComments(list)
    } // בתוך ביאור: העורך הפנימי מעביר את השינוי לחיבור
    view.focus()
  })
  return true
}

/** מחיקת הערות: הסימון שלהן בטקסט והרשומה ברשימה, בפעולת ביטול אחת @param {(comment: any) => boolean} match */
export function removeComments(match) {
  const gone = new Set(
    commentsOf(docState.meta)
      .filter(match)
      .map(c => c.id)
  )
  if (!gone.size) return 0
  commit(
    commentsOf(docState.meta).filter(c => !gone.has(c.id)),
    tr => {
      tr.doc.descendants((n, pos) => {
        if (n.isText)
          for (const m of n.marks)
            if (m.type.name === 'comment' && gone.has(m.attrs.id)) tr.removeMark(pos, pos + n.nodeSize, m)
        return true
      })
    }
  )
  return gone.size
}
export const removeComment = id => removeComments(c => c.id === id)

/** מחיקת כל ההערות, או רק אלה שטופלו, אחרי אישור */
export async function deleteComments(onlyDone) {
  const match = c => !onlyDone || !!c.done
  const tab = docState.tab,
    count = commentsOf(tab.meta).filter(match).length
  if (!count) return toast(onlyDone ? 'אין הערות שסומנו כטופלו' : 'אין הערות מגיה בחיבור')
  const sure = await confirmDlg(
    'מחיקת הערות מגיה',
    (onlyDone ? 'הערות שטופלו: ' : 'הערות מגיה בחיבור: ') + count + '. למחוק את כולן? הטקסט עצמו לא משתנה.',
    'מחיקה',
    true
  )
  if (!sure || docState.tab !== tab) return
  removeComments(match)
  toast('הערות שנמחקו: ' + count + ' (Ctrl+Z מבטל)')
}

const change = (id, edit) => setComments(commentsOf(docState.meta).map(c => (c.id === id ? edit(c) : c)))
export const setDone = (id, done) => change(id, c => ({ ...c, done }))
export const setText = (id, text) => text.trim() && change(id, c => ({ ...c, text: text.trim() }))
export const addReply = (id, text, author) =>
  change(id, c => ({ ...c, replies: [...(c.replies || []), newEntry(text, author)] }))
export const removeReply = (id, reply) =>
  change(id, ({ replies = [], ...c }) => {
    const left = replies.filter(r => r.id !== reply)
    return left.length ? { ...c, replies: left } : c
  })

export function replyComment(comment = commentAt()) {
  if (!comment || !canEdit()) return noComment()
  writeBox('תשובה להערה', comment.text, 'תשובה', (text, author) => {
    if (commentById(docState.meta, comment.id)) addReply(comment.id, text, author)
  })
}
export function toggleDone(comment = commentAt()) {
  if (!comment) return noComment()
  setDone(comment.id, !comment.done)
}
export function deleteAtCaret() {
  const c = commentAt()
  if (!c) return noComment()
  removeComment(c.id)
}
function noComment() {
  toast('הסמן אינו על טקסט עם הערה')
}

export function commentsPanel() {
  services.ui.sidePane('comments')
}

/** ההערה שתחת הסמן, בגוף או בביאור פתוח; כשיש כמה – זו שעל הקטע הקצר ביותר */
export function commentAt(state = (docState.activeView?.() || docState.view).state) {
  const $p = state.selection.$from
  const ids = [...$p.marks(), ...($p.nodeAfter?.marks || [])]
    .filter(m => m.type.name === 'comment')
    .map(m => m.attrs.id)
  if (ids.length > 1) {
    const ranges = commentRanges(docState.view.state.doc)
    const size = id => (ranges.has(id) ? ranges.get(id).to - ranges.get(id).from : Infinity)
    ids.sort((a, b) => size(a) - size(b))
  }
  return ids.map(id => commentById(docState.meta, id)).find(Boolean) || null
}
