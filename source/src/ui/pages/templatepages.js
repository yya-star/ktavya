// @ts-check
// הדפסה לפי תבנית שנבחרה בחלונית ההדפסה. העמודים נבנים מעותק של החיבור (במסמך Word – מאותו עותק של תצוגת העימוד), ולכן
// התבנית של החיבור, המסמך והקובץ לא משתנים: הבחירה היא להדפסה הזאת
import { docState } from '../../ctx/doc.js'
import { clone, el } from '../../util.js'
import { basicChosen } from '../../doc/lastlines.js'
import { MINE } from '../../doc/mylayout.js'
import { numberBook } from '../../layout/decor/book.js'
import { layoutDocument } from '../../layout/layout.js'
import { pinPages } from '../../layout/pagecss.js'
import { printedDisplay } from '../../editor/track/display.js'
import { currentTemplateKey, recordLook, templateChoices, useLayoutRecord } from '../dialogs/mylayouts.js'
import { applyTemplate } from '../dialogs/settemplate.js'
import { alignBookPages, bookAlignBody } from './bookalign.js'
import { drawAll } from './linepages.js'
import { printBook } from './printbook.js'
import { BASIC_TPL, BASIC_TPL_NAME, PRINT_TPL, PRINT_TPL_NAME, plBasic, printLayoutOn } from './printlayout.js'
import { printsWord, usesWritingPages, wordLayoutKey } from './printmode.js'
import { wordPagesOn } from '../wordpages/index.js'
import { WORD_TPL, WORD_TPL_NAME, wordPaneOffered } from '../wordpages/pane.js'
import { WordPrint } from '../wordpages/print.js'

/** מה שיודפס בלי לבחור דבר @param {any} [meta] @returns {string} */
export const currentPrintKey = (meta = docState.meta) =>
  wordLayoutKey() ||
  (printsWord()
    ? WORD_TPL
    : meta.word || usesWritingPages(meta)
      ? PRINT_TPL
      : plBasic(meta)
        ? BASIC_TPL
        : currentTemplateKey(meta))

/** רשימת הבחירה: התבניות הקיימות בלבד @param {string} value @param {(key: string) => void} change */
export function templateSelect(value, change) {
  const meta = docState.meta,
    { builtin, mine } = templateChoices(),
    option = ([key, name]) => el('option', { value: key }, name),
    // בחיבור בעימוד תורני דפי הכתיבה אינם בנויים כפריסת הדפסה
    pages = meta.word ? !wordPagesOn() : printLayoutOn(meta) || currentPrintKey(meta) === PRINT_TPL,
    word = wordPaneOffered(meta) || wordPagesOn()
  const select = /** @type {HTMLSelectElement} */ (
    el(
      'select',
      { class: 'rsel print-template' },
      ...[
        ...(word ? [[WORD_TPL, WORD_TPL_NAME]] : []),
        ...(pages ? [[PRINT_TPL, PRINT_TPL_NAME]] : []),
        [BASIC_TPL, BASIC_TPL_NAME],
        ...builtin
      ].map(option),
      mine.length ? el('optgroup', { label: 'התבניות שלי' }, ...mine.map(option)) : null
    )
  )
  select.value = value
  select.addEventListener('change', () => change(select.value))
  return select
}

/** העותק לעימוד @param {any} tab @param {import('prosemirror-model').Node} source @param {string} key */
async function copyFor(tab, source, key) {
  const basic = key === BASIC_TPL,
    own = key.startsWith(MINE)
  let doc = source,
    meta,
    lacks = []
  if (tab.meta.word) {
    const [{ LayoutCopy }, { lackList }] = await Promise.all([
      import('../../word/wordlayout/copy.js'),
      import('../../word/wordlayout/lacks.js')
    ])
    const made = await new LayoutCopy().make({
      doc,
      meta: tab.meta,
      wordPkg: tab.wordPkg,
      template: basic || own ? 'regular' : key
    })
    ;({ doc, meta } = made)
    lacks = await lackList(source, tab.wordPkg, made.left)
  } else meta = clone(tab.meta)
  if (basic) {
    meta.settings.printLayout = true
    basicChosen(meta)
  } else if (own || !tab.meta.word) {
    if (!applyTemplate(meta, doc, key, useLayoutRecord)) throw new Error('התבנית לא נמצאה.')
    if (own) doc = recordLook(doc, key)
  }
  return { doc, meta, lacks }
}

