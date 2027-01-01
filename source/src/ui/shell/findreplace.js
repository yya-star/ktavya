// @ts-check
// החלפה כמו ב־Word: קבוצות (\1), הטקסט שנמצא (^&), מעברים ותוכן הלוח. חלקים מהמקור נכנסים עם העיצוב והביאורים שלהם.
import { Fragment, Slice, DOMParser as PMDOMParser } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { externalPasteHTML } from '../../editor/pastehtml.js'
import { replacementParts } from '../../shared/findcodes.js'

const BREAK_NODES = { m: 'page_break', n: 'column_break', b: 'section_break' }
const LOCAL_MARKS = ['anchor', 'comment', 'link']

export const usesClipboard = (rv, wild) => replacementParts(rv, wild).some(p => 'code' in p && p.code === 'c')

/** תוכן הלוח כקטע מסמך, או null כשהוא ריק @returns {Promise<Slice | null>} */
export async function clipboardSlice() {
  for (const item of await navigator.clipboard.read()) {
    if (item.types.includes('text/html')) {
      const box = document.createElement('template')
      box.innerHTML = externalPasteHTML(await (await item.getType('text/html')).text())
      const slice = PMDOMParser.fromSchema(schema).parseSlice(box.content, { preserveWhitespace: true })
      if (slice.size) return slice
    }
    if (item.types.includes('text/plain')) {
      const lines = (await (await item.getType('text/plain')).text()).replace(/\r\n?/g, '\n').split('\n')
      const text = t => (t ? schema.text(t) : null)
      if (lines.length === 1) return lines[0] ? new Slice(Fragment.from(text(lines[0])), 0, 0) : null
      return new Slice(Fragment.from(lines.map(t => schema.nodes.paragraph.create(null, text(t)))), 1, 1)
    }
  }
  return null
}

// הטקסט החדש מקבל את העיצוב של תחילת מה שנמצא. קישור, הערת מגיה ועוגן נשארים רק כשהם על כל מה שנמצא
function marksAt(doc, from, to) {
  let marks = null
  const texts = []
  doc.nodesBetween(from, to, node => {
    if (node.isText) {
      marks ??= node.marks
      texts.push(node)
    }
    return true
  })
  return (marks || doc.resolve(from).marks()).filter(
    m => !LOCAL_MARKS.includes(m.type.name) || texts.every(t => m.isInSet(t.marks))
  )
}

// ביאור מכיל שורה אחת של תוכן: פסקאות מהלוח נכנסות אליו עם שבירת שורה ביניהן
function oneLine(slice) {
  const out = []
  const add = content =>
    content.forEach(node => {
      if (node.isInline) out.push(node)
      else if (!node.isLeaf) {
        if (node.isTextblock && node.content.size && out.length) out.push(schema.nodes.hard_break.create())
        add(node.content)
      }
    })
  add(slice.content)
  return new Slice(Fragment.from(out), 0, 0)
}

/** מחליף תוצאה אחת ומחזיר את הטווח החדש
 * @param {any} tr
 * @param {{ from: number, to: number, groups?: (number[] | null)[] }} h
 * @param {string} rv
 * @param {{ wild?: boolean, clip?: Slice | null }} [o] */
