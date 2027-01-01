// @ts-check
// "אפשרויות הדפסה" (כמו חלון ההדפסה של Word): מה מדפיסים – הכול, העמוד הנוכחי, הבחירה או "1,3,5-8", זוגיים ואי־זוגיים, סדר
// הפוך, עותקים, כמה עמודים על דף וגודל הנייר. משם – לחלון ההדפסה או לתצוגה מקדימה. החישוב – pagepick.js, הסידור – printarrange.js.
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { dialog, toast } from '../dom.js'
import { currentIndex, pagesNow } from '../view/pagenow.js'
import { chk, num, row, sel } from '../dialogs/controls.js'
import { arrangePrint } from './printarrange.js'
import { PER_SHEET, pickPages, sheetGrid, sheetsOf } from './pagepick.js'
import { beforeNextPrint } from './pdfprint.js'
import { printCurrent, printWriting, usesWritingPages } from './printmode.js'
import { PRINT_TPL } from './printlayout.js'
import { currentPrintKey, pagesBy, templateSelect } from './templatepages.js'
import { WORD_TPL } from '../wordpages/pane.js'

const PAPER_NAMES = [
  ['', 'כגודל העמוד'],
  ['a4', 'A4 (21 × 29.7 ס״מ)'],
  ['a3', 'A3 (29.7 × 42 ס״מ)'],
  ['a5', 'A5 (14.8 × 21 ס״מ)'],
  ['letter', 'Letter (21.6 × 27.9 ס״מ)'],
  ['legal', 'Legal (21.6 × 35.6 ס״מ)']
]
/** @returns {any} */
const fresh = () => ({
  which: 'all',
  ranges: '',
  current: 1,
  parity: 'all',
  reverse: false,
  copies: 1,
  collate: true,
  per: 1,
  paper: '',
  border: false
})

/** מספר העמודים שיודפסו; ‎0 – העימוד עוד לא הושלם */
function pageTotal(writing = usesWritingPages()) {
  if (writing) return services.pageWrite?.pages.length || 0
  const state = services.pv?.state
  return state?.result && !state.partial && !state.result.partial ? state.result.pages.length : 0
}
/** מספר העמוד הנוכחי, אותו עמוד שבשורת המצב */
function pageNow(total) {
  const now = pagesNow(),
    index = now ? currentIndex(now) : services.pv?.currentPage() || 0
  return Math.max(1, Math.min(total || 1, index + 1))
}

/** ציור הדף הראשון: איפה כל עמוד */
function sketch(plan, pages, P) {
  const { PW, PH, cols, rows, cw, ch, gap, scale } = sheetGrid({ W: P.w, H: P.h, per: plan.per, paper: plan.paper })
  const zoom = 130 / Math.max(PW, PH)
  const px = mm => mm * zoom + 'px'
  const cells = pages.slice(0, cols * rows).map((n, i) => {
    const right = gap + (i % cols) * (cw + gap) + (cw - P.w * scale) / 2,
      top = gap + Math.floor(i / cols) * (ch + gap) + (ch - P.h * scale) / 2
    const style = { right: px(right), top: px(top), width: px(P.w * scale), height: px(P.h * scale) }
    return el('span', { class: 'po-page', style }, n)
  })
  return el('div', { class: 'po-sheet', style: { width: px(PW), height: px(PH) } }, ...cells)
}

