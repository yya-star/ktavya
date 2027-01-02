// @ts-check
// טקסט שנגזר מפסקה והודבק במקום אחר, או חצי פסקה שהועבר: שדה, קישור, סימנייה ופקד תוכן אינם ידועים לעורך, ולכן הטקסט החדש
// הגיע בלעדיהם. בשמירה הוא מזוהה לפי התוכן שחסר בפסקה שממנה יצא, ונלקח ממנה עם כל מה שהיה סביבו
import { parseIn, serialize, is, isSpace, match, newItems, oldItems } from './contentPatch.js'

/** @typedef {import('prosemirror-model').Node} PMNode */
/** record – הפסקה המקורית; items, lost – התוכן שלה, ומה ממנו איננו בה עוד
 * @typedef {{ record: any[], items: string[], lost: boolean[] }} Source */

const HIDDEN = /<w:(?:fldChar|fldSimple|hyperlink|bookmarkStart|sdt|smartTag|customXml|ruby)\b/
// טקסט קצר מזה יכול להיות דומה במקרה, ולכן הוא מזוהה רק כשהוא בדיוק מה שנגזר
const ENOUGH = 12

/** @param {string[]} items */
const wordsOf = items =>
  new Set(
    items
      .map(x => (x.length === 1 ? x : ' '))
      .join('')
      .split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter(Boolean)
  )

export class MovedText {
  /** @param {{ doc: PMNode, orig: Record<string, any[]>, groups: Map<any, { records: any[][], nodes: any[] }>,
   *   same: (node: PMNode, record: any[]) => boolean, patch: (record: any[], node: PMNode, only: boolean[]) => string | null,
   *   root: string, notes?: () => any[][] }} o notes – הרשומות של הערות שאינן במסמך עוד; patch – כתיבת התוכן מתוך הפסקה המקורית */
  constructor({ doc, orig, groups, same, patch, root, notes = () => [] }) {
    this.doc = doc
    this.orig = orig
    this.groups = groups
    this.same = same
    this.patch = patch
    this.root = root
    this.notes = notes
    /** @type {Source[] | null} */
    this.sources = null
    /** @type {Map<string, Source[]>} */
    this.byWord = new Map()
    /** הסימניות שעברו עם הטקסט: השם ← המזהה החדש @type {Map<string, string>} */
    this.marks = new Map()
  }

  find() {
    const { doc, orig, groups, same } = this,
      /** @type {Map<string, any>} */
      present = new Map(),
      /** @type {Map<any[], any>} */
      grouped = new Map()
    doc.descendants(n => {
      if (n.isTextblock && n.attrs.id) present.set(n.attrs.id, n)
      return !n.isTextblock
    })
    for (const group of groups.values()) for (const record of group.records) grouped.set(record, group)
    /** @type {Source[]} */
    const sources = []
    const add = (/** @type {Source} */ source) => {
      sources.push(source)
      for (const word of wordsOf(source.items.map((x, i) => (source.lost[i] ? x : ' '))))
        this.byWord.set(word, [...(this.byWord.get(word) || []), source])
    }
    for (const id in orig) {
      const record = orig[id],
        node = present.get(id)
      if (!record[4]?.length || !HIDDEN.test(record[1]) || (node && same(node, record))) continue
      const { items } = oldItems([record[4]]),
        group = grouped.get(record) || (node && { records: [record], nodes: [node] })
      let lost = items.map(() => true)
      if (group) {
        const map = match(
          oldItems(group.records.map((/** @type {any[]} */ r) => r[4])).items,
          newItems(group.nodes).items
        )
        let from = 0
        for (const r of group.records) {
          if (r === record) break
          from += oldItems([r[4]]).items.length
        }
        lost = items.map((x, i) => map[from + i] < 0)
      }
      if (!lost.some((x, i) => x && !isSpace(items[i]))) continue
      add({ record, items, lost })
    }
    for (const record of this.notes()) {
      if (!HIDDEN.test(record[1])) continue
      const { items } = oldItems([record[4]])
      add({ record, items, lost: items.map(() => true) })
    }
    this.sources = sources
  }

