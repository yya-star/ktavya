// סידור הקבוצות בסרגל בשורות מאוזנות, כמו ב־Word (בשני המראות – הרצועה נמוכה ומסודרת יותר).
// כפתור גדול (הדבקה...) עומד לבד כעמודה; הכפתורים הקטנים שאחריו נכנסים למיכל אחד שרוחבו נקבע כך
// שהם מתחלקים לשתי שורות – בלי שורה ארוכה ושורה קצרה.
import { el } from '../../../util.js'
import { translateNow } from '../../i18n/translate.js'

const GAP = 2

// כמה שורות יוצאות ברוחב width (גלישה רגילה משמאל לימין של flex-wrap)
function rowsAt(widths, width, gap) {
  let rows = 1,
    used = 0
  for (const w of widths) {
    if (used && used + gap + w > width) {
      rows++
      used = w
    } else used += (used ? gap : 0) + w
  }
  return rows
}

function balance(box, height) {
  const items = [...box.children]
  if (items.length < 2) return
  const widths = items.map(x => Math.ceil(x.getBoundingClientRect().width))
  const tallest = Math.max(...items.map(x => x.getBoundingClientRect().height))
  const most = document.body.classList.contains('ribbon-rows-3') ? 3 : 2
  const style = getComputedStyle(box)
  const rowGap = Math.min(GAP, parseFloat(style.rowGap) || 0),
    gap = parseFloat(style.columnGap) || 0 // בקבוצות אחדות רווח גדול יותר, ובלעדיו נוספת שורה שנחתכת
  const rows = Math.max(1, Math.min(most, Math.floor((height + rowGap) / (tallest + rowGap))))
  const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1)
  let width = Math.max(Math.max(...widths), Math.ceil(total / rows))
  while (rowsAt(widths, width, gap) > rows) width += 2
  box.style.width = width + 'px'
}

// גובה הקבוצה ברצועה. בחלונית של קבוצה מקופלת הגובה נקבע לפי התוכן, ואי אפשר למדוד ממנו כמה שורות נכנסות
const rowsHeight = new WeakMap()

/** איזון מחדש אחרי שהתוויות ירדו או חזרו – אחרת הקבוצה נשארת ברוחב הקודם שלה */
export function rebalance(group) {
  const body = group.querySelector(':scope > .rgroup-body:not(.ribbon-lines)')
  const popped = group.classList.contains('ribbon-pop')
  for (const box of body?.querySelectorAll(':scope > .of-rows') || []) {
    box.style.width = ''
    balance(box, (popped && rowsHeight.get(body)) || body.getBoundingClientRect().height)
  }
}

export function arrangeRows(ribbon) {
  translateNow(ribbon) // המדידה צריכה את הכיתוב שיוצג
  for (const body of ribbon.querySelectorAll('.rgroup-body')) {
    if (body.closest('.rgroup.folded')) continue
    const height = body.getBoundingClientRect().height
    if (height < 40) continue
    rowsHeight.set(body, height)
    body.classList.add('of-cols')
    // Arrange the default Home ribbon by function after filtering hidden
    // controls. Keep automatic balancing for customized groups.
    if (body.querySelector('[data-line]')) {
      const controls = Array.from(body.children).filter(node => !node.classList.contains('rsep'))
      body.replaceChildren()
      body.classList.add('ribbon-lines')
      for (const line of ['1', '2']) {
        const items = controls.filter(node => node.dataset.line === line)
        if (items.length) body.append(el('div', { class: 'of-rows' }, items))
      }
      continue
    }
    let box = null
    for (const item of [...body.children]) {
      if (item.classList.contains('rsep')) {
        item.remove()
        continue
      }
      if (item.matches('.big, .rb-split:has(> .big)') || item.getBoundingClientRect().height > height * 0.7) {
        box = null
        continue
      }
      if (!box) {
        box = el('div', { class: 'of-rows' })
        item.before(box)
      }
      box.append(item)
    }
    for (const b of body.querySelectorAll(':scope > .of-rows')) balance(b, height)
  }
}
