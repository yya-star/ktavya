// הערות מגיה בחלונית הצד (לשונית "הערות" ליד מבנה / ביאורים / סגנונות) – במקום חלון שחוסם את המסמך ונסגר בכל מעבר להערה.
// הרשימה לפי הסדר בחיבור: מעבר לטקסט, עריכה, תשובות, "טופל", מחיקה. הפעולות – ui/dialogs/comments.js, הנתונים – doc/comments.js.
import { docState } from '../../ctx/doc.js'
import { el } from '../../util.js'
import { commentsOf, orderedComments } from '../../doc/comments.js'
import { addReply, removeComment, removeReply, setDone, setText } from '../dialogs/comments.js'
import { runCommand } from '../../commands.js'
import { goToComment } from './commentgo.js'
import { shortDateTime } from './dateTime.js'

let showDone = false
/** במסמך Word ההערות לקריאה בלבד */
const writable = () => docState.view.editable && !docState.meta.word

export const openComments = () => commentsOf(docState.meta || {}).filter(c => !c.done).length

const button = (label, onclick, attrs = {}) => el('button', { class: 'btn sm', onclick, ...attrs }, label)

/** תיבת כתיבה במקום אלמנט בשורה; נשמרת ביציאה מהתיבה או ב־Ctrl+Enter, ו־Esc מוותר עליה */
function editor(value, label, save, draw) {
  const box = el('textarea', { rows: 3, class: 'cmt-edit', 'aria-label': label }, value)
  let dropped = false
  box.onblur = () => {
    if (!dropped && box.value.trim() && box.value.trim() !== value) save(box.value.trim())
    draw()
  }
  box.onkeydown = e => {
    if (e.key === 'Escape') dropped = true
    else if (!(e.key === 'Enter' && (e.ctrlKey || e.metaKey))) return
    e.preventDefault()
    e.stopPropagation()
    box.blur()
  }
  return box
}

const signature = c => [
  el('strong', {}, c.author || 'מגיה'),
  el('span', { class: 'hint' }, c.date ? shortDateTime(c.date) : '')
]

function reply(comment, r, draw) {
  const remove = () => {
    removeReply(comment.id, r.id)
    draw()
  }
  return el(
    'div',
    { class: 'cmt-reply' },
    el(
      'div',
      { class: 'cmt-head' },
      ...signature(r),
      writable()
        ? el('button', { class: 'cmt-x', title: 'מחיקת התשובה', 'aria-label': 'מחיקת התשובה', onclick: remove }, '✕')
        : null
    ),
    el('div', { class: 'cmt-text', translate: 'no' }, r.text)
  )
}

function card({ comment: c, range }, draw) {
  const act = run => () => {
    run()
    draw()
  }
  const tick = el('input', {
    type: 'checkbox',
    checked: c.done ? true : null,
    disabled: !writable(),
    title: 'טופל',
    'aria-label': 'טופל',
    onchange: act(() => setDone(c.id, tick.checked))
  })
  const text = el('div', { class: 'cmt-text', translate: 'no' }, c.text)
  const swap = (old, box) => {
    old.replaceWith(box)
    box.focus()
  }
  const actions = el(
    'div',
    { class: 'cmt-actions' },
    button('תשובה', () => {
      swap(
        actions,
        editor('', 'תשובה להערה', value => addReply(c.id, value), draw)
      )
    }),
    button('עריכה', () =>
      swap(
        text,
        editor(c.text, 'עריכת ההערה', value => setText(c.id, value), draw)
      )
    ),
    button(
      'מחיקה',
      act(() => removeComment(c.id))
    )
  )
  return el(
    'div',
    { class: 'cmt-row' + (c.done ? ' done' : ''), 'data-cid': c.id },
    el('div', { class: 'cmt-head' }, tick, ...signature(c)),
    el(
      'button',
      { class: 'cmt-quote', translate: 'no', disabled: !range, onclick: () => goToComment(c.id) },
      range ? '„' + range.text.slice(0, 70) + '”' : '(הטקסט נמחק)'
    ),
    text,
    ...(c.replies || []).map(r => reply(c, r, draw)),
    writable() ? actions : null
  )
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
  const step = (id, label, mark) => button(mark, () => runCommand(id), { title: label, 'aria-label': label })
  tools.style.display = ''
  tools.append(
    el(
      'div',
      { class: 'cmt-bar' },
      button('+ הערה', () => runCommand('comment_add'), { title: 'הערה על הטקסט המסומן או על המילה שבסמן' }),
      step('comment_prev', 'ההערה הקודמת', '▲'),
      step('comment_next', 'ההערה הבאה', '▼'),
      el('label', { class: 'cmt-showdone' }, done, ' הצגת הערות שטופלו')
    )
  )
  function draw() {
    const shown = orderedComments(docState.view.state.doc, docState.meta).filter(x => showDone || !x.comment.done)
    body.replaceChildren(...shown.map(x => card(x, draw)))
    if (!shown.length)
      body.append(el('div', { class: 'ol-empty' }, 'אין הערות ברשימה זו. להוספה: סמנו טקסט › סקירה › הערה חדשה.'))
  }
  draw()
}
