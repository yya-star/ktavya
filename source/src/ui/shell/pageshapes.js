// צורות הדף: הציור שבכרטיסי מסך הפתיחה, ב"קובץ" וב"צורת הדף", ובחלונית "כך ייראה הדף".
// הציורים לפי העימוד האמיתי של כל תבנית (layout/flow/bandlayout.js, grouplayout.js).
import { el } from '../../util.js'

// שטח הדף בין השוליים הוא 100 על 136. כל אזור: תפקיד המערכת (או body) והמצולע שהוא תופס, עם כיוון השעון
const W = 100,
  H = 136
const box = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1]
]
const foot = { role: 'foot', at: box(0, 123, W, H), rule: true }
const source = { role: 'source', at: box(0, 123, W, H), rule: true }
const plain = () => [{ role: 'body', at: box(0, 0, W, 117) }, foot]
const TOP = 9 // מתחת לכותרת העליונה

const mb = () => [
  { role: 'body', at: box(0, TOP, W, 52) },
  { role: 'main', at: box(52, 60, W, 117), title: true },
  { role: 'ext', at: box(0, 60, 48, 117), title: true },
  source
]
// הפירושים פותחים בשורות רחבות מעל הטקסט, וממשיכים בטורים צרים משני צדיו
const gemara = open => [
  {
    role: 'main',
    at: [[51.5, TOP], [W, TOP], [W, 117], [75, 117], [75, TOP + open], [51.5, TOP + open]] // prettier-ignore
  },
  {
    role: 'ext',
    at: [[0, TOP], [48.5, TOP], [48.5, TOP + open], [25, TOP + open], [25, 117], [0, 117]] // prettier-ignore
  },
  { role: 'body', at: box(29, TOP + open + 4, 71, 117) },
  source
]
// הפירושים בצדדים מתחילת הדף. במקום שפירוש נגמר הטקסט מתרחב
const sa = () => [
  { role: 'main', at: box(75, TOP, W, 117), title: true },
  { role: 'ext', at: box(0, TOP, 25, 80), title: true },
  { role: 'body', at: [[29, TOP], [71, TOP], [71, 117], [0, 117], [0, 85], [29, 85]] }, // prettier-ignore
  source
]

export const PAGE_SHAPES = [
  { id: 'plain', name: 'מסמך רגיל', desc: 'דף חלק, כמו ב־Word', areas: plain },
  { id: 'booklet', name: 'קונטרס', desc: 'דף קטן, וההערות למטה', areas: plain, small: true },
  {
    id: 'columns',
    name: 'שני טורים',
    desc: 'הטקסט בשני טורים',
    areas: () => [{ role: 'body', at: box(52.5, 0, W, 117) }, { role: 'body', at: box(0, 0, 47.5, 117) }, foot]
  },
  { id: 'mb', name: 'משנה ברורה', desc: 'הטקסט למעלה, ושלושה מדורים מתחתיו', areas: mb, head: true },
  {
    id: 'gemara',
    name: 'דף גמרא',
    desc: 'הטקסט באמצע, והפירושים מסביב לו',
    areas: gemara,
    head: true
  },
  { id: 'sa', name: 'שולחן ערוך', desc: 'הטקסט באמצע, פירושים בצדדים וציונים למטה', areas: sa, head: true }
]

/** כרטיסים לבחירת צורה. pick(id) – מה שהבחירה עושה */
export const shapeCards = (pick, shapes = PAGE_SHAPES) =>
  shapes.map(s =>
    el(
      'button',
      {
        type: 'button',
        class: 'ss-shape' + (s.id === 'plain' ? ' ss-new' : ''),
        'data-shape': s.id,
        onclick: () => pick(s.id)
      },
      pageFigure(s),
      el('strong', {}, s.name),
      el('small', {}, s.desc)
    )
  )

const SVG = 'http://www.w3.org/2000/svg'
function svg(tag, attrs, ...children) {
  const node = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v))
  node.append(...children)
  return node
}
const bar = (x0, y, x1, h, cls) => svg('rect', { x: x0, y, width: x1 - x0, height: h, class: cls })

// הקצוות של האזור בגובה y (כל האזורים רציפים לרוחב)
function span(at, y) {
  const xs = at.flatMap(([x, y0], i) => {
    const y1 = at[(i + 1) % at.length][1]
    return y0 !== y1 && Math.min(y0, y1) <= y && y < Math.max(y0, y1) ? [x] : []
  })
  return [Math.min(...xs), Math.max(...xs)]
}

// שורות טקסט: פסקאות שפותחות במילה מודגשת ונגמרות בשורה קצרה
function lines({ role, at, title, rule }) {
  const body = role === 'body',
    [step, thick, paragraph] = body ? [6, 2, 6] : [3.7, 1.3, 8],
    ys = at.map(p => p[1]),
    end = Math.max(...ys),
    out = []
  let y = Math.min(...ys)
  if (rule) {
    out.push(bar(0, y - 3, 34, 0.7, 'psh-line'))
  }
  if (title) {
    const [x0, x1] = span(at, y),
      mid = (x0 + x1) / 2
    out.push(bar(mid - 8, y, mid + 8, 2.2, 'psh-word'))
    y += 6
  }
  for (let i = 0; y + thick <= end; i++, y += step) {
    const [x0, x1] = span(at, y + thick / 2),
      width = x1 - x0,
      place = i % paragraph,
      last = place === paragraph - 1 || y + step + thick > end
    out.push(bar(last ? x0 + width * 0.4 : x0, y, x1, thick, 'psh-line'))
    if (!place) out.push(bar(x1 - Math.min(13, width * 0.3), y - 0.4, x1, thick + 0.8, 'psh-word'))
  }
  return svg('g', { class: 'psh-' + role }, ...out)
}

// אזור עם שם: האלמנט תופס את המלבן שסביב המצולע, ורק המצולע עצמו נראה ונלחץ
function named(cell, { role, at }) {
  const xs = at.map(p => p[0]),
    ys = at.map(p => p[1]),
    [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
    inside = at.map(([x, y]) => [((x - x0) / (x1 - x0)) * 100, ((y - y0) / (y1 - y0)) * 100])
  Object.assign(cell.style, {
    left: x0 + '%',
    top: (y0 / H) * 100 + '%',
    width: x1 - x0 + '%',
    height: ((y1 - y0) / H) * 100 + '%',
    clipPath: 'polygon(' + inside.map(([x, y]) => x + '% ' + y + '%').join(', ') + ')'
  })
  cell.classList.add('psh-area', 'psh-' + role)
  if (at.length > 4 && role !== 'body') cell.classList.add('psh-open') // השם בשורות הפתיחה
  cell.prepend(
    svg(
      'svg',
      { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      svg('polygon', { points: inside.map(p => p.join(',')).join(' ') })
    )
  )
  return cell
}

/** ציור הדף. area(role) מחזיר אלמנט לאזור שיש לו שם, או כלום – ואז האזור מצויר בשורות טקסט
 * @param {any} shape @param {(role: string) => HTMLElement | null} [area] */
export function pageFigure(shape, area) {
  const drawing = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' })
  if (shape.head) drawing.append(bar(40, 0, 60, 1.6, 'psh-line'), bar(0, 4.5, W, 0.6, 'psh-line'))
  const cells = []
  for (const part of shape.areas(area ? 32 : 19)) {
    const cell = area?.(part.role)
    if (cell) cells.push(named(cell, part))
    else drawing.append(lines(part))
  }
  return el(
    'span',
    { class: 'psh psh-' + shape.id + (shape.small ? ' psh-small' : '') },
    el('span', { class: 'psh-in' }, drawing, ...cells)
  )
}
