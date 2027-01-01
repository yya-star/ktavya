// @ts-check
// חיפוש כמו ב־Word על הטקסט הרציף: תווים כלליים, כל הקודים, קידומת וסיומת, התעלמות מרווחים וצורות מילה.
import {
  hasCode,
  codeMatches,
  plainPattern,
  wildItems,
  wildNeeds,
  PatternError,
  NOTE,
  FIELD,
  GRAPHIC
} from '../../shared/findcodes.js'
import { wildMatcher } from '../../shared/findwild.js'
import { wordFinder } from '../../shared/findforms.js'
import { inlineChange } from '../../editor/track/marks.js'

const BREAKS = { page_break: '\f', column_break: '\u000b', section_break: '\u001d' }
const OBJECTS = {
  image: GRAPHIC,
  word_object: GRAPHIC,
  xref: FIELD,
  index_entry: FIELD,
  toc: FIELD,
  index_block: FIELD
}
const LETTER = /[\p{L}\p{M}\p{N}_]/u

/** @typedef {{ text: string, start: number[], end: number[], nid: string | null, brk?: boolean }} Run */

/** פסקאות סמוכות באותו מיכל כטקסט אחד; כל ביאור לעצמו. לכל תו – הטווח שלו במסמך
 * @param {any} doc @param {boolean} withNotes @returns {Run[]} */
export function wordRuns(doc, withNotes) {
  const out = []
  /** @returns {Run} */
  const fresh = nid => ({ text: '', start: [], end: [], nid })
  const put = (run, ch, a, b) => {
    run.text += ch
    run.start.push(a)
    run.end.push(b)
  }
  const inline = (node, pos, run) => {
    node.forEach((c, off) => {
      const p = pos + 1 + off
      if (inlineChange(c, 'del')) return // נמחק במעקב
      if (c.isText) for (let i = 0; i < c.text.length; i++) put(run, c.text[i], p + i, p + i + 1)
      else if (c.type.name === 'hard_break') put(run, '\n', p, p + 1)
      else if (c.type.name === 'note') {
        put(run, NOTE, p, p + c.nodeSize)
        if (!withNotes) return
        const own = fresh(c.attrs.id)
        inline(c, p, own)
        if (own.text) out.push(own)
      } else put(run, OBJECTS[c.type.name] || NOTE, p, p + c.nodeSize)
    })
  }
  const blocks = (node, pos) => {
    let cur = null,
      prevEnd = 0
    node.forEach((child, off) => {
      const p = pos + 1 + off
      const single = BREAKS[child.type.name] || (child.isLeaf && OBJECTS[child.type.name])
      if (single) {
        cur ??= fresh(null)
        put(cur, single, p, p + child.nodeSize)
        cur.brk = true
      } else if (child.isTextblock) {
        // אחרי מעבר אין גם סוף פסקה: המעבר עצמו מפריד
        if (cur?.brk) cur.brk = false
        else if (cur) put(cur, '\r', prevEnd, p + 1)
        cur ??= fresh(null)
        inline(child, p, cur)
        prevEnd = p + child.nodeSize - 1
      } else {
        if (cur) out.push(cur)
        cur = null
        if (!child.isLeaf) blocks(child, p)
      }
    })
    if (cur) out.push(cur)
  }
  blocks(doc, -1)
  return out
}

const show = t =>
  t
    .replace(/\ufffc/g, '*')
    .replace(/\ue001/g, '[שדה]')
    .replace(/\ue002/g, '[תמונה]')
    .replace(/\r/g, ' ¶ ')
    .replace(/\n/g, ' ↵ ')
    .replace(/\f/g, ' ⤓ מעבר עמוד ')
    .replace(/\u000b/g, ' ⤓ מעבר טור ')
    .replace(/\u001d/g, ' ⤓ מעבר מקטע ')

/** מילה שלמה, תחילת מילה או סוף מילה */
export function edgesOk(text, a, b, o) {
  const before = a > 0 && LETTER.test(text[a - 1]),
    after = b < text.length && LETTER.test(text[b])
  return !((o.word || o.prefix) && before) && !((o.word || o.suffix) && after)
}

/** האם השאילתה צריכה את החיפוש הזה, ולא את החיפוש הפשוט */
export const needsWords = (q, o) =>
  !!o.full && !o.regex && (o.wild || o.forms || o.sounds || o.space || q === '^a' || hasCode(q))

