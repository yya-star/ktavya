// @ts-check
// סגנון של פסקה או של מילים הופך להערות: איסוף הסגנונות שבחיבור, וההחלפה עצמה. ההתאמה ב־styledplan.js
import { Fragment } from 'prosemirror-model'
import { docState } from '../../ctx/doc.js'
import { schema } from '../../doc/schema.js'
import { textStyles } from '../../doc/textstyles.js'
import { newId } from '../../util.js'
import { AFTER_NOTE, ownStep } from './brackets.js'
import { styleKey } from './convert.js'
import { markerPos, readyNoteType } from './create.js'
import { keysOf, planStyled } from './styledplan.js'
import { blocksOf, inner } from './typed.js'
import { closeNote } from './view.js'

const LETTER = /[\p{L}\p{N}]/u
const NAMES = /רש["״]?י|תוס|פירוש|פרוש|ביאור|באור|הער|מקור|הגה|מפרש|ציונ|נו["״]?כ|comment|note/i
const FEW = 3, // פסקאות: פחות מזה לא מציעים לבד
  MOST = 0.6 // איזה חלק מהפסקאות נמצא להן מקום, כדי שהסגנון ייראה כפירוש

/** @typedef {import('./styledplan.js').StyledBlock} StyledBlock */

/** @returns {{ doc: any, blocks: StyledBlock[] }} */
export function styledBlocks(doc = docState.view.state.doc) {
  const own = new Set()
  doc.forEach((_, pos) => own.add(pos))
  return {
    doc,
    blocks: blocksOf(doc).map(b => ({
      ...b,
      key: styleKey(b.node, docState.meta),
      can: own.has(b.pos) && b.node.type.name === 'paragraph',
      full: inner(b)
    }))
  }
}

/** כמה תווים בראש הפסקה מודגשים או בסגנון טקסט, כשאחריהם יש טקסט רגיל @param {StyledBlock} b @param {number} from */
function lead(b, from) {
  const start = b.at[from] - b.pos - 1
  let n = 0,
    done = false,
    plain = false
  b.node.forEach((child, off) => {
    const to = off + child.nodeSize
    if (to <= start) return
    const marked = child.isText && child.marks.some(m => m.type.name === 'bold' || m.type.name === 'wchar')
    if (marked && !done) n += to - Math.max(off, start)
    else if (child.isText && child.text.trim()) {
      done = true
      plain = true
    }
  })
  return plain ? n : 0
}
const plan = (blocks, chosen, join) => planStyled(blocks, chosen, { join, lead })

/** @returns {{ key: string, name: string, paras: number, spans: number, sample: string, likely: boolean }[]} הסגנונות
 *   שבטקסט, מהנפוץ לנדיר. likely – נראה כפירוש: לפי השם, או לפי מה שנמצא לו מקום בטקסט */
export function stylesIn({ blocks }) {
  const { meta } = docState,
    names = new Map([
      ...Object.entries(meta.styles.para).map(
        ([id, st]) => /** @type {[string, string]} */ (['p:' + id, st.name || id])
      ),
      ...textStyles(meta).map(({ id, name }) => /** @type {[string, string]} */ (['c:' + id, name]))
    ]),
    /** @type {Map<string, any>} */
    found = new Map()
  const add = (key, what, text) => {
    if (!names.has(key)) return
    if (!found.has(key))
      found.set(key, { key, name: names.get(key), paras: 0, spans: 0, sample: text.replace(/\ufffc/g, '').trim() })
    found.get(key)[what]++
  }
  for (const b of blocks) {
    const keys = keysOf(b)
    for (const key of keys) add(key, 'paras', b.text)
    for (const [from, to, id] of b.spans) {
      const text = b.text.slice(from, to)
      if (LETTER.test(text) && !keys.includes('c:' + id)) add('c:' + id, 'spans', text)
    }
  }
  return [...found.values()]
    .sort((a, b) => b.paras - a.paras || b.spans - a.spans)
    .map((s, i) => ({ ...s, sample: s.sample.slice(0, 60), likely: i > 0 && likely(blocks, s) }))
}
function likely(blocks, { key, name, paras }) {
  if (key[0] !== 'p' || paras < FEW) return false
  const { notes } = plan(blocks, new Set([key]), 'each')
  return !!notes.length && (NAMES.test(name) || notes.filter(x => x.how !== 'end').length >= paras * MOST)
}

/** @param {{ blocks: StyledBlock[] }} found @param {Map<string, string>} types סגנון ← סוג הערה @param {string} join */
export const planOf = ({ blocks }, types, join) => plan(blocks, new Set(types.keys()), join)

const plainOf = (node, id) =>
  id ? node.mark(node.marks.filter(m => m.type.name !== 'wchar' || m.attrs.id !== id)) : node

/** צעד ביטול אחד @param {{ doc: any, blocks: StyledBlock[] }} found @param {{ notes: any[], inline: any[] }} plan
 * @param {Map<string, string>} types */
