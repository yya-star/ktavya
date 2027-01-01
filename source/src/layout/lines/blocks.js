// תוכן שאינו פסקה פשוטה. רשימה וציטוט מתפרקים לפסקאות שבתוכם, וכל פסקה זוכרת את העוטפים שלה, ולכן הם נחתכים בין
// שורות כמו כל פסקה. טבלה, תוכן עניינים ומפתח נחתכים בין שורות של טבלה או בין ערכים (rows)
import { dressItem } from '../../doc/listlabels.js'
import { make } from './content.js'
import { splitRow, sliceRow } from './tallrow.js'
import { Style } from './widths.js'

const LONG_TABLE = 800 // תווים: טבלה בת שורה אחת עם פחות מזה לא נחתכת
const NESTING = new Set(['ordered_list', 'bullet_list', 'list_item', 'blockquote'])

/** הבלוקים שבתוך block, כל אחד עם העוטפים שלו מהחיצוני לפנימי. first/last – הבלוק פותח או סוגר את העוטף
 * @param {any} ser @param {Map<number, any>} items פריטי הרשימות לפי מיקום
 * @returns {{ node: any, wrap: { el: HTMLElement, first: boolean, last: boolean }[] }[]} */
export function leaves(ser, items, block, pos) {
  if (!NESTING.has(block.type.name)) return [{ node: block, wrap: [] }]
  const out = []
  const walk = (node, at, path) => {
    if (!NESTING.has(node.type.name)) {
      let first = true,
        last = true
      const wrap = []
      for (const p of [...path].reverse()) {
        first &&= p.i === 0
        last &&= p.i === p.n - 1
        wrap.unshift({ el: p.el, first, last })
      }
      return out.push({ node, wrap })
    }
    const el = ser.serializeNode(node.type.create(node.attrs, null, node.marks))
    if (node.type.name === 'list_item') dressItem(el, items.get(at))
    el.classList.add('ln-wrap')
    node.forEach((child, off, i) => walk(child, at + 1 + off, [...path, { el, i, n: node.childCount }]))
  }
  walk(block, pos, [])
  return out
}

/** האלמנט el בתוך העתקים של העוטפים שלו. opens – הפסקה מתחילה כאן, ולכן גם התווית של הרשימה */
export function wrapped(wrap, el, opens = true) {
  let at = el
  for (const w of [...wrap].reverse()) {
    const box = w.el.cloneNode(false)
    if (!opens || !w.first) box.removeAttribute('data-label')
    box.append(at)
    at = box
  }
  return at
}

// תווית של פריט שיש לה מקום משלה (li.lab ב־doc/listlabels.js) משפיעה על השורה הראשונה: הטקסט שלה מתחיל אחריה
export const hasLabel = w => w.first && w.el.classList.contains('lab') && !!w.el.dataset.label
/** המידות של התוויות, פעם אחת לכל עיצוב. probe – פסקה לדוגמה שעומדת בדף @param {any[]} wrap @param {HTMLElement} probe */
export function labelLook(wrap, probe) {
  const li = wrap.at(-1)
  if (!li || !hasLabel(li)) return null
  // בעימוד השורות התווית עומדת במרחק hang לפני הטקסט (styles/44-lines-engine.css)
  const css = getComputedStyle(probe.parentElement, '::before'),
    px = v => parseFloat(v) || 0
  return {
    letters: new Style(css, false),
    gap: px(css.paddingInlineStart) + px(css.paddingInlineEnd),
    hang: -px(css.insetInlineStart),
    turned: css.justifyContent !== 'normal' && !li.el.classList.contains('lab-flip'),
    run: li.el.classList.contains('lab-run')
  }
}
/** כמה השורה הראשונה מתחילה פנימה מההזחה שלה */
export function labelIndent({ letters, gap, hang, turned, run }, wrap) {
  const width = (turned ? 0 : letters.width(wrap.at(-1).el.dataset.label)) + gap
  return run ? width : Math.max(0, width - hang)
}

/** היחידות שביניהן מותר לחתוך: path – האלמנטים שעוטפים אותן; head – כמה מהן חוזרות בראש כל עמוד; least/rest – הכי
 * מעט יחידות לפני החיתוך ואחריו. null – הבלוק לא נחתך */
export function rowsOf(node, el) {
  const kind = node.type.name
  if (kind === 'toc' || kind === 'bib_block') {
    const list = [...el.children].map(c => [c])
    return list.length > 4 ? { path: [el], list, head: 0, least: 3, rest: 2 } : null
  }
  const long = node.textContent.length > LONG_TABLE
  if (kind !== 'table' || (node.childCount < 2 && !long)) return null
  const body = el.querySelector('tbody') || el,
    trs = [...body.children],
    list = [],
    ends = []
  let open = 0 // עד איזו שורה נמשכים תאים שמתחילים למעלה ממנה
  node.forEach((row, off, i) => {
    let span = 1
    row.forEach(cell => (span = Math.max(span, cell.attrs.rowspan || 1)))
    if (i < open) list.at(-1).push(trs[i])
    else list.push([trs[i]])
    open = Math.max(open, i + span)
    ends[list.length - 1] = off + row.nodeSize
  })
  if (list.length < 2 && !long) return null
  let headers = true
  if (list.length < 2) headers = false
  node.firstChild.forEach(cell => (headers &&= cell.type.name === 'table_header'))
  const head = headers && node.firstChild.childCount ? 1 : 0
  return { path: [el, body], list, ends, head, least: head + 1, rest: 1 }
}

