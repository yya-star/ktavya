// @ts-check
// לשונית "עמודים" בחלונית הצד: תמונה קטנה של כל עמוד, ומעבר אליו בלחיצה – כמו בחלונית הניווט של Word.
// התמונות הן הגיליונות של ההדפסה (ui/pages/printpane.js): נבנים מדפי הכתיבה, ואחרי שינוי – רק של העמודים שהשתנו
import { docState } from '../../../ctx/doc.js'
import { services } from '../../../ctx/services.js'
import { events } from '../../../ctx/events.js'
import { el, debounce } from '../../../util.js'
import { PrintPane } from '../../pages/printpane.js'
import { goPage } from '../../view/gotodlg.js'
import { pagesNow, printedLabel } from '../../view/pagenow.js'

const PAGES_LIMIT = 400 // בחיבור ארוך יותר בניית כל הגיליונות מכבידה על הכתיבה
const SIDE_ROOM = 44

/** @param {HTMLElement} pane @param {() => boolean} shown */
export function pageList(pane, shown) {
  const list = el('div', { class: 'ol-pages-list' }),
    note = el('p', { class: 'ol-empty', role: 'status' })
  pane.append(note, list)
  const sheets = new PrintPane(list, size)
  let token = 0

  function size() {
    const first = list.querySelector('.pl-shell')
    if (!(first instanceof HTMLElement)) return
    const zoom = Math.min(0.3, Math.max(0.08, (pane.clientWidth - SIDE_ROOM) / Number(first.dataset.w)))
    sheets.zoom = zoom
    for (const shell of /** @type {NodeListOf<HTMLElement>} */ (list.querySelectorAll('.pl-shell'))) {
      const k = Number(shell.dataset.page),
        sheet = shell.querySelector('.standard-sheet')
      shell.style.width = Number(shell.dataset.w) * zoom + 'px'
      shell.style.height = Number(shell.dataset.h) * zoom + 'px'
      if (sheet instanceof HTMLElement) sheet.style.transform = 'scale(' + zoom + ')'
      shell.tabIndex = 0
      shell.setAttribute('role', 'button')
      shell.setAttribute('aria-label', 'עמוד ' + (k + 1))
      const tag = shell.querySelector('.page-num-tag')
      if (tag) tag.textContent = printedLabel(k)
    }
    mark()
  }
  function mark() {
    if (!shown()) return
    const now = pagesNow(),
      page = now?.source === 'writing' ? now.visible() : -1
    for (const shell of list.querySelectorAll('.pl-shell'))
      shell.classList.toggle('cur', shell.getAttribute('data-page') === String(page))
  }
  async function draw() {
    if (!shown() || !docState.meta) return
    const mine = ++token,
      pages = services.pageWrite?.active ? services.pageWrite.pages.length : 0,
      text = !pages
        ? 'תמונות העמודים מוצגות בכתיבה בדפים (תצוגה › תצוגת דפים).'
        : pages > PAGES_LIMIT
          ? `בחיבור הזה ${pages} עמודים. תמונות העמודים מוצגות עד ${PAGES_LIMIT}; למעבר לעמוד: Ctrl+G.`
          : ''
    note.textContent = text
    note.hidden = !text
    list.hidden = !!text
    if (text) return
    await sheets.update()
    if (mine === token) mark()
  }
  const open = e => {
    const shell = e.target instanceof Element ? e.target.closest('.pl-shell') : null
    if (!shell) return
    goPage(Number(shell.getAttribute('data-page')))
    mark()
  }
  list.onclick = open
  list.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      open(e)
    }
  }
  events.on('pagewrite', debounce(draw, 400))
  events.on('view-changed', () => draw())
  events.on('selection', debounce(mark, 300))
  new ResizeObserver(debounce(() => shown() && size(), 100)).observe(pane)
  return { draw }
}
