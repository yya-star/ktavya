// @ts-check
// תוכן עניינים במסמך Word: הוספה, עדכון, אפשרויות והסרה. כמו ב־Word, השורות נכתבות במסמך ומתעדכנות לפי פקודה.
// מספרי העמודים הם של "עמודי Word" (ui/wordpages), גם כשהמסמך מוצג ברצף.
import { Fragment, Slice } from 'prosemirror-model'
import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { services } from '../ctx/services.js'
import { refBookmark } from '../doc/targets.js'
import { SETTLED } from '../editor/track/record.js'
import { shownDoc } from '../editor/track/display.js'
import { PageEngine, source } from '../ui/wordpages/engine.js'
import { Places } from '../ui/wordpages/places.js'
import { readBody, reader } from '../word/wordmode/headParts.js'
import { replaceAround } from '../word/wordmode/around.js'
import { SECTION_EDIT, sectionValue, sectionsOf } from '../word/wordmode/sectionList.js'
import { withoutChange } from '../word/wordmode/sections.js'
import { lineWidth, pageLabel, stylesOf, tocEntriesOf, tocSwitches } from '../word/wordmode/tocEntries.js'
import { findTocs, restOf, rowLook, takeApart, TOC_END, tocHead, tocXml, withInstr } from '../word/wordmode/tocRows.js'
import { wordPackage } from '../word/wordmode/view.js'
import { writeWordDocx } from '../word/wordmode/write.js'
import { canWrite } from './transaction.js'

/** @typedef {import('prosemirror-model').Node} PMNode */
/** @typedef {import('../word/wordmode/tocEntries.js').Entry} Entry */
/** @typedef {import('../word/wordmode/tocRows.js').TocField} TocField */
/** depth – עד איזו רמה; pages – עם מספרי עמודים; leader – המילוי שלפני המספר @typedef {{ depth?: number, pages?: boolean, leader?: string }} TocOptions */

const INSTR = ' TOC \\o "1-3" \\h \\z \\u ',
  TITLE = /^(?:toc heading|toa heading)$/,
  PASSES = 3 // תוכן העניינים עצמו דוחף את העמודים שאחריו, ולכן המספרים נבדקים שוב

/** @param {number} [pos] */
function current(pos) {
  const { doc, selection } = docState.view.state,
    list = findTocs(doc, docState.tab.wordPkg),
    at = pos ?? selection.from
  return list.find(t => at >= t.from && at <= t.to) || list.find(t => !/\\[ac]\s/.test(t.instr)) || null
}
export const hasWordToc = () => !!docState.view && !!current()

/** הפעולה נמשכת רגע. אם כתבו בינתיים, היא לא חלה על מסמך אחר ממה שנקרא
 * @param {(tab: any, doc: PMNode) => Promise<boolean>} work */
async function guarded(work) {
  const { tab, view } = docState
  if (!canWrite(view)) return false
  if (busy) return false
  busy = true
  try {
    return await work(tab, view.state.doc)
  } catch (e) {
    services.logError?.(e, 'wordtoc')
    services.toast('תוכן העניינים לא עודכן. המסמך נשאר כמו שהיה.')
    return false
  } finally {
    busy = false
  }
}
let busy = false
/** הודעה, ודבר לא השתנה @param {string} text */
function stop(text) {
  services.toast(text)
  return false
}
const unchanged = (tab, doc) => docState.tab === tab && docState.view.state.doc === doc && canWrite(docState.view)

/** פסקאות שנכתבו כ־XML, כצמתים של המסמך ועם המקור שלהן @param {any} io @param {string} root @param {string} xml */
async function paragraphs(io, root, xml) {
  const { bytes, result } = await readBody(io, root.slice('<w:document'.length, -1), xml),
    { orig, parted, objects } = wordPackage(bytes, result.word)
  return {
    nodes: result.doc.children,
    orig,
    parted,
    objects,
    styles: result.word.styles,
    styleNum: result.word.styleNum
  }
}
/** מאפייני המקטעים לפי הסדר @param {PMNode} doc @param {any} tab */
const sectionsXml = (doc, { wordPkg, meta }) => sectionsOf(doc, wordPkg, meta).map(s => withoutChange(s.xml))
/** סוף המקטע שבפסקאות שמוחלפות, כמו שהוא במסמך עכשיו @param {PMNode} doc @param {any} tab @param {number} from @param {number} to */
const endIn = (doc, { wordPkg, meta }, from, to) =>
  sectionsOf(doc, wordPkg, meta)
    .filter(s => s.node && s.pos >= from && s.pos < to)
    .at(-1)