export function printOptions() {
  if (!docState.meta) return
  if (docState.meta.leaflet) return services.ui.print()
  const plan = fresh(),
    { tab } = docState,
    usual = currentPrintKey()
  /** העמודים לפי תבנית שנבחרה כאן; null – מה שמודפס בחיבור הזה תמיד @type {ReturnType<typeof pagesBy> | null} */
  let chosen = null
  // דפי הכתיבה נבחרו כאן, בחיבור שמודפס לפי תבנית
  let writing = false
  let failed = ''
  let total = pageTotal()
  plan.current = pageNow(total)
  const picked = !docState.activeView().state.selection.empty
  const ranges = el('input', {
    type: 'text',
    dir: 'ltr',
    placeholder: '1,3,5-8',
    'aria-label': 'מספרי העמודים להדפסה',
    oninput: () => {
      plan.ranges = ranges.value
      which.value = 'ranges'
      plan.which = 'ranges'
      draw()
    }
  })
  const which = sel(
    [
      ['all', 'כל החיבור'],
      ['current', 'העמוד הנוכחי'],
      ['ranges', 'עמודים לפי מספר'],
      ...(picked ? [['selection', 'הטקסט המסומן']] : [])
    ],
    plan.which,
    v => {
      plan.which = v
      if (v === 'ranges') ranges.focus()
      draw()
    }
  )
  const set = key => value => {
    plan[key] = value
    draw()
  }
  const copies = num(1, v => set('copies')(Math.max(1, Math.min(99, Math.round(v || 1)))), 1, 1, 99)
  const template = templateSelect(usual, take)
  /** @param {string} key */
  async function take(key) {
    const pages = key !== WORD_TPL && (key === usual || key === PRINT_TPL) ? null : pagesBy(key)
    chosen = pages
    writing = key !== usual && key === PRINT_TPL
    failed = ''
    total = pages ? 0 : pageTotal(writing || undefined)
    plan.current = pageNow(total)
    draw()
    if (!pages) return total || writing ? undefined : count()
    try {
      await pages.ready()
    } catch (e) {
      services.logError?.(e, 'print: template')
      if (chosen === pages) failed = 'לא ניתן לעמד לפי התבנית הזאת: ' + e.message
    }
    if (chosen !== pages || !d.box.isConnected) return
    total = pages.total
    plan.current = pages.currentPage() + 1
    draw()
  }
  const status = el('p', { class: 'po-status', role: 'status' }),
    drawing = el('div', { class: 'po-drawing', 'aria-hidden': 'true' })
  const paged = el(
    'div',
    { class: 'frm' },
    ...row(
      'אילו מהם',
      sel(
        [
          ['all', 'כל העמודים שנבחרו'],
          ['odd', 'עמודים אי־זוגיים בלבד'],
          ['even', 'עמודים זוגיים בלבד']
        ],
        plan.parity,
        set('parity')
      )
    ),
    ...row('עותקים', el('span', { class: 'po-line' }, copies, chk(true, set('collate'), 'עותק אחרי עותק'))),
    ...row(
      'עמודים על כל דף',
      sel(
        PER_SHEET.map(n => [String(n), n === 1 ? 'עמוד אחד' : n + ' עמודים']),
        '1',
        v => set('per')(+v)
      )
    ),
    ...row('גודל הנייר', sel(PAPER_NAMES, '', set('paper'))),
    ...row('מהעמוד האחרון לראשון', chk(false, set('reverse'))),
    ...row('מסגרת סביב כל עמוד', chk(false, set('border')))
  )
  /** @returns {any} */
  const valid = () => plan.which === 'selection' || (total ? pickPages(plan, total) : [1])
  function draw() {
    const alone = plan.which === 'selection'
    paged.inert = alone
    template.disabled = alone
    paged.classList.toggle('off', alone)
    const pages = valid()
    const known = Array.isArray(pages) && total
    submit.forEach(b => (b.disabled = !alone && (!pages?.length || (!!chosen && !total))))
    drawing.replaceChildren(
      alone || !known || !pages.length ? '' : sketch(plan, pages, chosen?.page || docState.meta.layout.page)
    )
    if (alone) status.textContent = 'רק הטקסט המסומן, במידות העמוד ובשוליים של החיבור, וההערות שבו אחריו.'
    else if (failed) status.textContent = failed
    else if (!pages)
      status.textContent = plan.ranges.trim()
        ? 'רשימת העמודים אינה תקינה. בחיבור ' + total + ' עמודים. לדוגמה: 1,3,5-8'
        : 'כתבו את מספרי העמודים. לדוגמה: 1,3,5-8'
    else if (!total) status.textContent = 'מחשב את מספר העמודים…'
    else if (!pages.length) status.textContent = 'אין עמודים מתאימים לבחירה הזאת.'
    else {
      const sheets = sheetsOf(pages, plan).length
      const count = sheets === 1 ? 'יודפס דף אחד' : 'יודפסו ' + sheets + ' דפים'
      status.textContent = count + (sheets === pages.length ? '' : ' · עמודים: ' + pages.length)
      if (chosen?.lacks.length)
        status.append(el('span', { class: 'po-lacks' }, 'לא יודפס במלואו: ' + chosen.lacks.join('. ') + '.'))
    }
  }
  /** הסידור של העמודים שמוכנים להדפסה */
  const arrange = (root, size) => {
    const made = arrangePrint(root, plan, size)
    if (!made) toast('אין עמודים מתאימים לבחירה הזאת. בדקו את מספרי העמודים.')
    return made
  }
  const picks = count => pickPages(plan, count)
  const d = dialog({
    title: 'אפשרויות הדפסה',
    size: 'mid print-options',
    focus: which,
    body: el(
      'div',
      { class: 'po-body' },
      el(
        'div',
        { class: 'po-fields' },
        el('div', { class: 'frm' }, ...row('עימוד', template), ...row('מה להדפיס', which), ...row('עמודים', ranges)),
        paged
      ),
      el('div', { class: 'po-side' }, drawing, status)
    ),
    buttons: [
      {
        label: 'הדפסה',
        cls: 'pri',
        click: () => {
          if (plan.which === 'selection') {
            import('./printselection.js').then(m => setTimeout(m.printSelection, 50))
            return
          }
          beforeNextPrint(root => arrange(root), picks)
          const pages = chosen
          setTimeout(() => (pages ? pages.print() : writing ? printWriting() : printCurrent()), 50)
        }
      },
      {
        label: 'תצוגה מקדימה',
        click: () => {
          if (plan.which === 'selection') {
            toast('הטקסט המסומן מודפס ישירות, בלי תצוגה מקדימה של רושם')
            return false
          }
          import('./printpreview.js').then(m => m.printPreview({ arrange, picks, pages: chosen, writing }))
        }
      },
      { label: 'ביטול' }
    ]
  })
  const submit = /** @type {HTMLButtonElement[]} */ ([...d.box.querySelectorAll('.dlg-foot .btn')].slice(0, 2))
  draw()
  // העימוד של הספר לא הושלם: משלימים אותו עכשיו, כדי שמספרי העמודים ייבדקו לפני ההדפסה
  function count() {
    Promise.resolve(services.pv?.print({ into: el('div') })).then(() => {
      if (!d.box.isConnected || docState.tab !== tab || chosen || writing) return
      total = pageTotal()
      plan.current = pageNow(total)
      draw()
    })
  }
  if (usual === WORD_TPL) void take(usual)
  else if (!total) count()
  return d
}
