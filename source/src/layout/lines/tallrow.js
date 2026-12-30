// שורה של טבלה שגבוהה מדי לעמוד: נחתכת בין שורות הטקסט שבתאים. כל התאים נחתכים באותו גובה, ובכל תא רק בין שורות שלמות.
// נקודות החיתוך הן של התא הארוך; שורה בתא אחר שנמצאת באמצע נקודה כזו עוברת להמשך

const LONG_WORD = 30 // מילה ארוכה מזה יכולה להימשך על כמה שורות, ולכן נבדקת אות אחר אות

const BLOCKS = 'p,h1,h2,h3,h4,h5,h6,ol,ul,li,blockquote,div'
const px = v => parseFloat(v) || 0

// המקומות בתא שבהם יכולה להתחיל שורה: ראש כל מילה וכל תמונה
function* starts(cell) {
  const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT),
    range = document.createRange()
  while (walk.nextNode()) {
    const n = walk.currentNode
    if (n.nodeType === 1) {
      if (n.tagName === 'IMG') yield { node: n, offset: 0, box: n.getBoundingClientRect() }
      continue
    }
    for (const m of n.data.matchAll(/\S+/g))
      for (let i = 0; i < (m[0].length > LONG_WORD ? m[0].length : 1); i++) {
        if (i && /\p{M}/u.test(m[0][i])) continue
        range.setStart(n, m.index + i)
        range.setEnd(n, m.index + i + 1)
        const box = range.getClientRects()[0]
        if (box?.height) yield { node: n, offset: m.index + i, box }
      }
  }
}

// השורות של תא: איפה כל אחת מתחילה, והגובה שבו היא נגמרת (באמצע הרווח שבינה לבין הבאה)
function linesOf(cell, top) {
  const out = []
  for (const { node, offset, box } of starts(cell)) {
    const last = out.at(-1),
      mid = (box.top + box.bottom) / 2
    if (last && mid < last.low) last.low = Math.max(last.low, box.bottom)
    else out.push({ at: pathTo(cell, node, offset), high: box.top, low: box.bottom })
  }
  out.forEach((l, i) => {
    l.end = (out[i + 1] ? (l.low + out[i + 1].high) / 2 : l.low) - top
    l.start = i ? out[i - 1].end : 0
  })
  return out
}

const pathTo = (root, node, offset) => {
  const path = []
  for (let n = node; n !== root; n = n.parentNode) path.unshift([...n.parentNode.childNodes].indexOf(n))
  return { path, offset, justified: getComputedStyle(node.parentElement).textAlign === 'justify' }
}

/** מחלק שורה של טבלה שעומדת בדף, או null כשאין איפה לחתוך
 * @param {HTMLElement} tr
 * @returns {{ tr: HTMLElement, heights: number[], enter: number, leave: number, cells: any[], partOf: (el: Element) => number } | null}
 *   heights – גובה כל חלק; enter/leave – מה שנוסף בראש ההמשך ובתחתית החלק שנחתך; partOf – באיזה חלק נמצא אלמנט */
export function splitRow(tr) {
  const row = tr.getBoundingClientRect(),
    cells = [...tr.children].map(el => ({ el, lines: linesOf(el, row.top) })),
    main = cells.reduce((a, c) => (c.lines.length > a.lines.length ? c : a), cells[0])
  // טקסט שנכתב לאורך התא אי אפשר לחתוך בין שורות
  if (!main || main.lines.length < 2 || tr.querySelector(':scope > [data-turn]')) return null
  const cuts = [...main.lines.slice(0, -1).map(l => l.end), row.height]
  let enter = 0,
    leave = 0,
    over = 0
  for (const c of cells) {
    const cs = getComputedStyle(c.el)
    enter = Math.max(enter, px(cs.paddingTop) + px(cs.borderTopWidth))
    leave = Math.max(leave, px(cs.paddingBottom) + px(cs.borderBottomWidth))
    // כמה שורות של התא נגמרות עד כל נקודת חיתוך
    c.upTo = cuts.map((y, i) => (i === cuts.length - 1 ? c.lines.length : c.lines.filter(l => l.end <= y + 0.5).length))
    c.upTo.forEach((n, i) => c.lines[n] && (over = Math.max(over, cuts[i] - c.lines[n].start)))
  }
  const partOf = el => {
    const c = cells.find(x => x.el.contains(el)),
      box = el.getBoundingClientRect(),
      y = (box.top + box.bottom) / 2 - row.top,
      line = c ? c.lines.findIndex(l => y < l.end) : -1
    return line < 0 ? cuts.length - 1 : c.upTo.findIndex(n => n > line)
  }
  return {
    tr,
    heights: cuts.map((y, i) => y - (i ? cuts[i - 1] : 0)),
    enter: enter + over,
    leave,
    cells: cells.map(({ lines, upTo }) => ({ at: lines.map(l => l.at), upTo })),
    partOf
  }
}

/** עותק של השורה עם החלקים from עד to בלבד @param {any} tall @param {number} from @param {number} to */
export function sliceRow(tall, from, to) {
  const row = tall.tr.cloneNode(true)
  row.style.height = '' // הגובה שנקבע הוא של השורה השלמה
  tall.cells.forEach(({ at, upTo }, i) => {
    const cell = row.children[i],
      a = from ? upTo[from - 1] : 0,
      z = upTo[to - 1]
    cell.style.verticalAlign = 'top'
    if (from && a >= at.length) return cell.replaceChildren()
    // קודם הסוף, כדי שהמקום של ההתחלה לא ישתנה
    const start = a ? pointAt(cell, at[a]) : null
    if (z < at.length) cutAfter(cell, pointAt(cell, at[z]), at[z].justified)
    if (start) cutBefore(cell, start)
  })
  return row
}

function pointAt(cell, { path, offset }) {
  let node = cell
  for (const i of path) node = node.childNodes[i]
  return { node, offset }
}

// הבלוקים שהמקום נמצא ממש בתחילתם שייכים כולם להמשך
function outermost(cell, { node, offset }) {
  if (offset) return null
  let at = node
  while (at.parentNode !== cell && !at.previousSibling) at = at.parentNode
  return at
}

const blockOf = (cell, node) => {
  const b = (node.nodeType === 1 ? node : node.parentElement).closest(BLOCKS + ',td,th')
  return b && b !== cell && cell.contains(b) ? b : null
}

function cutAfter(cell, point, justified) {
  const range = document.createRange(),
    whole = outermost(cell, point),
    block = blockOf(cell, point.node)
  if (whole) range.setStartBefore(whole)
  else range.setStart(point.node, point.offset)
  range.setEnd(cell, cell.childNodes.length)
  range.deleteContents()
  // פסקה שנחתכה באמצע: השורה האחרונה כאן היא שורה מלאה
  if (block && block !== whole && cell.contains(block) && justified) block.style.textAlignLast = 'justify'
  // המרווח שמתחת לפסקה האחרונה שייך להמשך
  for (let e = cell.lastElementChild; e?.matches(BLOCKS); e = e.lastElementChild) e.style.marginBottom = '0'
}

function cutBefore(cell, point) {
  const range = document.createRange(),
    whole = outermost(cell, point),
    block = blockOf(cell, point.node)
  range.setStart(cell, 0)
  if (whole) range.setEndBefore(whole)
  else range.setEnd(point.node, point.offset)
  range.deleteContents()
  for (let e = block; e && e !== cell; e = e.parentElement) {
    e.style.marginTop = '0'
    if (whole?.contains(e)) continue
    e.style.textIndent = '0'
    e.removeAttribute('data-label')
  }
}