/** מה שמודפס עכשיו אינו דפי הכתיבה ואינו עימוד הספר שבחלונית, ולכן בונים לו עמודים @param {string} key */
export const needsPages = key => key === WORD_TPL || key === wordLayoutKey()

/** @param {string} key */
export const pagesBy = key => (key === WORD_TPL ? new WordPrint() : new TemplatePages(key))

export class TemplatePages {
  /** @param {string} key */
  constructor(key) {
    this.key = key
    this.tab = docState.tab
    this.measure = el('div')
    this.wrap = el('div')
    this.host = el('div', { class: 'wl-measure', 'aria-hidden': 'true' }, this.measure, this.wrap)
    /** @type {any} ההגדרות של העותק */
    this.meta = null
    /** הגרסה של החיבור שהעמודים נבנו ממנה @type {any} */
    this.revision = null
    /** @type {any} */
    this.state = { running: false, result: null, laidDoc: null, partial: false }
    /** מה שבמסמך ה־Word ולא יוצא במלואו בתבנית @type {string[]} */
    this.lacks = []
  }

  get total() {
    return this.state.result?.pages.length || 0
  }

  get page() {
    return this.meta?.layout.page || this.tab.meta.layout.page
  }

  /** מעמד, אם החיבור השתנה מאז הפעם הקודמת */
  async run() {
    const { tab, state } = this,
      source = docState.view.state.doc
    if (state.result && state.laidDoc === source && this.revision === tab.revision) return
    state.running = true
    state.result = null
    document.body.append(this.host)
    try {
      const { revision } = tab,
        { doc, meta, lacks } = await copyFor(tab, source, this.key),
        output = el('div'),
        r = await layoutDocument(doc, meta, this.measure, output)
      drawAll(r)
      // מנוע השורות מיישר בעצמו
      if (r.engine !== 'lines' && bookAlignBody(meta)) {
        this.measure.append(output)
        alignBookPages(output, meta)
        numberBook(r, doc, meta, this.measure)
        output.remove()
      }
      this.wrap.replaceChildren(...output.childNodes)
      pinPages(/** @type {HTMLElement[]} */ ([...this.wrap.children]))
      Object.assign(this, { meta, lacks, revision })
      state.laidDoc = source
      state.result = r
    } finally {
      state.running = false
      this.host.remove()
      this.measure.replaceChildren()
    }
  }

  ready() {
    return printedDisplay(() => this.run())
  }

  /** @param {any} [opts] כמו בהדפסת הספר (printbook.js) */
  print(opts = {}) {
    return printedDisplay(async () => {
      await this.run()
      // מידות של מה שבתחתית העמוד נקראות מהעמוד כשהוא בתוך הדף
      document.body.append(this.host)
      try {
        return await printBook(this.state, this.wrap, () => this.run(), {
          ...opts,
          page: () => this.page,
          exact: !!this.tab.meta.word
        })
      } finally {
        this.host.remove()
      }
    })
  }

  /** העמוד שבו עומד הסמן, מ־0 */
  currentPage() {
    const { $from } = docState.view.state.selection,
      id = $from.depth ? $from.node(1).attrs.id : null,
      own = $from.parent.attrs.id,
      at = $from.parentOffset,
      pages = this.state.result?.els || []
    const has = (page, test) => [...page.querySelectorAll('[data-bid],[data-flow-id]')].some(test)
    const exact = pages.findIndex(page =>
      has(page, n => own && n.dataset.flowId === own && +n.dataset.from <= at && at < +n.dataset.to)
    )
    if (exact >= 0) return exact
    return Math.max(
      0,
      pages.findIndex(page => has(page, n => [own, id].some(x => x && (n.dataset.bid === x || n.dataset.flowId === x))))
    )
  }
}
