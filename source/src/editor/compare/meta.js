// @ts-check
// ההגדרות של המסמך המאוחד: של המסמך שהעיצוב לפיו, ועוד מה שהטקסט של האחרים צריך – סוגי ביאור, סגנונות, מקורות והערות מגיה.
import { clone } from '../../util.js'
import { ensureSystemsAssigned } from '../../doc/model.js'
import { commentRanges, commentsOf } from '../../doc/comments.js'
import { renamer } from './ids.js'

const FIELDS = {
  systems: 'סוגי ההערות',
  styles: 'סגנונות',
  layout: 'עימוד',
  settings: 'הגדרות החיבור'
}
// לא תוכן ולא צורה: סימון פנימי של צורת העריכה, ומה שנבדק לחוד
const ASIDE = ['editStd', 'track', 'final', 'comments', 'bookmarks', 'props']

/** מה שונה בהגדרות של שני המסמכים @param {any} a @param {any} b @returns {string[]} */
export function settingsDiff(a, b) {
  const text = (meta, key) => {
    const value = meta[key]
    if (key !== 'settings') return JSON.stringify(value)
    return JSON.stringify(Object.entries(value || {}).filter(([name]) => !ASIDE.includes(name)))
  }
  return Object.entries(FIELDS)
    .filter(([key]) => text(a, key) !== text(b, key))
    .map(([, label]) => label)
}

const sameWords = (a, b) => ['author', 'date', 'text'].every(key => a[key] === b[key])

/** בקובץ Word כל קריאה נותנת להערות מגיה מזהים חדשים: הערה זהה (מחבר, שעה וטקסט) מקבלת את המזהה שבמקור
 * @template {{ doc: any, meta: any }} T @param {T} copy @param {any} base ההגדרות של המקור @returns {T} */
export function alignComments(copy, base) {
  const own = commentsOf(copy.meta),
    free = commentsOf(base).filter(({ id }) => !own.some(comment => comment.id === id)),
    ids = new Map()
  for (const comment of own) {
    const i = free.findIndex(old => sameWords(old, comment))
    if (i >= 0) ids.set(comment.id, free.splice(i, 1)[0].id)
  }
  if (!ids.size) return copy
  const meta = clone(copy.meta)
  for (const comment of commentsOf(meta)) comment.id = ids.get(comment.id) || comment.id
  return { ...copy, meta, doc: renamer(ids, new Map())(copy.doc) }
}

/** הערות מגיה של כמה עותקים: הערה שבכולם מופיעה פעם אחת, עם כל התשובות שלה @param {any[]} metas */
function allComments(metas) {
  const out = new Map()
  for (const comment of metas.flatMap(commentsOf)) {
    const known = out.get(comment.id)
    if (!known) out.set(comment.id, clone(comment))
    else {
      const replies = known.replies || []
      const fresh = (comment.replies || []).filter(
        reply => !replies.some(r => r.id === reply.id || sameWords(r, reply))
      )
      if (fresh.length) known.replies = [...replies, ...clone(fresh)]
      known.done ||= comment.done
    }
  }
  return [...out.values()]
}

/** @param {any} main ההגדרות שנשארות @param {any[]} others
 * @returns {{ meta: any, systems: Map<string, string>[] }} systems – לכל אחד מהאחרים, סוגי ביאור שהמזהה שלהם אחר */
export function mergeMeta(main, others) {
  const meta = clone(main)
  delete meta.settings.track
  delete meta.settings.final // מסמך שסומן כסופי אינו משתנה, ואת השינויים שבתוצאה צריך לקבל או לדחות
  const systems = others.map(other => {
    const map = new Map()
    for (const system of other.systems || []) {
      const same = meta.systems.find(s => s.name === system.name) || meta.systems.find(s => s.id === system.id)
      if (!same) meta.systems.push(clone(system))
      else if (same.id !== system.id) map.set(system.id, same.id)
    }
    for (const group of ['para', 'wchars'])
      if (other.styles?.[group]) meta.styles[group] = { ...clone(other.styles[group]), ...meta.styles[group] }
    const sources = other.settings?.sources
    if (Array.isArray(sources)) {
      const own = meta.settings.sources || []
      meta.settings.sources = [...own, ...clone(sources.filter(s => !own.some(o => o.id === s.id)))]
    }
    return map
  })
  ensureSystemsAssigned(meta)
  const comments = allComments([main, ...others])
  if (comments.length) meta.settings.comments = comments
  return { meta, systems }
}

/** מה שמחובר למקומות במסמך: הערת מגיה של עותק אחר שהטקסט שלה לא נשאר יורדת, והסימניות של כולם נשארות עם המזהים החדשים
 * @param {any} doc המסמך המאוחד @param {any} meta ההגדרות שלו @param {any} main ההגדרות שנשארו
 * @param {{ meta: any, ids: Map<string, string> }[]} others @param {Set<string>} present המזהים במסמך המאוחד */
export function keepAnchored(doc, meta, main, others, present) {
  const { settings } = meta
  if (settings.comments) {
    const ranges = commentRanges(doc),
      own = new Set(commentsOf(main).map(comment => comment.id))
    settings.comments = settings.comments.filter(({ id }) => own.has(id) || ranges.has(id))
  }
  const marks = settings.bookmarks || [],
    known = new Set(marks.flatMap(mark => [mark.id, mark.target + ' ' + mark.name]))
  for (const { meta: other, ids } of others)
    for (const mark of other.settings?.bookmarks || []) {
      const target = ids.get(mark.target) || mark.target,
        key = target + ' ' + mark.name
      if (!present.has(target) || known.has(mark.id) || known.has(key)) continue
      known.add(mark.id).add(key)
      marks.push({ ...mark, target })
    }
  if (marks.length) settings.bookmarks = marks
}
