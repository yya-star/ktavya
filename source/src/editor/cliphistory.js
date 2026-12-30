// @ts-check
// היסטוריית ההעתקות: 24 הקטעים האחרונים שהועתקו או נגזרו ברושם, כמו "לוח Office". בזיכרון בלבד – לא נשמרת ולא יוצאת מכאן.
import { docState } from '../ctx/doc.js'
import { events } from '../ctx/events.js'
import { editorHooks } from '../ctx/editor.js'

/** @typedef {{ slice: import('prosemirror-model').Slice, text: string, whole: boolean, source: any }} Clip */

export const CLIP_LIMIT = 24
/** @type {Clip[]} */
let clips = []
export const clipHistory = () => clips
// Windows מחזיר מהלוח \r\n
const lines = text => String(text || '').replace(/\r/g, '')
/** ההעתקה האחרונה – אם זה עדיין מה שבלוח @param {string} text */
export const lastClip = text => (clips.length && lines(clips[0].text) === lines(text) ? clips[0] : null)

function setClips(next) {
  clips = next.slice(0, CLIP_LIMIT)
  events.emit('clips')
}
export const clearClips = () => setClips([])
export const removeClip = clip => setClips(clips.filter(c => c !== clip))

// הבחירה מתחילה בתחילת פסקה ונגמרת בסוף פסקה: גם עיצוב הפסקאות הועתק
const wholeBlocks = ({ $from, $to }) => $from.parentOffset === 0 && $to.parentOffset === $to.parent.content.size

/** @param {() => any} source פרטי החיבור שממנו מעתיקים (editor/paste.js) */
export function installClipHistory(source) {
  /** @type {Omit<Clip, 'text'> | null} */
  let pending = null
  const before = event => {
    const view = docState.activeView?.()
    pending = null
    if (!view?.dom.contains(event.target) || view.state.selection.empty) return
    const slice = editorHooks.transformCopied(view.state.selection.content())
    pending = { slice, whole: wholeBlocks(view.state.selection), source: source() }
  }
  // אחרי שהעורך כתב ללוח. הטקסט משמש גם לזיהוי: האם מה שבלוח הוא ההעתקה הזו
  const after = event => {
    if (!pending || !event.defaultPrevented) return
    const clip = { ...pending, text: event.clipboardData?.getData('text/plain') || '' }
    pending = null
    setClips([clip, ...clips.filter(c => c.text !== clip.text || !c.slice.eq(clip.slice))])
  }
  for (const type of ['copy', 'cut']) {
    document.addEventListener(type, before, true)
    document.addEventListener(type, after)
  }
}