// הערות מגיה הן סימון על הטקסט, לא תו
function commentHits(doc) {
  const byId = new Map()
  doc.descendants((node, pos) => {
    if (!node.isText) return
    for (const m of node.marks)
      if (m.type.name === 'comment') {
        const h = byId.get(m.attrs.id)
        if (h) {
          h.to = pos + node.nodeSize
          h.match += node.text
        } else byId.set(m.attrs.id, { from: pos, to: pos + node.nodeSize, match: node.text })
      }
  })
  return [...byId.values()].map(h => ({ ...h, nid: noteAt(doc, h.from), pre: '', post: '', mark: true }))
}
function noteAt(doc, pos) {
  const $p = doc.resolve(pos)
  for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.name === 'note') return $p.node(d).attrs.id
  return null
}

/** הסבר לתבנית שגויה, או '' */
export function patternProblem(q, o) {
  if (!o.full || !o.wild || o.regex || !q) return ''
  try {
    wildMatcher(wildItems(q))
    return ''
  } catch (e) {
    return e instanceof PatternError ? e.message : 'התבנית לא תקינה'
  }
}

/** @param {any} doc @param {string} q @param {any} opts @param {(s: string, o: any) => { out: string, map: number[] }} normalize
 * @param {RegExp} NIK */
export function wordSearch(doc, q, opts, normalize, NIK) {
  if (q === '^a') return commentHits(doc)
  if (patternProblem(q, opts)) return []
  // בתבנית כל תו נחשב, כמו ב־Word. ניקוד בטקסט לא מפריע, אלא אם הוא כתוב בתבנית
  const o = opts.wild ? { nikud: opts.nikud && !NIK.test(q), cs: true, controls: opts.controls } : { ...opts }
  // קוד של סימן ניקוד או של רווח מחפש את הסימן עצמו, ולכן אי אפשר להתעלם ממנו
  if (codeMatches(q, NIK)) o.nikud = false
  if (/\^[wst]/.test(q)) o.space = false
  const words = !opts.wild && (opts.forms || opts.sounds) ? wordFinder(q, opts) : null
  /** @type {(text: string, from: number) => any} */
  let next = () => null
  if (opts.wild) next = wildMatcher(wildItems(q))
  else if (!words) {
    const src = plainPattern(q, s => normalize(s, o).out)
    if (!src) return []
    const re = new RegExp(src, 'gud' + (o.cs ? '' : 'i'))
    next = (text, from) => {
      re.lastIndex = from
      return re.exec(text)?.indices || null
    }
  }
  const needs = opts.wild ? wildNeeds(q) : []
  const hits = []
  for (const s of wordRuns(doc, opts.notes)) {
    const n = words ? { out: s.text, map: null } : normalize(s.text, o)
    const at = i => (n.map ? n.map[i] : i)
    // סוף הטווח כולל את סימני הניקוד שאחרי האות האחרונה
    const range = (a, b) => {
      if (a === b) {
        const p = a < n.out.length ? s.start[at(a)] : s.end[at(a - 1)]
        return { from: p, to: p, i: at(a), j: at(a) }
      }
      const i = at(a)
      let j = at(b - 1) + 1
      if (o.nikud) while (j < s.text.length && NIK.test(s.text[j])) j++
      return { from: s.start[i], to: s.end[j - 1], i, j }
    }
    const add = (a, b, groups) => {
      const r = range(a, b)
      hits.push({
        from: r.from,
        to: r.to,
        nid: s.nid,
        groups,
        pre: show(s.text.slice(Math.max(0, r.i - 25), r.i)),
        match: show(s.text.slice(r.i, Math.min(r.j, r.i + 200))),
        post: show(s.text.slice(r.j, r.j + 25))
      })
    }
    if (words) {
      for (const [a, b] of words(s.text)) add(a, b)
      continue
    }
    if (needs.some(c => !n.out.includes(c))) continue
    let m,
      from = 0
    while (from <= n.out.length && (m = next(n.out, from))) {
      const [a, b] = m[0]
      if (a === b) {
        // תו מחוץ לטווח הבסיסי (סמל) תופס שני מקומות, וחיפוש מאמצע שלו חוזר לתחילתו
        from = a + ((n.out.codePointAt(a) || 0) > 0xffff ? 2 : 1)
        continue
      }
      from = b
      // כשמתעלמים מרווחים, גבולות המילה נבדקים בטקסט המקורי
      if (!opts.wild && !(o.space ? edgesOk(s.text, at(a), at(b - 1) + 1, opts) : edgesOk(n.out, a, b, opts))) continue
      add(
        a,
        b,
        m.slice(1).map(g => {
          if (!g) return null
          const r = range(g[0], g[1])
          return [r.from, r.to]
        })
      )
    }
  }
  return hits
}
