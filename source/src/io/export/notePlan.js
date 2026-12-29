import { Fragment } from 'prosemirror-model'

// Remove entire omitted branches before numbering, resolving links or collecting appendices.
export function exportTree(doc, modes) {
  if (!Object.values(modes).includes('omit')) return doc
  function visit(node) {
    if (!node.childCount) return node
    const children = []
    let changed = false
    node.forEach(child => {
      if (child.type.name === 'note' && modes[child.attrs.sys] === 'omit') {
        changed = true
        return
      }
      const next = visit(child)
      children.push(next)
      if (next !== child) changed = true
    })
    return changed ? node.copy(Fragment.fromArray(children)) : node
  }
  return visit(doc)
}

// Count the actual visible tree. Omitting an outer note removes its descendants,
// even when their own series was configured for export.
export function notePlan(doc, modes) {
  const totals = new Map()
  let total = 0,
    nested = 0,
    skipped = 0
  function scan(node, depth, omitted) {
    node.forEach(child => {
      if (child.type.name === 'note') {
        const id = child.attrs.sys
        const skip = omitted || modes[id] === 'omit'
        totals.set(id, (totals.get(id) || 0) + 1)
        total++
        if (depth) nested++
        if (skip) skipped++
        scan(child, depth + 1, skip)
      } else if (child.childCount) scan(child, depth, omitted)
    })
  }
  scan(doc, 0, false)
  return { totals, total, nested, skipped }
}

// Compare anchor locations independently of character styles, run boundaries,
// blank paragraphs and the number of digits in the Word reference marker.
export function wordAnchors(doc, modes) {
  const positions = new Map()
  let offset = 0
  doc.descendants(node => {
    if (node.isText) offset += node.text.replace(/\s/g, '').length
    if (node.type.name !== 'note') return true
    const sys = node.attrs.sys
    if (['footnote', 'endnote'].includes(modes[sys])) {
      if (!positions.has(sys)) positions.set(sys, [])
      positions.get(sys).push(offset)
    }
    return false
  })
  return positions
}
