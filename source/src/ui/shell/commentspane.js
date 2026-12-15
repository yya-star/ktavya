// הערות מגיה בחלונית הצד (לשונית "הערות" ליד מבנה / ביאורים / סגנונות) – במקום חלון שחוסם את המסמך ונסגר בכל מעבר להערה.
// רשימה: מעבר לטקסט, עריכה, "טופל", מחיקה. הנתונים והפעולות – ui/dialogs/comments.js ו־doc/comments.js.
import { TextSelection } from 'prosemirror-state'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { commentsOf, commentRanges } from '../../doc/comments.js'
import { removeComment, setComments } from '../dialogs/comments.js'
import { runCommand } from '../../commands.js'

const fmtDate = iso => {
  try {
    return new Date(iso).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return ''
  }
}
let showDone = false

export const openComments = () => commentsOf(docState.meta || {}).filter(c => !c.done).length

function goTo(id) {
  const r = commentRanges(docState.view.state.doc).get(id)
  if (!r) return
  if (userPrefs.prefs.view === 'pages' || userPrefs.prefs.view === 'notes') services.ui.setView('write')
  const v = docState.view
  v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, r.from, r.to)).scrollIntoView())
  v.focus()
}

// tools = שורת הכלים של החלונית, body = גוף הרשימה
export function renderComments(tools, body) {
  const done = el('input', {
    type: 'checkbox',
    checked: showDone || null,
    onchange: e => {
      showDone = e.target.checked
      draw()
    }
  })
  tools.style.display = ''
  tools.append(
    el('label', { class: 'cmt-showdone' }, done, ' הצגת הערות שטופלו'),
    el('button', { class: 'btn sm', title: 'הערה על הטקסט המסומן', onclick: () => runCommand('comment_add') }, '+ הערה')
  )
  function draw() {
    body.replaceChildren()
    const ranges = commentRanges(docState.view.state.doc)
    for (const c of commentsOf(docState.meta)) {
      if (c.done && !showDone) continue
      const r = ranges.get(c.id)
      const tick = el('input', { type: 'checkbox', checked: c.done ? true : null, title: 'טופל' })
      tick.onchange = () => {
        setComments(commentsOf(docState.meta).map(x => (x.id === c.id ? { ...x, done: tick.checked } : x)))
        draw()
      }
      const text = el('div', { class: 'cmt-text' }, c.text)
      const edit = el(
        'button',
        {
          class: 'btn sm',
          onclick: () => {
            const t = el('textarea', { rows: 3, class: 'cmt-edit' }, c.text)
            text.replaceWith(t)
            t.focus()
            t.onblur = () => {
              setComments(
                commentsOf(docState.meta).map(x => (x.id === c.id ? { ...x, text: t.value.trim() || x.text } : x))
              )
              draw()
            }
          }
        },
        'עריכה'
      )
      body.append(
        el(
          'div',
          { class: 'cmt-row' + (c.done ? ' done' : '') },
          el(
            'div',
            { class: 'cmt-head' },
            tick,
            el('strong', {}, c.author || 'מגיה'),
            el('span', { class: 'hint' }, fmtDate(c.date))
          ),
          el(
            'button',
            { class: 'cmt-quote', disabled: !r, onclick: () => goTo(c.id) },
            r ? '„' + r.text.slice(0, 70) + '”' : '(הטקסט נמחק)'
          ),
          text,
          el(
            'div',
            { class: 'cmt-actions' },
            edit,
            el(
              'button',
              {
                class: 'btn sm',
                onclick: () => {
                  removeComment(c.id)
                  draw()
                }
              },
              'מחיקה'
            )
          )
        )
      )
    }
    if (!body.children.length)
      body.append(el('div', { class: 'ol-empty' }, 'אין הערות ברשימה זו. להוספה: סמנו טקסט › סקירה › הערה חדשה.'))
  }
  draw()
}
