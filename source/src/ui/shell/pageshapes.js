// צורות הדף: הציור שבכרטיסי מסך הפתיחה, ב"קובץ", ב"מסמך חדש" וב"צורת הדף", ובחלונית "כך ייראה הדף".
// בכולם אותו סגנון: כל חלק בדף הוא אזור עם מסגרת בצבע שלו, ושמו בתוכו.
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
const foot = { role: 'foot', at: box(0, 123, W, H) }
const source = { role: 'source', at: box(0, 123, W, H) }
const plain = () => [{ role: 'body', at: box(0, 0, W, 117) }, foot]
const TOP = 9 // מתחת לכותרת העליונה

// כשהקצר נגמר, הארוך ממשיך מתחתיו לרוחב העמוד (layout/lines/pair.js)
const mb = () => [
  { role: 'body', at: box(0, TOP, W, 48) },
  { role: 'main', at: box(52, 55, W, 95) },
  {
    role: 'ext',
    at: [[0, 55], [48, 55], [48, 99], [W, 99], [W, 117], [0, 117]], // prettier-ignore
    name: box(0, 55, 48, 95)
  },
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
// כמו בדף גמרא, והשם של כל פירוש כתוב מעל שורות הפתיחה שלו. בתחתית זוג נוסף, זה לצד זה
const sa = open => [
  ...gemara(open)
    .filter(part => part !== source)
    .map(part => (part.role === 'body' ? part : { ...part, title: true })),
  { role: 'source', at: box(51.5, 123, W, H) },
  { role: 'foot', at: box(0, 123, 48.5, H) }
]
// "שולחן ערוך (הישן)": הפירושים בצדדים מתחילת הדף. במקום שפירוש נגמר הטקסט מתרחב
const oldSa = () => [
  { role: 'main', at: box(69, TOP, W, 117) },
  { role: 'ext', at: box(0, TOP, 31, 80) },
  { role: 'body', at: [[33, TOP], [67, TOP], [67, 117], [0, 117], [0, 82], [33, 82]], name: box(33, TOP, 67, 80) }, // prettier-ignore
  source
]

export const PAGE_SHAPES = [
  { id: 'plain', name: 'מסמך רגיל', desc: 'דף חלק, כמו ב־Word', areas: plain },
  { id: 'booklet', name: 'קונטרס', desc: 'דף קטן, וההערות למטה', areas: plain, small: true },
  {
    id: 'columns',
    name: 'שני טורים',
    desc: 'הטקסט בשני טורים',
    areas: () => [
      { role: 'body', at: box(52.5, 0, W, 117) },
      { role: 'body', at: box(0, 0, 47.5, 117), text: 'המשך' },
      foot
    ]
  },
  {
    id: 'mb',
    name: 'משנה ברורה',
    desc: 'הטקסט למעלה, ושלושה מדורים מתחתיו',
    areas: mb,
    head: true,
    names: { main: 'משנה ברורה', ext: 'ביאור הלכה', source: 'שער הציון' }
  },
  {
    id: 'gemara',
    name: 'דף גמרא',
    desc: 'הטקסט באמצע, והפירושים מסביב לו',
    areas: gemara,
    head: true,
    names: { main: 'פירוש פנימי', ext: 'פירוש חיצוני', source: 'ציונים' }
  },
  {
    id: 'sa',
    name: 'שולחן ערוך',
    desc: 'הטקסט באמצע, ופירושים עם שמות מסביב לו',
    areas: sa,
    head: true,
    names: { main: 'ביאור', ext: 'הרחבה', source: 'ציונים' }
  }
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

// אזור עם שם: האלמנט תופס את המלבן שסביב המצולע, ורק המצולע עצמו נראה ונלחץ
// name – המלבן שבראש האזור שהשם עומד בו, כשהוא לא כל האזור
export function named(cell, { role, at, name, cols = 1 }, h = H) {
  const xs = at.map(p => p[0]),
    ys = at.map(p => p[1]),
    [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
    inside = at.map(([x, y]) => [((x - x0) / (x1 - x0)) * 100, ((y - y0) / (y1 - y0)) * 100])
  Object.assign(cell.style, {
    left: x0 + '%',
    top: (y0 / h) * 100 + '%',
    width: x1 - x0 + '%',
    height: ((y1 - y0) / h) * 100 + '%',
    clipPath: 'polygon(' + inside.map(([x, y]) => x + '% ' + y + '%').join(', ') + ')'
  })
  cell.classList.add('psh-area', 'psh-' + role)
  if (cols > 1) cell.classList.add('psh-cols')
  if (name) {
    const left = Math.min(...name.map(p => p[0])),
      right = Math.max(...name.map(p => p[0])),
      bottom = Math.max(...name.map(p => p[1]))
    cell.style.paddingLeft = `calc(${left - x0}% + 1px)`
    cell.style.paddingRight = `calc(${x1 - right}% + 1px)`
    // ריפוד באחוזים נמדד לפי הרוחב, ולכן הגובה שמתחת לשם נשמר באלמנט
    const below = el('span', { 'aria-hidden': 'true' })
    below.style.flex = `0 0 ${((y1 - bottom) / (y1 - y0)) * 100}%`
    cell.append(below)
  } else if (at.length > 4 && role !== 'body') cell.classList.add('psh-open') // השם בשורות הפתיחה
  cell.prepend(
    svg(
      'svg',
      { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      svg('polygon', { points: inside.map(p => p.join(',')).join(' ') }),
      // הגבול בין הטורים של אותו חלק
      ...Array.from({ length: cols - 1 }, (_, i) => {
        const x = ((i + 1) * 100) / cols
        return svg('line', { x1: x, x2: x, y1: 6, y2: 94 })
      })
    )
  )
  return cell
}

/** אזור בלי לחיצה: רק השם @param {string} text */
export const label = text => el('span', { class: 'psh-named' }, el('strong', {}, text))
/** לציור קטן: הצורה והצבעים בלי השמות */
export const unnamed = () => el('span', { class: 'psh-named' })

/** ציור הדף. area(role) מחזיר את האלמנט של האזור; בלעדיו – השם בלבד
 * @param {any} shape @param {(role: string) => HTMLElement | null} [area] */
export function pageFigure(shape, area) {
  const drawing = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' })
  if (shape.head) drawing.append(bar(40, 0, 60, 1.6, 'psh-line'), bar(0, 4.5, W, 0.6, 'psh-line'))
  const names = { body: 'הטקסט', foot: 'הערות', ...shape.names },
    cells = []
  for (const part of shape.areas(32)) {
    const cell = area ? area(part.role) : label(part.text || names[part.role])
    if (!cell) continue
    // בציור הקטן, שאין בו שמות, שורה קצרה במקום השם שמעל הפירוש
    if (part.title && !cell.textContent) cell.append(el('i', { class: 'psh-title' }))
    cells.push(named(cell, part))
  }
  const figure = el(
    'span',
    { class: 'psh psh-' + shape.id + (shape.small ? ' psh-small' : '') },
    el('span', { class: 'psh-in' }, drawing, ...cells)
  )
  // בכרטיס השם וההסבר כתובים לצד הציור
  if (!area || area === unnamed) figure.setAttribute('aria-hidden', 'true')
  return figure
}

const shapeOf = id => PAGE_SHAPES.find(s => s.id === id)
// תבניות שהציור שלהן אינו כרטיס: המלאות, שהכרטיס של הצורה הוא שלהן, והישנות, שמופיעות רק בחיבור שעומד בהן
const TEMPLATE_FIGURES = {
  nehardea: shapeOf('gemara'),
  friedman: shapeOf('sa'),
  sa: { ...shapeOf('sa'), areas: oldSa },
  classic: { ...shapeOf('plain'), areas: () => plain().map(a => (a === foot ? { ...a, cols: 2 } : a)) }
}
/** הצורה של תבנית עימוד, לפי המפתח שלה @param {string} template */
export const templateShape = template => TEMPLATE_FIGURES[template] || shapeOf(template) || shapeOf('plain')
/** הציור של תבנית עימוד @param {string} template @param {(role: string) => HTMLElement | null} [area] */
export const templateFigure = (template, area) => pageFigure(templateShape(template), area)
