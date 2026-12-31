// @ts-check
// מה השתנה בעסקה, בלי תלות בצעדים שלה: הטווחים שנמחקו במסמך הקודם ומה שבא במקומם בחדש, אחרי צמצום של מה שזהה.
// כל מקום במסמך הוא איבר אחד: אות, אובייקט, פתיחה או סגירה של בלוק.

/** @typedef {{ fromA: number, toA: number, fromB: number, toB: number }} Range */

/** הטווחים של כל הצעדים יחד @param {any} tr @returns {Range[]} */
function changedRanges(tr) {
  /** @type {Range[]} */
  let list = []
  for (const map of tr.mapping.maps) {
    const parts = []
    map.forEach((from, to, newFrom, newTo) => parts.push([from, to, newTo - newFrom]))
    // מהסוף להתחלה: המקומות שלפני הטווח עוד לא זזו
    for (const [from, to, size] of parts.reverse()) {
      const before = list.filter(r => r.toB < from),
        after = list.filter(r => r.fromB > to),
        touched = list.slice(before.length, list.length - after.length),
        last = before.at(-1),
        first = touched[0],
        end = touched.at(-1),
        shift = last ? last.toA - last.toB : 0,
        grow = size - (to - from)
      const fromB = first ? Math.min(from, first.fromB) : from,
        toB = end ? Math.max(to, end.toB) : to
      list = [
        ...before,
        {
          fromA: first ? first.fromA - (first.fromB - fromB) : from + shift,
          toA: end ? end.toA + (toB - end.toB) : to + shift,
          fromB,
          toB: toB + grow
        },
        ...after.map(r => ({ ...r, fromB: r.fromB + grow, toB: r.toB + grow }))
      ]
    }
  }
  return list
}

const status = node => {
  let out = ''
  for (const { type } of node.marks) if (type.name === 'ins' || type.name === 'del') out += type.name
  return out
}
// שינוי בתמונה, בציון של הפניה או בסוג של פסקה הוא עיצוב, ולכן אינו חלק מהזהות
const IDENTITY = {
  xref: ['to', 'show'],
  index_entry: ['term', 'sub', 'see'],
  word_object: ['key'],
  inline_image: ['src']
}
function nameOf(node) {
  if (node.isTextblock) return '¶'
  const own = IDENTITY[node.type.name] || ['id']
  return (
    node.type.name +
    (node.isBlock && !node.isLeaf ? '' : ':' + own.map(key => node.attrs[key] ?? '').join('|')) +
    status(node)
  )
}

// תו בקרה מבדיל בין אות לבין אובייקט, פתיחה וסגירה
const LEAF = '\u0001',
  OPEN = '\u0002',
  CLOSE = '\u0003'

/** האיברים בטווח @param {import('prosemirror-model').Node} doc @param {number} from @param {number} to @returns {string[]} */
function items(doc, from, to) {
  /** @type {string[]} */
  const out = []
  const walk = (parent, start) =>
    parent.forEach((node, offset) => {
      const pos = start + offset,
        end = pos + node.nodeSize
      if (end <= from || pos >= to) return
      if (node.isText) {
        const kind = status(node)
        for (let i = Math.max(from, pos); i < Math.min(to, end); i++) out.push(node.text[i - pos] + kind)
        return
      }
      const name = nameOf(node)
      if (node.isLeaf) return out.push(LEAF + name)
      if (pos >= from) out.push(OPEN + name)
      walk(node, pos + 1)
      if (end <= to) out.push(CLOSE + name)
    })
  walk(doc, 0)
  return out
}

const END = CLOSE + '¶'
const wrapper = item => (item[0] === OPEN || item[0] === CLOSE) && item !== END && !item.startsWith(OPEN + 'note:')
/** תוכן: אותיות, אובייקטים וסופי פסקאות – בלי העטיפות (רשימה, ציטוט, תא) */
const content = list => list.filter(item => !wrapper(item))
const same = (a, b) => a.length === b.length && a.every((item, i) => item === b[i])

const LETTER = /^[\p{L}\p{M}\p{N}\uD800-\uDFFF]/u
/** המקום הזה הוא באמצע מילה או תו */
const inWord = (list, i) => i > 0 && i < list.length && LETTER.test(list[i - 1]) && LETTER.test(list[i])

/** שורות שלמות נרשמות; תא או עמודה – לא */
function touchesCells(list) {
  let rows = 0
  for (const item of list) {
    const name = item.slice(1)
    if (name === 'table_row') {
      rows += item[0] === OPEN ? 1 : -1
      if (rows < 0) return true
    } else if (!rows && (name === 'table_cell' || name === 'table_header')) return true
  }
  return rows > 0
}

/** הטבלה שהמקום הזה בתוכה: מספר העמודות, והאם יש בה תאים ממוזגים לגובה @param {any} $pos */
function tableAt($pos) {
  for (let d = $pos.depth; d > 0; d--) {
    const table = $pos.node(d)
    if (table.type.name !== 'table') continue
    return {
      columns: table.firstChild.children.reduce((sum, cell) => sum + cell.attrs.colspan, 0),
      tall: table.children.some(row => row.children.some(cell => cell.attrs.rowspan > 1))
    }
  }
  return { columns: 0, tall: false }
}

/** @param {any} tr
 * @returns {{ ranges: Range[], cells: boolean }} cells – השתנה מבנה של תאים בטבלה */
export function contentChanges(tr) {
  const before = tr.docs[0],
    ranges = []
  let cells = false
  for (const range of changedRanges(tr)) {
    const a = items(before, range.fromA, range.toA),
      b = items(tr.doc, range.fromB, range.toB)
    if (same(content(a), content(b))) continue
    const most = Math.min(a.length, b.length)
    let head = 0,
      tail = 0
    while (head < most && a[head] === b[head]) head++
    while (inWord(a, head) || inWord(b, head)) head--
    while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
    while (tail && (inWord(a, a.length - tail) || inWord(b, b.length - tail))) tail--
    const kept = () => [a.slice(head, a.length - tail), b.slice(head, b.length - tail)]
    let parts = kept()
    // שורה שהוחלפה באחרת: מה שזהה בהתחלה ובסוף שלה לא מפצל אותה
    if (parts.some(touchesCells)) {
      head = tail = 0
      parts = kept()
    }
    // שורות ישנות וחדשות יושבות יחד בטבלה, ולכן אותו מספר עמודות ובלי תאים שנמשכים מעבר לשורה
    if (parts.some(part => part.some(item => item.slice(1) === 'table_row'))) {
      const was = tableAt(before.resolve(range.fromA + head)),
        is = tableAt(tr.doc.resolve(range.fromB + head))
      cells ||= was.columns !== is.columns || was.tall || is.tall
    }
    cells ||= parts.some(touchesCells)
    ranges.push({
      fromA: range.fromA + head,
      toA: range.toA - tail,
      fromB: range.fromB + head,
      toB: range.toB - tail
    })
  }
  return { ranges, cells }
}