/** מפתח העניינים: הכותרת לחוד, והערכים כרצף של שורות בטורים */
export function splitIndex(el) {
  const [title, list] = el.children,
    rows = [...list.children].map(c => [c]),
    top = el.cloneNode(false)
  top.append(title)
  top.style.marginBottom = '0'
  el.style.marginTop = '0'
  list.style.columnCount = 'auto'
  // המספרים ידועים רק אחרי העימוד: שומרים מקום לכולם, כדי שערך לא יגדל אחר כך
  for (const s of list.querySelectorAll('.ix-pages[data-bids]'))
    s.textContent = ', 00'.repeat(Math.max(1, s.dataset.bids.split(' ').filter(Boolean).length))
  return {
    top,
    list: el,
    rows: { path: [el, list], list: rows, head: 0, least: 1, rest: 1 }
  }
}

/** עותק של חלק מבלוק של יחידות. בהמשך טבלה חוזרת שורת הכותרת */
export function rowSlice(b, from, to) {
  const { path, list, head, widths } = b.rows
  if (!from && to === list.length) return b.el.cloneNode(true)
  const boxes = path.map(e => e.cloneNode(false))
  boxes.forEach((x, i) => i && boxes[i - 1].append(x))
  const [outer] = boxes,
    inner = boxes.at(-1)
  if (outer.tagName === 'TABLE') {
    if (from) outer.classList.add('table-cont')
    const columns = b.el.querySelector(':scope > colgroup')
    // רוחב העמודות נקבע לפי השורה הראשונה, ובהמשך הטבלה היא אחרת
    if (columns) outer.prepend(columns.cloneNode(true))
    else if (widths) {
      // טבלה לפי תוכן: בכל חלק שלה תאים אחרים, והרוחב נשאר של הטבלה השלמה
      if (outer.dataset.fit === 'contents')
        outer.style.cssText += `table-layout:fixed;width:${widths.reduce((a, w) => a + w, 0)}px`
      const group = make('colgroup')
      group.append(...widths.map(w => Object.assign(make('col'), { style: 'width:' + w + 'px' })))
      outer.prepend(group)
    }
  }
  for (const r of from ? list.slice(0, head).flat() : []) inner.append(r.cloneNode(true))
  for (let i = from; i < to; i++) {
    const { tall, part } = list[i]
    if (!tall) {
      inner.append(...list[i].map(r => r.cloneNode(true)))
      continue
    }
    let end = i + 1
    while (end < to && list[end].tall === tall) end++
    const whole = !part && end - i === tall.heights.length
    inner.append(whole ? tall.tr.cloneNode(true) : sliceRow(tall, part, part + end - i))
    i = end - 1
  }
  return outer
}

/** מידות היחידות, כשהבלוק עומד בדף: גובה כל יחידה, ומה שמעליהן ומתחתיהן בתוך המסגרת. שורה של טבלה שגבוהה מ־most
 * נחלקת לחלקים (tallrow.js), וכל חלק הוא יחידה */
export function readRows(b, box, most = Infinity) {
  const heights = measureRows(b, box)
  if (!b.rows.ends) return heights
  const { rows } = b,
    list = [],
    ends = [],
    out = []
  let enter = 0,
    leave = 0
  heights.forEach((h, i) => {
    const unit = rows.list[i],
      // שורה בגובה מדויק לא נחתכת; שורה שמותר לה להימשך לעמוד הבא (split) נחתכת גם כשהיא נמוכה
      { rule, split } = unit[0].dataset,
      cuts = rule !== 'exact' && (h > most || split),
      tall = cuts && i >= rows.head && unit.length === 1 ? splitRow(unit[0]) : null,
      from = i ? rows.ends[i - 1] : 0,
      size = rows.ends[i] - from,
      n = tall ? tall.heights.length : 1
    if (!tall || size < n) {
      list.push(unit)
      ends.push(rows.ends[i])
      return out.push(h)
    }
    enter = Math.max(enter, tall.enter)
    leave = Math.max(leave, tall.leave)
    // כל התאים מתקדמים יחד, ולכן המקום בחיבור של כל חלק הוא יחסי
    tall.heights.forEach((part, k) => {
      list.push(Object.assign([unit[0]], { tall, part: k }))
      ends.push(from + Math.round((size * (k + 1)) / n))
      out.push(part)
    })
  })
  Object.assign(rows, { list, ends })
  b.enter += enter
  b.padBottom += leave
  return out
}

function measureRows(b, box) {
  const { list, head, path } = b.rows,
    tops = list.map(r => r[0].getBoundingClientRect().top),
    end = list.at(-1).at(-1).getBoundingClientRect().bottom
  b.padTop = tops[0] - box.top
  b.padBottom = box.bottom - end
  b.enter = b.padTop + (head ? (tops[head] ?? end) - tops[0] : 0)
  if (path[0].tagName === 'TABLE') {
    const cells = list.flat().map(r => [...r.children]),
      most = Math.max(...cells.map(r => r.length)),
      full = cells.find(r => r.length === most)
    if ((cells.some(r => r.length !== most) || path[0].dataset.fit === 'contents') && full.every(c => c.colSpan === 1))
      b.rows.widths = full.map(c => c.getBoundingClientRect().width)
  }
  return tops.map((t, i) => (tops[i + 1] ?? end) - t)
}