/** הפסקה האחרונה סוגרת את המקטע. הוא נשאר אותו מקטע, ולכן הכותרות שלו ושל הבאים אחריו לא משתנות
 * @param {PMNode[]} nodes @param {ReturnType<typeof endIn>} section */
function closing(nodes, section) {
  const last = section && nodes.at(-1)
  return last
    ? [...nodes.slice(0, -1), last.type.create({ ...last.attrs, sect: sectionValue(section) }, last.content)]
    : nodes
}
/** @param {any} pkg @param {any} made */
const withParts = (pkg, made) => ({
  ...pkg,
  orig: { ...pkg.orig, ...made.orig },
  parted: { ...pkg.parted, ...made.parted },
  objects: { ...pkg.objects, ...made.objects }
})
/** @param {any} meta @param {any} made */
function withStyles(meta, made) {
  const para = { ...meta.styles.para }
  for (const [key, style] of Object.entries(made.styles)) para[key] ||= style
  const wnum = meta.wnum && { ...meta.wnum, styleNum: { ...made.styleNum, ...meta.wnum.styleNum } }
  return { ...meta, styles: { ...meta.styles, para }, ...(wnum ? { wnum } : {}) }
}

/** המספר שכתוב על העמוד של כל כותרת @param {PageEngine} engine @param {PMNode} doc @param {any} meta @param {any} pkg
 * @param {string[]} ids */
async function pagesOf(engine, doc, meta, pkg, ids) {
  const shown = shownDoc(doc),
    { bytes } = await writeWordDocx(shown, meta, pkg, { quick: true }),
    sizes = await engine.show(bytes),
    [paras] = await engine.run([['paragraphs']]),
    places = new Places(doc, paras),
    /** @type {Map<string, number>} */
    at = new Map()
  doc.descendants((node, pos) => {
    if (node.isTextblock) at.set(node.attrs.id, pos + 1)
    return !node.isTextblock && !node.isLeaf
  })
  const spots = ids.map(id => places.toPages(/** @type {number} */ (at.get(id)))),
    found = await engine.run(spots.map(s => ['caret', s?.path || [0], s?.off || 0, 0]))
  return found.map(c => (c ? sizes[3 * c[0] + 2] : 0))
}

/**
 * מחליף את from–to בשורות חדשות. לפני שהמסמך משתנה נבדקים מספרי העמודים
 * @param {any} tab @param {PMNode} doc
 * @param {{ from: number, to: number, entries: Entry[], numbered: (e: Entry) => boolean, build: (pages: string[]) => string, done: string }} job
 * @param {{ io: any, root: string }} file
 */
async function place(tab, doc, { from, to, entries, numbered, build, done }, { io, root }) {
  const sections = sectionsXml(doc, tab),
    engine = new PageEngine()
  /** @type {string[]} */
  let pages = entries.map(e => (numbered(e) ? '1' : '')),
    /** @type {any} */
    made = null,
    /** @type {any} */
    pkg = null
  const ended = endIn(doc, tab, from, to),
    old = new Set()
  doc.nodesBetween(from, to, node => {
    if (node.attrs.id) old.add(node.attrs.id)
  })
  const put = async () => {
    made = await paragraphs(io, root, build(pages))
    made.nodes = closing(made.nodes, ended)
    pkg = withParts(tab.wordPkg, made)
    pkg.around = replaceAround(
      tab.wordPkg.around,
      old,
      made.nodes.map(n => n.attrs.id)
    )
  }
  try {
    await put()
    if (pages.some(Boolean)) {
      await engine.start()
      for (let pass = 0; pass < PASSES; pass++) {
        const next = doc.replace(from, to, new Slice(Fragment.from(made.nodes), 0, 0))
        const numbers = await pagesOf(
            engine,
            next,
            withStyles(tab.meta, made),
            pkg,
            entries.map(e => e.id)
          ),
          labels = entries.map((e, i) => (numbered(e) ? pageLabel(numbers[i] || 1, sections[e.section] || '') : ''))
        if (labels.join('|') === pages.join('|')) break
        pages = labels
        await put()
      }
    }
  } finally {
    engine.stop()
  }
  if (!unchanged(tab, doc)) {
    services.toast('המסמך השתנה בזמן העדכון, ולכן תוכן העניינים לא עודכן. אפשר לעדכן שוב.')
    return false
  }
  const { view } = docState,
    meta = withStyles(tab.meta, made)
  Object.assign(tab.wordPkg, pkg)
  tab.meta.styles.para = meta.styles.para
  if (meta.wnum) tab.meta.wnum = meta.wnum
  editorHooks.metaChanged({
    keepEditors: true,
    tr: view.state.tr.replaceWith(from, to, made.nodes).setMeta(SETTLED, true).setMeta(SECTION_EDIT, true)
  })
  view.focus()
  services.toast(done)
  return true
}