export function replaceHit(tr, h, rv, o = {}) {
  const parts = replacementParts(rv, !!o.wild)
  const { from, to } = h
  const old = tr.doc
  const before = tr.doc.content.size
  if (parts.every(p => 'text' in p) && old.resolve(from).parent.inlineContent) {
    const text = parts.map(p => ('text' in p ? p.text : '')).join('')
    if (text) tr.replaceWith(from, to, schema.text(text, marksAt(old, from, to)))
    else tr.delete(from, to)
    return { from, to: to + tr.doc.content.size - before }
  }
  const marks = marksAt(old, from, to)
  // הפסקה שבה ההתאמה נגמרת שומרת את הסוג והסגנון שלה, כשההחלפה משאירה מעבר לפניה
  const $to = old.resolve(to)
  const tail =
    $to.parent.isTextblock && !$to.sameParent(old.resolve(from))
      ? { type: $to.parent.type, attrs: $to.parent.attrs }
      : null
  const pieces = parts.map(p => {
    if (!('group' in p)) return p
    const g = p.group ? h.groups?.[p.group - 1] : [from, to]
    return { slice: g && g[1] > g[0] ? old.slice(g[0], g[1]) : Slice.empty }
  })
  tr.delete(from, to)
  let pos = from
  const grow = change => {
    const size = tr.doc.content.size
    change()
    pos += tr.doc.content.size - size
  }
  // מחוץ לפסקה (ההתאמה התחילה במעבר עמוד): הטקסט החדש נכנס לפסקה שההתאמה נגמרה בה, או לפסקה חדשה
  const enter = () => {
    if (tr.doc.resolve(pos).parent.inlineContent) return
    if (!(tail && tr.doc.nodeAt(pos)?.isTextblock)) tr.insert(pos, schema.nodes.paragraph.create())
    pos++
  }
  const lastBreak = pieces.map(p => 'code' in p && p.code !== 'c' && p.code !== 'l').lastIndexOf(true)
  pieces.forEach((p, i) => {
    if (!('code' in p) || !BREAK_NODES[p.code]) enter()
    if ('text' in p) grow(() => tr.insert(pos, schema.text(p.text, marks)))
    else if ('slice' in p) {
      if (p.slice.size) grow(() => tr.replace(pos, pos, p.slice))
    } else if (p.code === 'c') {
      const clip = o.clip && tr.doc.resolve(pos).parent.type === schema.nodes.note ? oneLine(o.clip) : o.clip
      if (clip?.size) grow(() => tr.replace(pos, pos, clip))
    } else if (p.code === 'l') grow(() => tr.insert(pos, schema.nodes.hard_break.create()))
    else pos = breakAt(tr, pos, p.code, i === pieces.length - 1, i === lastBreak ? tail : null)
  })
  return { from, to: pos }
}

/** כל התוצאות, מהסוף להתחלה. one מחליפה אחת ומחזירה את העסקה
 * @param {any} tr @param {any[]} hits @param {(tr: any, hit: any) => any} one */
export function replaceHits(tr, hits, one) {
  const done = tr.mapping.maps.length
  let changedFrom = Infinity
  for (const h of [...hits].sort((a, b) => b.from - a.from)) {
    // תוצאה בגוף שיש בתוכה ביאור שכבר הוחלף בו משהו: הסוף שלה זז
    const at = p => tr.mapping.slice(done).map(p, -1)
    tr = one(
      tr,
      changedFrom < h.to ? { ...h, from: at(h.from), to: at(h.to), groups: h.groups?.map(g => g && g.map(at)) } : h
    )
    changedFrom = h.from
  }
  return tr
}

// מעבר פסקה, עמוד, טור או מקטע. בביאור, שהוא שורה אחת של תוכן, נכנסת שבירת שורה
function breakAt(tr, pos, code, last, tail) {
  const $p = tr.doc.resolve(pos)
  const type = schema.nodes[BREAK_NODES[code]]
  if (!$p.parent.inlineContent) {
    tr.insert(pos, type.create())
    return pos + 1
  }
  if ($p.parent.type === schema.nodes.note) {
    tr.insert(pos, schema.nodes.hard_break.create())
    return pos + 1
  }
  const box = $p.node(-1),
    index = $p.indexAfter(-1)
  if (type && box.canReplaceWith(index, index, type)) {
    if (last && $p.parentOffset === $p.parent.content.size && index < box.childCount) {
      tr.insert($p.after(), type.create())
      return pos
    }
    tr.split(pos, 1, tail && [tail])
    tr.insert(pos + 1, type.create())
    return pos + 3
  }
  tr.split(pos, 1, tail && [tail])
  return pos + 2
}
