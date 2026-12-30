// @ts-check
// בונה מהמקור ומהעריכות של מתקן אחד או יותר מסמך אחד: מה שנמחק נשאר מסומן כמחוק, ומה שנוסף מסומן כהוספה, בסימנים של
// המעקב (editor/track/marks.js). דחיית הכול מחזירה את המקור, וקבלת הכול – את הנוסח המתוקן.
import { Fragment } from 'prosemirror-model'
import { isWhole } from '../track/marks.js'

/** @typedef {import('../track/marks.js').Stamp} Stamp */
/** @typedef {{ diff: import('./diff.js').Diff, stamp: Stamp, rename: (node: any) => any, look: boolean }} Layer
 *   look – העיצוב של מה שנשאר הוא כמו אצל המתקן הזה */

const withMark = (nodes, type, stamp) => {
  const mark = type.create(stamp)
  return nodes.map(node => node.mark(mark.addToSet(node.marks)))
}
const make = (node, attrs, content, marks = node.marks) => node.type.create(attrs, Fragment.fromArray(content), marks)
const bare = nodes => JSON.stringify(nodes, (key, value) => (key === 'id' ? undefined : value))

/** בלוק שנוסף כולו @param {any} node @param {Stamp} stamp */
function inserted(node, stamp) {
  if (isWhole(node)) return make(node, { ...node.attrs, tc: { ins: stamp } }, node.content.content)
  if (!node.isTextblock)
    return make(
      node,
      node.attrs,
      node.children.map(child => inserted(child, stamp))
    )
  return make(
    node,
    { ...node.attrs, tc: { ins: { ...stamp, block: true } } },
    withMark(node.children, node.type.schema.marks.ins, stamp)
  )
}

