// The editor preserves paragraph IDs when a row/column is inserted. Match
// surviving cells by these IDs, even when the first cell itself has moved.
function indexCells(tables) {
  const byParagraph = new Map()
  for (const table of Object.values(tables)) {
    table.rows.forEach((row, r) =>
      row.ids?.forEach((ids, c) => {
        for (const id of ids) if (id) byParagraph.set(id, { table, r, c })
      })
    )
  }
  return byParagraph
}

function nearest(indices, index) {
  for (let d = 0; d < indices.length; d++) {
    const candidate = indices[index + d] ?? indices[index - d]
    if (candidate != null) return candidate
  }
  return index
}

// New columns inherit the adjacent grid width. Keep all non-grid properties,
// notably bidiVisual, style, borders and preferred table width.
function resizeGrid(pre, columns) {
  const pattern = /<w:gridCol\b[^>]*(?:\/>|>[\s\S]*?<\/w:gridCol>)/g
  return pre.replace(/<w:tblGrid\b[^>]*>[\s\S]*?<\/w:tblGrid>/, grid => {
    const cells = grid.match(pattern)
    if (!cells?.length) return grid
    const replacement = columns.map(c => cells[c] || cells.at(-1)).join('')
    let emitted = false
    return grid.replace(pattern, () => {
      if (emitted) return ''
      emitted = true
      return replacement
    })
  })
}

export function tableFormats(tables = {}) {
  const index = indexCells(tables)
  return node => {
    const rows = new Array(node.childCount)
    const columns = new Array(node.firstChild.childCount)
    const firstId = node.firstChild.firstChild.firstChild?.attrs.id
    let source = tables[firstId]
    let rectangular = true
    node.forEach((row, _, r) => {
      if (row.childCount !== columns.length) rectangular = false
      row.forEach((cell, _, c) => {
        if (cell.attrs.colspan !== 1 || cell.attrs.rowspan !== 1) rectangular = false
        cell.forEach(p => {
          const hit = index.get(p.attrs.id)
          if (!hit) return
          if (source && source !== hit.table)
            throw Error('לא ניתן לשלב שתי טבלאות Word בלי לאבד עיצוב. שמרו עותק רושם.')
          source = hit.table
          rows[r] = hit.r
          columns[c] = hit.c
        })
      })
    })
    if (!source) return null
    const same =
      source.rows.length === node.childCount && source.rows.every((r, i) => r.cells.length === node.child(i).childCount)
    // Deleting a column and inserting another can preserve the count while
    // changing which cell owns each format.
    if (same && rows.every((old, i) => old === i) && columns.every((old, i) => old === i)) return source
    if (!rectangular || !source.rows[0].ids || source.complex)
      throw Error('מבנה הטבלה השתנה ולא ניתן לשמר את עיצוב התאים בבטחה. בטלו את השינוי או שמרו עותק רושם.')
    const mapped = Array.from(columns, (_, c) => nearest(columns, c))
    return {
      pre: resizeGrid(source.pre, mapped),
      align: source.align,
      borders: source.borders,
      dir: source.dir,
      indent: source.indent,
      pad: source.pad,
      fit: source.fit,
      widths: source.widths && mapped.map(c => source.widths[c]),
      rows: Array.from(rows, (_, r) => {
        const original = source.rows[nearest(rows, r)]
        return {
          exceptions: original.exceptions,
          trPr: original.trPr,
          tc: original.tc,
          header: original.header,
          size: original.size,
          fills: original.fills && mapped.map(c => original.fills[c]),
          valigns: original.valigns && mapped.map(c => original.valigns[c]),
          edges: original.edges && mapped.map(c => original.edges[c]),
          pads: original.pads && mapped.map(c => original.pads[c]),
          turns: original.turns && mapped.map(c => original.turns[c]),
          cells: mapped.map(c => original.cells[c])
        }
      })
    }
  }
}