  /** התוכן של הצומת כמו שהיה בפסקה שממנה יצא, או null כשהוא חדש @param {PMNode} node @returns {string | null} */
  text(node) {
    if (!node.content.size) return null
    if (!this.sources) this.find()
    if (!this.sources?.length) return null
    const { items } = newItems([node]),
      /** @type {Map<Source, number>} */
      hits = new Map()
    for (const word of wordsOf(items))
      for (const source of this.byWord.get(word) || []) hits.set(source, (hits.get(source) || 0) + word.length)
    /** @type {{ source: Source, map: Int32Array, size: number } | null} */
    let best = null
    for (const [source] of [...hits].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
      const map = match(onlyLost(source), items),
        size = [...map].filter((to, i) => to >= 0 && !isSpace(source.items[i])).length
      if (size > (best?.size || 0) && (size >= ENOUGH || wholePiece(source, map))) best = { source, map, size }
    }
    if (!best) return null
    const { source, map } = best,
      xml = this.patch(source.record, node, source.lost)
    if (xml == null) return null
    map.forEach((to, i) => {
      if (to >= 0) source.lost[i] = false
    })
    return this.carried(xml)
  }

  /** הסימניות שנשארו ריקות היו סביב מה שלא עבר, והערות המגיה נכתבות לפי הסימון שעל הטקסט עצמו @param {string} xml */
  carried(xml) {
    const doc = parseIn(this.root, `<w:p>${xml}</w:p>`),
      p = doc.documentElement.children[0],
      all = () => [...p.getElementsByTagName('*')]
    for (const el of all()) {
      if (is(el, 'commentRangeStart', 'commentRangeEnd')) el.remove()
      else if (is(el, 'commentReference')) el.parentElement?.remove()
    }
    const id = (/** @type {Element} */ el) => el.getAttribute('w:id') || ''
    for (const start of all().filter(el => is(el, 'bookmarkStart'))) {
      const list = all(),
        from = list.indexOf(start),
        to = list.findIndex((el, i) => i > from && is(el, 'bookmarkEnd') && id(el) === id(start)),
        end = to < 0 ? null : list[to]
      if (!end || !list.slice(from, to).some(el => is(el, 't', 'tab', 'sym', 'drawing', 'footnoteReference'))) {
        start.remove()
        end?.remove()
        continue
      }
      const now = String(970000 + this.marks.size)
      this.marks.set(start.getAttribute('w:name') || '', now)
      for (const el of [start, end]) el.setAttribute('w:id', now)
    }
    for (const end of all().filter(el => is(el, 'bookmarkEnd')))
      if (!all().some(el => is(el, 'bookmarkStart') && id(el) === id(end))) end.remove()
    return [...p.childNodes].map(el => serialize(el, this.root)).join('')
  }

  /** סימנייה שעברה עם הטקסט יורדת מהמקום הקודם @param {string} body */
  finish(body) {
    if (!this.marks.size) return body
    const gone = new Set()
    body = body.replace(/<w:bookmarkStart\b[^>]*\/>/g, tag => {
      const name = /\bw:name="([^"]*)"/.exec(tag)?.[1] || '',
        id = /\bw:id="([^"]*)"/.exec(tag)?.[1] || '',
        now = this.marks.get(name)
      if (!now || now === id) return tag
      gone.add(id)
      return ''
    })
    return body.replace(/<w:bookmarkEnd\b[^>]*\bw:id="([^"]*)"[^>]*\/>/g, (tag, id) => (gone.has(id) ? '' : tag))
  }
}

/** @param {Source} source */
const onlyLost = ({ items, lost }) => items.map((x, i) => (lost[i] ? x : 'kept:' + i))

/** כל מה שנגזר במקום אחד עבר, גם כשהוא קצר @param {Source} source @param {Int32Array} map */
function wholePiece({ items, lost }, map) {
  let from = -1
  for (let i = 0; i <= items.length; i++) {
    if (i < items.length && lost[i]) {
      if (from < 0) from = i
    } else if (from >= 0) {
      const piece = [...items.keys()].slice(from, i).filter(k => !isSpace(items[k]))
      if (piece.length > 1 && piece.every(k => map[k] >= 0)) return true
      from = -1
    }
  }
  return false
}
