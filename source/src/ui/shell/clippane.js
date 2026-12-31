// @ts-check
// חלונית "היסטוריית העתקות" (ליד מבנה, סגנונות והערות): לחיצה על קטע מכניסה אותו במקום הסמן, עם העיצוב שלו.
// הקטעים עצמם – editor/cliphistory.js
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { isPicture } from '../../doc/inlinepicture.js'
import { events } from '../../ctx/events.js'
import { CLIP_LIMIT, clearClips, clipHistory, removeClip } from '../../editor/cliphistory.js'
import { PasteFilters } from '../../editor/paste.js'

/** @type {(() => void) | null} */
let stop = null

/** @param {import('../../editor/cliphistory.js').Clip} clip */
function describe(clip) {
  let images = 0,
    tables = 0
  clip.slice.content.descendants(node => {
    if (isPicture(node)) images++
    if (node.type.name === 'table') tables++
  })
  const text = clip.text.replace(/\s+/g, ' ').trim()
  return { text: text.slice(0, 160) || (images ? 'תמונה' : 'קטע בלי טקסט'), images, tables }
}

/** @param {import('../../editor/cliphistory.js').Clip} clip */
function insert(clip) {
  const view = docState.activeView()
  if (!view?.editable) return
  view.focus()
  PasteFilters.insertClip(view, clip)
}

/** tools = שורת הכלים של החלונית, body = גוף הרשימה */
export function renderClips(tools, body) {
  const clear = el('button', { type: 'button', class: 'btn sm', onclick: clearClips }, 'ניקוי הרשימה')
  tools.style.display = ''
  tools.append(clear)
  const list = el('div', { class: 'clip-list' })
  body.append(list)
  const draw = () => {
    const clips = clipHistory()
    clear.disabled = !clips.length
    if (!clips.length) {
      list.replaceChildren(
        el('div', { class: 'ol-empty' }, `כאן יופיעו ${CLIP_LIMIT} הקטעים האחרונים שתעתיקו. לחיצה על קטע מדביקה אותו.`)
      )
      return
    }
    list.replaceChildren(
      ...clips.map(clip => {
        const { text, images, tables } = describe(clip)
        const kinds = [tables && 'טבלה', images && 'תמונה'].filter(k => k && k !== text)
        return el(
          'div',
          { class: 'clip-row' },
          el(
            'button',
            {
              type: 'button',
              class: 'clip-text',
              title: 'הדבקה במקום הסמן',
              onmousedown: e => e.preventDefault(),
              onclick: () => insert(clip)
            },
            el('span', { dir: 'auto' }, text),
            kinds.length ? el('small', {}, kinds.join(' · ')) : null
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'clip-x',
              title: 'הסרה מהרשימה',
              'aria-label': 'הסרה מהרשימה',
              onmousedown: e => e.preventDefault(),
              onclick: () => removeClip(clip)
            },
            '✕'
          )
        )
      })
    )
  }
  stop?.()
  stop = events.on('clips', () => (list.isConnected ? draw() : stop?.()))
  draw()
}
