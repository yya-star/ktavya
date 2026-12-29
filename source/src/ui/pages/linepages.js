// @ts-check
// העמודים של מנוע השורות בחלונית. העימוד מחזיר את כל העמודים, אבל רק אלה שליד המסך מצוירים; השאר הם מסגרת במידה
// הנכונה, ומצוירים כשגוללים אליהם. עמוד שלא השתנה נשאר באותו מקום בחלונית, בלי לבנות אותו שוב
import { el } from '../../util.js'

const NEAR = 1.5 // כמה גבהים של המסך מצוירים מעל ומתחת

/** אילו עמודים לצייר מיד: אלה שעכשיו ליד המסך
 * @param {HTMLElement} pane @param {HTMLElement} wrap @param {number} height גובה של עמוד בחלונית, כשעוד אין עמודים */
export function nearScreen(pane, wrap, height) {
  const range = nearRange(pane, wrap)
  if (range) return i => i >= range[0] && i <= range[1] + 1
  const last = Math.ceil((pane.clientHeight * NEAR) / Math.max(60, height))
  return i => i <= last
}

function nearRange(pane, wrap) {
  const box = pane.getBoundingClientRect(),
    far = box.height * NEAR,
    shells = wrap.querySelectorAll(':scope > .sheet-shell')
  let first = -1,
    last = -1
  // העמודים לפי הסדר, ולכן מחפשים את הראשון בחציה
  let a = 0,
    z = shells.length
  while (a < z) {
    const mid = (a + z) >> 1
    if (shells[mid].getBoundingClientRect().bottom < box.top - far) a = mid + 1
    else z = mid
  }
  for (let i = a; i < shells.length && shells[i].getBoundingClientRect().top <= box.bottom + far; i++) {
    if (first < 0) first = i
    last = i
  }
  return first < 0 ? null : [first, last]
}

/** מציג את העמודים בחלונית. עמוד שכבר שם נשאר במקומו @param {HTMLElement} wrap @param {any} r תוצאת העימוד */
export function mountPages(wrap, r) {
  const old = wrap.querySelector(':scope > style'),
    style = old?.textContent === r.style.textContent ? old : r.style.cloneNode(true)
  const shells = r.pages.map((page, i) => {
    if (!page.querySelector(':scope > .page-num-tag'))
      page.append(el('div', { class: 'page-num-tag', style: { right: '0' } }, 'עמ׳ ' + (i + 1)))
    const at = page.parentElement
    return at?.parentElement === wrap && at.classList.contains('sheet-shell')
      ? at
      : el('div', { class: 'sheet-shell' }, page)
  })
  const keep = new Set([style, ...shells])
  for (const n of [...wrap.childNodes]) if (!keep.has(n)) n.remove()
  let prev = null
  for (const n of [style, ...shells]) {
    if ((prev ? prev.nextSibling : wrap.firstChild) !== n) prev ? prev.after(n) : wrap.prepend(n)
    prev = n
  }
}

/** מצייר את העמודים שליד המסך; true – אם צויר משהו @param {HTMLElement} pane @param {HTMLElement} wrap @param {any} r */
export function drawNear(pane, wrap, r) {
  const range = r?.draw && nearRange(pane, wrap)
  let any = false
  if (range) for (let i = range[0]; i <= range[1]; i++) any = r.draw(i) || any
  return any
}

/** מצייר את כל העמודים (בדיקות והדפסה) @param {any} r */
export function drawAll(r) {
  if (r?.draw) r.pages.forEach((_, i) => r.draw(i))
}
