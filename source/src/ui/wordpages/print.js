// @ts-check
// הדפסה, PDF ותצוגה מקדימה של העמודים שהמנוע של "עמודי Word" מצייר: לחיבור שבחלונית העימוד שלו נבחרה התבנית "Word", ולמסמך
// Word שמוצג ב"עמודי Word". העמודים יוצאים כ־PDF עם טקסט וציורים אמיתיים. סידור של כמה עמודים על דף, חוברת ותצוגה מקדימה
// נבנים מעמודים של הדף (printarrange.js, booklet.js), ולכן הם מקבלים תמונה של כל עמוד.
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { shownDoc } from '../../editor/track/display.js'
import { paperRules } from '../pages/papersize.js'
import { arranging, pendingPages, printPdf, printRoot } from '../pages/pdfprint.js'
import { writeWordDocx } from '../../word/wordmode.js'
import { PageEngine } from './engine.js'
import { WORD_TPL, paneDocx } from './pane.js'

const MM_IN = 25.4,
  PRINT_DPI = 300,
  SCREEN_DPI = 130

const round = v => Math.round((v / 72) * MM_IN * 10) / 10

/** עמודי Word להדפסה, כמו TemplatePages (ui/pages/templatepages.js) */
export class WordPrint {
  constructor() {
    this.key = WORD_TPL
    this.tab = docState.tab
    this.total = 0
    /** @type {{ w: number, h: number }[]} מידות העמודים, במ״מ */
    this.papers = []
    /** הכול מודפס @type {string[]} */
    this.lacks = []
    this.state = { result: null }
  }

  get page() {
    return this.papers[0] || this.tab.meta.layout.page
  }

  /** @template T @param {(engine: PageEngine) => Promise<T>} use @returns {Promise<T>} */
  async withPages(use) {
    const engine = new PageEngine()
    try {
      await engine.start()
      const { tab } = this,
        doc = shownDoc(docState.view.state.doc),
        bytes = tab.meta.word
          ? (await writeWordDocx(doc, tab.meta, tab.wordPkg, { quick: true })).bytes
          : await paneDocx(doc, tab.meta),
        sizes = await engine.show(bytes)
      this.total = sizes.length / 3
      this.papers = Array.from({ length: this.total }, (_, i) => ({
        w: round(sizes[3 * i]),
        h: round(sizes[3 * i + 1])
      }))
      return await use(engine)
    } finally {
      engine.stop()
    }
  }

  ready() {
    return this.withPages(async () => {})
  }

  /** העמוד שעל המסך, מ־0 */
  currentPage() {
    const pane = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('.wp-shell, .wp-sheet')]),
      half = window.innerHeight / 2
    return Math.max(
      0,
      pane.findIndex(p => p.getBoundingClientRect().bottom > half)
    )
  }

  /** @param {{ into?: HTMLElement }} [opts] into – העמודים לתצוגה מקדימה, בלי הדפסה */
  async print({ into } = {}) {
    try {
      return await this.withPages(async engine => {
        if (docState.tab !== this.tab) return void services.toast('החיבור הפעיל השתנה. יש לפתוח שוב את ההדפסה.')
        if (!into && !arranging()) {
          const [pdf] = await engine.run([['pdf', this.tab.meta.title || this.tab.name || 'רושם']])
          return printPdf(new Blob([pdf], { type: 'application/pdf' }))
        }
        const { w, h } = this.page,
          rules = paperRules(this.papers, { w, h }, 0),
          pages = await this.images(engine, rules, into ? SCREEN_DPI : PRINT_DPI)
        if (into) {
          into.replaceChildren(...pages)
          return { W: w, H: h, count: this.total, from: 1, to: this.total }
        }
        let root = document.getElementById('print-root')
        if (!root) document.body.append((root = el('div', { id: 'print-root' })))
        root.replaceChildren(el('style', {}, rules.css), ...pages)
        window.addEventListener('afterprint', () => root.querySelector('.wp-print') && root.replaceChildren(), {
          once: true
        })
        return printRoot()
      })
    } catch (e) {
      console.error(e)
      services.logError?.(e, 'wordprint')
      if (this.tab.meta.word && !into && docState.tab === this.tab) {
        services.toast('ההדפסה של עמודי Word נכשלה, והמסמך מודפס מהעמודים של רושם.')
        return services.ui.printBook()
      }
      services.toast('ההדפסה של עמודי Word נכשלה. אפשר להדפיס בתבנית אחרת, או לשמור כקובץ Word ולהדפיס ממנו.')
    }
  }

  /** תמונה של כל עמוד שיודפס @param {PageEngine} engine @param {ReturnType<typeof paperRules>} rules @param {number} dpi */
  async images(engine, rules, dpi) {
    const only = pendingPages(this.total),
      out = []
    for (let i = 0; i < this.total; i++) {
      const paper = this.papers[i],
        // כמו בעמודי הספר: מנהל ההתקן מעגל את גובה הדף, והמילימטר האחרון נשאר לו
        page = el('div', { class: 'page wp-print', style: { width: paper.w + 'mm', height: paper.h - 1.5 + 'mm' } })
      rules.name(page, paper)
      out.push(page)
      if (only && !only.includes(i + 1)) continue
      const [r] = await engine.run([['draw', i, dpi / 72]])
      const canvas = el('canvas', { width: r.width, height: r.height })
      canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.pixels), r.width), 0, 0)
      const blob = await new Promise(done => canvas.toBlob(done)),
        img = el('img', { src: URL.createObjectURL(blob), alt: '' })
      await img.decode()
      page.append(img)
    }
    return out
  }
}