/** @param {any} tab */
async function fileOf(tab) {
  const io = await reader(tab.wordPkg),
    root = /<w:document\b[^>]*>/.exec(await io.text('word/document.xml'))?.[0] || '<w:document>'
  return { io, root, styles: stylesOf(await io.text('word/styles.xml')) }
}
const mostlyHebrew = entries => entries.filter(e => /[֐-׿]/.test(e.text)).length * 2 >= entries.length
const markOf = e => e.mark || refBookmark(e.id)
const NOT_HERE = 'תוכן העניינים הזה בנוי בצורה שרושם אינו מעדכן. אפשר לעדכן אותו ב־Word, והוא נשמר כמו שהוא.'
const NO_ENGINE = 'מספרי העמודים של תוכן העניינים מחושבים רק כשהמסמך פתוח בתוכנה.'

/** @param {string} instr @param {TocOptions} options */
function changed(instr, { depth, pages }) {
  let code = instr
  if (depth) {
    const levels = `\\o "1-${depth}"`
    code = /\\o\b/.test(code)
      ? code.replace(/\\o(?:\s*"[^"]*")?/, () => levels)
      : code.replace(/TOC/i, m => m + ' ' + levels)
  }
  if (pages != null) code = code.replace(/\s*\\n(?:\s*"[^"]*")?(?=\s|$)/, '')
  return pages === false ? code.trimEnd() + ' \\n ' : code
}

/** @param {TocOptions & { pos?: number }} [options] */
export const updateWordToc = (options = {}) =>
  guarded(async (tab, doc) => {
    const toc = current(options.pos)
    if (!toc) return stop('אין במסמך תוכן עניינים.')
    const instr = changed(toc.instr, options),
      switches = tocSwitches(instr),
      file = await fileOf(tab),
      parts = takeApart(toc, file.root, file.styles)
    if (!parts || !switches) return stop(NOT_HERE)
    const entries = tocEntriesOf(doc, tab.meta, tab.wordPkg, file.styles, switches, findTocs(doc, tab.wordPkg))
    if (!entries.length)
      return stop(switches.c ? 'אין במסמך כיתובים לרשימה הזו.' : 'אין במסמך כותרות, ולכן תוכן העניינים לא עודכן.')
    const numbered = e => !switches.n || e.level < switches.n[0] || e.level > switches.n[1]
    if (entries.some(numbered) && !source.ready()) return stop(NO_ENGINE)
    const own = { ...parts, head: instr === toc.instr ? parts.head : withInstr(parts.head, instr) },
      look = rowLook(parts.looks, file.styles, {
        width: lineWidth(sectionsXml(doc, tab)[entries[0].section] || ''),
        rtl: mostlyHebrew(entries),
        leader: options.leader,
        figures: !!switches.c
      }),
      to = parts.end ? doc.resolve(toc.to).nodeBefore?.nodeSize || 0 : 0
    return place(
      tab,
      doc,
      {
        from: toc.from,
        to: toc.to - to,
        entries,
        numbered,
        build: pages => tocXml(entries, pages, look, own, { link: switches.h, mark: markOf }),
        done: 'תוכן העניינים עודכן.'
      },
      file
    )
  })

/** תוכן עניינים חדש לפני הפסקה שבה הסמן, כמו ב־Word @param {TocOptions} [options] */
export const insertWordToc = (options = {}) =>
  hasWordToc()
    ? updateWordToc(options)
    : guarded(async (tab, doc) => {
        const { $from } = docState.view.state.selection,
          instr = changed(INSTR, options),
          switches = /** @type {any} */ (tocSwitches(instr)),
          file = await fileOf(tab),
          entries = tocEntriesOf(doc, tab.meta, tab.wordPkg, file.styles, switches)
        if (!entries.length) return stop('אין במסמך כותרות. סמנו את הכותרות בסגנון "כותרת", והן יופיעו בתוכן העניינים.')
        if (options.pages !== false && !source.ready()) return stop(NO_ENGINE)
        const rtl = mostlyHebrew(entries),
          at = $from.depth ? $from.before(1) : $from.pos,
          sections = sectionsXml(doc, tab),
          section = sections[entries.find(e => e.pos >= at)?.section ?? sections.length - 1] || '',
          look = rowLook(new Map(), file.styles, { width: lineWidth(section), rtl, leader: options.leader }),
          heading = [...file.styles].find(([, s]) => TITLE.test(s.name))?.[0],
          bidi = rtl ? '<w:bidi/>' : '',
          title = heading
            ? `<w:p><w:pPr><w:pStyle w:val="${heading}"/>${bidi}</w:pPr><w:r>${rtl ? '<w:rPr><w:rtl/></w:rPr>' : ''}<w:t>${rtl ? 'תוכן העניינים' : 'Contents'}</w:t></w:r></w:p>`
            : `<w:p><w:pPr><w:keepNext/>${bidi}<w:spacing w:after="120"/></w:pPr><w:r><w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/>${rtl ? '<w:rtl/>' : ''}</w:rPr><w:t>${rtl ? 'תוכן העניינים' : 'Contents'}</w:t></w:r></w:p>`,
          parts = { head: tocHead(instr), before: '', tail: '', after: '', end: true }
        return place(
          tab,
          doc,
          {
            from: at,
            to: at,
            entries,
            numbered: () => options.pages !== false,
            build: pages =>
              title + tocXml(entries, pages, look, parts, { link: true, mark: markOf }) + `<w:p>${TOC_END}</w:p>`,
            done: 'תוכן העניינים נוסף. אחרי שינויים במסמך מעדכנים אותו ב"עדכון".'
          },
          file
        )
      })

export const removeWordToc = () =>
  guarded(async (tab, doc) => {
    const toc = current()
    if (!toc) return stop('אין במסמך תוכן עניינים.')
    const file = await fileOf(tab),
      parts = takeApart(toc, file.root, file.styles)
    if (!parts) return stop(NOT_HERE)
    const ended = endIn(doc, tab, toc.from, toc.to),
      rest = restOf(parts) || (ended ? '<w:p></w:p>' : ''),
      made = rest ? await paragraphs(file.io, file.root, rest) : null,
      title = doc.resolve(toc.from).nodeBefore,
      name = title?.isTextblock ? file.styles.get(tab.meta.styles.para[title.attrs.style]?.word)?.name || '' : '',
      from = toc.from - (title && (TITLE.test(name) || title.textContent === 'תוכן העניינים') ? title.nodeSize : 0)
    if (!unchanged(tab, doc)) return false
    const { view } = docState,
      { tr } = view.state
    if (made) {
      Object.assign(tab.wordPkg, withParts(tab.wordPkg, made))
      tr.replaceWith(from, toc.to, closing(made.nodes, ended))
    } else if (from === 0 && toc.to === doc.content.size)
      tr.replaceWith(from, toc.to, doc.type.schema.nodes.paragraph.create())
    else tr.delete(from, toc.to)
    view.dispatch(tr.setMeta(SETTLED, true).setMeta(SECTION_EDIT, true).scrollIntoView())
    view.focus()
    return true
  })

/** מה שנקבע עכשיו בתוכן העניינים, לחלון האפשרויות @returns {Required<TocOptions> & { exists: boolean }} */
export function wordTocOptions() {
  const toc = current(),
    sw = toc && tocSwitches(toc.instr),
    leader = toc && /<w:tab\b(?=[^>]*w:val="(?:right|end)")[^>]*w:leader="(\w+)"/.exec(toc.xmls.join(''))?.[1]
  return { exists: !!toc, depth: sw?.o?.[1] || 3, pages: !sw?.n, leader: leader || 'dot' }
}
