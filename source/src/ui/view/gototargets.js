// @ts-check
// המקומות שאפשר לעבור אליהם בחלון "מעבר אל": כותרות, ביאורים, הערות מגיה, סימניות, טבלאות, תמונות ומקטעים, לפי הסדר בחיבור
import { docState } from '../../ctx/doc.js'
import { commentRanges, commentsOf } from '../../doc/comments.js'
import { isPicture } from '../../doc/inlinepicture.js'
import { tocLevel } from '../../doc/outlinelevel.js'

/** pos – איפה לעמוד; name – מה מוצג ברשימה @typedef {{ pos: number, name: string }} Target */

const short = text => (text.length > 60 ? text.slice(0, 57) + '…' : text)
/** @param {(node: import('prosemirror-model').Node, pos: number) => string | null} name @returns {Target[]} */
function collect(name) {
  /** @type {Target[]} */
  const out = []
  docState.view.state.doc.descendants((node, pos) => {
    const found = name(node, pos)
    if (found != null) out.push({ pos: pos + (node.isTextblock ? 1 : 0), name: short(found) })
    return node.type.name !== 'note'
  })
  return out
}
const ofType = type => () => collect(node => (node.type.name === type ? '' : null))

function headings() {
  return collect(node => {
    if (!tocLevel(node)) return null
    const label = docState.labelsHeads?.get(node.attrs.id)
    return (label ? label + ' ' : '') + (node.textContent || '(כותרת ריקה)')
  })
}

/** @param {string} sys סוג אחד, או ריק לכל הסוגים */
const notes = sys =>
  collect(node =>
    node.type.name === 'note' && (!sys || node.attrs.sys === sys)
      ? docState.labels?.get(node.attrs.id)?.mark || ''
      : null
  )

/** הערה שבתוך ביאור – המקום הוא הציון של הביאור */
function comments() {
  const { doc } = docState.view.state,
    texts = new Map(commentsOf(docState.meta).map(c => [c.id, c.text]))
  return [...commentRanges(doc)]
    .map(([id, { from, text }]) => {
      const $from = doc.resolve(from)
      let pos = from
      for (let d = 1; d <= $from.depth; d++)
        if ($from.node(d).type.name === 'note') {
          pos = $from.before(d)
          break
        }
      return { pos, name: short(texts.get(id) || text) }
    })
    .sort((a, b) => a.pos - b.pos)
}

function bookmarks() {
  const places = new Map()
  docState.view.state.doc.descendants((node, pos) => {
    if (node.attrs.id) places.set(node.attrs.id, pos + (node.isTextblock ? 1 : 0))
    return node.type.name !== 'note'
  })
  const list = docState.meta.settings.bookmarks
  return (Array.isArray(list) ? list : [])
    .filter(b => places.has(b.target))
    .map(b => ({ pos: places.get(b.target), name: String(b.name) }))
    .sort((a, b) => a.pos - b.pos)
}

/** המקטע הראשון מתחיל בתחילת החיבור, וכל מעבר מקטע פותח מקטע נוסף */
function sections() {
  const { doc } = docState.view.state,
    out = [{ pos: 1, name: '' }]
  doc.forEach((node, pos) => {
    if (node.type.name === 'section_break') out.push({ pos: pos + node.nodeSize + 1, name: '' })
  })
  return out
}

/** pick – בוחרים מרשימה לפי שם; בלי – לפי מספר @type {Record<string, { list: (sys: string) => Target[], pick?: boolean }>} */
export const TARGETS = {
  section: { list: sections },
  heading: { list: headings, pick: true },
  note: { list: notes },
  comment: { list: comments, pick: true },
  bookmark: { list: bookmarks, pick: true },
  table: { list: ofType('table') },
  image: { list: () => collect(node => (isPicture(node) ? '' : null)) }
}
