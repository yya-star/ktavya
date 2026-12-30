// @ts-check
// חלונית "שינויים" (מעקב אחר שינויים): מי, מתי ומה, עם מעבר למקום, קבלה ודחייה. הנתונים – editor/track
import { docState } from '../../ctx/doc.js'
import { el } from '../../util.js'
import { runCommand } from '../../commands.js'
import { changesIn } from '../../editor/track/list.js'
import { authorColor } from '../../editor/track/marks.js'
import { authorLabel, canTrack, recording } from '../../editor/track/dispatch.js'
import { isCurrent, settleAll, settleChange, showChange } from '../../editor/track/review.js'
import { menu } from '../dom.js'
import { commandMenuItem } from '../commandmenu.js'
import { authorBox } from '../dialogs/comments.js'
import { shortDateTime } from './dateTime.js'

const KIND = { ins: 'הוספה', del: 'מחיקה' }
const PAGE = 200 // שורות בכל פעם; ברשימה ארוכה יש כפתור להמשך
const ALL = ['change_accept_all', 'change_reject_all', '-', 'track_view_all', 'track_view_final', 'track_view_original']
let limit = PAGE
/** רק השינויים של המחבר הזה; null – של כולם @type {string | null} */
let only = null

export const changesCount = () => (docState.view && canTrack() ? changesIn(docState.view.state.doc).length : 0)

const button = (label, title, onclick, cls = '') =>
  el('button', { type: 'button', class: 'btn sm ' + cls, title, onclick }, label)

/** @param {import('../../editor/track/list.js').Change} change @param {() => void} redraw */
function row(change, redraw) {
  // אם המסמך השתנה מאז שהרשימה צוירה – רק מציירים אותה שוב
  const settle = accept => () => {
    if (isCurrent(change)) settleChange(change, accept)
    redraw()
  }
  const { text } = change
  return el(
    'div',
    { class: `chg-row tc-a${authorColor(change.author)}` },
    el(
      'div',
      { class: 'chg-head' },
      el('strong', {}, authorLabel(change.author)),
      el('span', { class: 'hint' }, KIND[change.kind], change.date ? ' · ' + shortDateTime(change.date) : '')
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'chg-text chg-' + change.kind,
        title: 'מעבר לשינוי',
        onclick: () => (isCurrent(change) ? showChange(change) : redraw())
      },
      text.length > 160 ? text.slice(0, 160) + '…' : text === '¶' ? '¶ סוף פסקה' : text.trim() ? text : '(רווח)'
    ),
    el(
      'div',
      { class: 'chg-actions' },
      button('קבלה', 'קבלת השינוי', settle(true)),
      button('דחייה', 'דחיית השינוי', settle(false))
    )
  )
}

/** tools = שורת הכלים של החלונית, body = גוף הרשימה */
export function renderChanges(tools, body) {
  const more = el('button', { type: 'button', class: 'btn sm', 'aria-haspopup': 'menu' }, 'הכול ▾')
  const settled = (label, accept) => ({ label: label + authorLabel(only), run: () => settleAll(accept, only) })
  more.onclick = () =>
    menu(more, [
      ...(only == null ? [] : [settled('קבלת כל השינויים של ', true), settled('דחיית כל השינויים של ', false), '-']),
      ...ALL.map(id => (id === '-' ? id : commandMenuItem(id)))
    ])
  const authors = el('select', {
    onchange: () => {
      only = authors.value ? authors.value.slice(1) : null
      limit = PAGE
      draw()
    }
  })
  const filter = el('label', { class: 'chg-author' }, 'הצגת השינויים של', authors)
  tools.style.display = ''
  tools.append(
    button(recording() ? 'כיבוי המעקב' : 'הפעלת המעקב', '', () => runCommand('track_changes'), 'chg-toggle'),
    more,
    el('label', { class: 'chg-author' }, 'השם שלי בשינויים', authorBox()),
    filter
  )
  const draw = () => {
    const all = canTrack() ? changesIn(docState.view.state.doc) : [],
      names = [...new Set(all.map(change => change.author))]
    if (!names.includes(only)) only = null
    filter.hidden = names.length < 2
    authors.replaceChildren(
      el('option', { value: '' }, 'כולם'),
      ...names.map(name => el('option', { value: ':' + name, translate: 'no' }, authorLabel(name)))
    )
    authors.value = only == null ? '' : ':' + only
    const changes = only == null ? all : all.filter(change => change.author === only)
    more.disabled = !changes.length
    body.replaceChildren(...changes.slice(0, limit).map(change => row(change, draw)))
    if (changes.length > limit)
      body.append(
        button('הצגת עוד שינויים', '', () => {
          limit += PAGE
          draw()
        })
      )
    if (!changes.length)
      body.append(
        el(
          'div',
          { class: 'ol-empty' },
          canTrack()
            ? 'אין שינויים. כשהמעקב פועל, כל הוספה ומחיקה מופיעה כאן. שינויי עיצוב אינם נרשמים.'
            : 'מעקב אחר שינויים זמין בחיבור רושם. במסמך Word השינויים שבקובץ נשמרים כמו שהם.'
        )
      )
  }
  draw()
}