export function styledToNotes({ doc, blocks }, { notes, inline }, types) {
  if (docState.activeInner) closeNote(docState.activeInner)
  const view = docState.view
  if (view.state.doc !== doc) return 0
  for (const sys of new Set(types.values())) readyNoteType(sys)
  const { state } = view,
    tr = state.tr,
    /** @type {{ put: number, node: any }[]} */
    puts = [],
    /** @type {{ from: number, to: number }[]} */
    cuts = [],
    used = new Set(),
    taken = new Set(),
    /** @type {Map<number, any[]>} */
    marks = new Map()
  for (const { mark } of notes) if (mark) marks.set(mark.index, [...(marks.get(mark.index) || []), mark])
  const posOf = (b, off) => (off ? b.at[off - 1] + 1 : b.pos + 1),
    content = (b, key, from, to = b.text.length) =>
      b.node.content
        .cut((b.at[from] ?? b.pos + 1) - b.pos - 1, posOf(b, to) - b.pos - 1)
        .content.map(n => plainOf(n, key[0] === 'c' && key.slice(2))),
    // הרווח שלפני מה שיורד היה בשבילו
    tight = (b, from, to) => (b.text[from - 1] === ' ' && AFTER_NOTE.test(b.text[to] || '') ? from - 1 : from)
  const put = (key, b, off, nodes, least = 0) => {
    const sys = /** @type {string} */ (types.get(key)),
      at = posOf(b, off),
      early = docState.sys(sys).markSide === 'before'
    puts.push({
      put: early ? Math.max(least, markerPos(state, at, true)) : at,
      node: schema.nodes.note.create({ id: newId('n'), sys }, Fragment.fromArray(nodes))
    })
  }
  for (const x of notes) {
    const b = blocks[x.at.index],
      nodes = x.paras.flatMap((i, n) => [
        ...(n ? [schema.nodes.hard_break.create()] : []),
        ...content(blocks[i], x.key, n ? 0 : x.from)
      ])
    let off = x.at.off,
      least = 0
    if (x.mark) {
      const from = tight(b, x.mark.from, x.mark.to),
        id = x.mark.index + ':' + x.mark.from
      // שני פירושים על אותו סימן: הוא יורד פעם אחת
      if (!used.has(id)) cuts.push({ from: posOf(b, from), to: posOf(b, x.mark.to) })
      used.add(id)
      off = from
      // מספר עילי צמוד נראה כחלק מהמילה, והציון לא עובר את הסימן שלפניו
      for (const m of marks.get(x.mark.index) || []) if (m.to <= x.mark.from) least = Math.max(least, posOf(b, m.to))
    }
    put(x.key, b, off, nodes, least)
    for (const i of x.paras) taken.add(blocks[i].pos)
  }
  for (const x of inline) {
    if (x.bad) continue
    const b = blocks[x.index],
      from = tight(b, x.cut[0], x.cut[1])
    cuts.push({ from: posOf(b, from), to: posOf(b, x.cut[1]) })
    put(x.key, b, from, content(b, x.key, x.a, x.z))
  }
  if (!puts.length) return 0
  cuts.push(...wholeRuns(doc, taken, tr))
  cuts.sort((a, b) => b.from - a.from)
  puts.sort((a, b) => b.put - a.put) // המיון שומר על הסדר שבאותו מקום
  // מקום שבתוך מה שיורד זז לתחילתו
  let c = 0
  for (const x of puts) {
    while (c < cuts.length && cuts[c].from >= x.put) c++
    if (c < cuts.length && x.put < cuts[c].to) x.put = cuts[c].from
  }
  // ההערות נכנסות מהסוף להתחלה, ולכן המקומות שלפניהן לא זזים; כמה באותו מקום נשארות לפי הסדר
  puts
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => b.put - a.put || b.i - a.i)
    .forEach(x => tr.insert(x.put, x.node))
  const moved = tr.mapping.maps.length
  const map = tr.mapping.slice(0, moved)
  for (const { from, to } of cuts) {
    tr.delete(map.map(from, 1), map.map(to, -1))
  }
  view.dispatch(ownStep(tr))
  return puts.length
}

/** רצף של פסקאות שיוצאות, עם השורות הריקות שביניהן. מעבר עמוד שלפני הרצף עובר לפסקה שאחריו */
function wholeRuns(doc, taken, tr) {
  /** @type {{ from: number, to: number, page: any }[]} */
  const runs = []
  /** @type {typeof runs[number] | null} */
  let run = null
  let blank = false
  doc.forEach((node, pos) => {
    const to = pos + node.nodeSize
    if (taken.has(pos)) {
      if (run) run.to = to
      else runs.push((run = { from: pos, to, page: null }))
      run.page ||= node.attrs.breakBefore
      blank = true
    } else if (!(blank && node.type.name === 'paragraph' && !node.content.size && !node.attrs.breakBefore)) {
      if (run?.page && node.isTextblock && !node.attrs.breakBefore) tr.setNodeAttribute(pos, 'breakBefore', run.page)
      run = null
      blank = false
    }
  })
  return runs
}