/** @param {any} base @param {Layer[]} layers @param {(node: any) => any} rename המזהים החדשים של המקור */
export function build(base, layers, rename) {
  const { marks } = base.type.schema,
    top = layers.find(layer => layer.look)
  // המקומות שיש בהם עריכה: בלוק שאין בו אף אחת נשאר כמו שהוא
  const spots = Float64Array.from(
    layers.flatMap(({ diff, look }) => [
      ...diff.lines.keys(),
      ...diff.inserts.keys(),
      ...diff.gone,
      ...(look ? diff.looks.keys() : [])
    ])
  ).sort()
  const touched = (from, to) => {
    let lo = 0,
      hi = spots.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (spots[mid] < from) lo = mid + 1
      else hi = mid
    }
    return spots[lo] < to
  }
  const goneBy = pos => layers.find(({ diff }) => diff.gone.has(pos))
  const attrsAt = (node, pos) => top?.diff.looks.get(pos)?.attrs || rename(node.type.create(node.attrs)).attrs

  /** מה שנוסף לפני המקום הזה; תוספת זהה של שני מתקנים נכנסת פעם אחת */
  const added = pos => {
    const seen = new Set()
    return layers.flatMap(({ diff, stamp, rename }) => {
      const nodes = diff.inserts.get(pos)
      if (!nodes || (layers.length > 1 && seen.size === seen.add(bare(nodes)).size)) return []
      return nodes.map(node => inserted(rename(node), stamp))
    })
  }

  /** @param {any} node @param {number} pos @returns {any[]} */
  const block = (node, pos) => {
    if (!touched(pos, pos + node.nodeSize)) return [rename(node)]
    if (node.isTextblock) return line(node, pos)
    const attrs = attrsAt(node, pos),
      eraser = isWhole(node) && goneBy(pos)
    return [
      make(node, eraser ? { ...attrs, tc: { del: eraser.stamp } } : attrs, node.isLeaf ? [] : inside(node, pos + 1))
    ]
  }
  const inside = (node, start) => {
    const out = added(start)
    node.forEach((child, offset) => {
      out.push(...block(child, start + offset), ...added(start + offset + child.nodeSize))
    })
    return out
  }

  /** פסקה, או כמה פסקאות כשהוסיפו באמצע שלה סוף פסקה @param {any} node @param {number} pos */
  const line = (node, pos) => {
    const { parts, heads, own } = pieces(node, pos),
      attrs = attrsAt(node, pos),
      eraser = goneBy(pos),
      stamp = eraser?.diff.removed.has(pos) ? { ...eraser.stamp, block: true } : eraser?.stamp
    return parts.map((content, i) => {
      const tc = i < heads.length ? { ins: heads[i].stamp } : stamp ? { del: stamp } : null
      // המאפיינים של המקור עוברים לחלק שהטקסט שלו נשאר בו; כשהעיצוב לפי מתקן – כל חלק כמו אצלו
      const kept = top ? !i : i === own
      const look = kept ? attrs : i ? heads[i - 1].attrs : { ...attrs, id: null }
      return make(node, { ...look, tc }, content)
    })
  }

  /** @param {any} node @param {number} pos */
  const pieces = (node, pos) => {
    const start = pos + 1,
      end = start + node.content.size,
      edits = layers.map(({ diff }) => diff.lines.get(pos) || []),
      cuts = new Set([start, end])
    for (const { from, to } of edits.flat()) cuts.add(from).add(to)
    /** @type {any[][]} */
    const parts = [[]],
      /** @type {{ attrs: any, stamp: Stamp }[]} */
      heads = []
    let own = -1 // החלק הראשון שיש בו טקסט מהמקור
    const points = [...cuts].sort((a, b) => a - b)
    points.forEach((from, i) => {
      const seen = new Set()
      layers.forEach(({ stamp, rename, look }, n) => {
        for (const edit of edits[n]) {
          if (edit.from !== from || edit.to !== from) continue
          if (edit.look) {
            if (look) parts.at(-1).push(...edit.look)
            continue
          }
          if (layers.length > 1 && seen.size === seen.add(bare(edit.parts)).size) continue
          edit.parts.forEach((nodes, k) => {
            if (k) {
              heads.push({ attrs: rename(edit.heads[k - 1]).attrs, stamp })
              parts.push([])
            }
            parts.at(-1).push(...withMark(nodes.map(rename), marks.ins, stamp))
          })
        }
      })
      if (i === points.length - 1) return
      parts.at(-1).push(...kept(node, start, from, points[i + 1], edits))
      if (own < 0) own = parts.length - 1
    })
    return { parts, heads, own: own < 0 ? parts.length - 1 : own }
  }

  /** קטע מהמקור, בלי עריכה שמתחילה או נגמרת באמצעו */
  const kept = (node, start, from, to, edits) => {
    const covers = edits.map(list => list.filter(edit => edit.from <= from && edit.to >= to))
    let nodes = null
    const mine = layers.findIndex(layer => layer.look),
      look = mine >= 0 && covers[mine].find(edit => edit.look)
    if (look) nodes = look.look
    else {
      nodes = []
      node.nodesBetween(from - start, to - start, (child, offset) => {
        if (child.type.name === 'note') nodes.push(note(child, start + offset))
        else nodes.push(rename(child.isText ? cutText(child, offset, from - start, to - start) : child))
        return false
      })
    }
    layers.forEach((_, n) => {
      if (n === mine) return
      for (const mark of covers[n].flatMap(edit => edit.comments || []))
        nodes = nodes.map(child => (child.isText ? child.mark(mark.addToSet(child.marks)) : child))
    })
    const eraser = layers.find((_, n) => covers[n].some(edit => edit.del))
    return eraser ? withMark(nodes, marks.del, eraser.stamp) : nodes
  }
  const cutText = (child, offset, from, to) =>
    child.cut(Math.max(0, from - offset), Math.min(child.nodeSize, to - offset))
  const note = (node, pos) => {
    if (!touched(pos, pos + node.nodeSize)) return rename(node)
    const look = top?.diff.looks.get(pos)
    return make(node, attrsAt(node, pos), pieces(node, pos).parts[0], look ? look.marks : rename(node).marks)
  }
  return make(base, base.attrs, inside(base, 0))
}
