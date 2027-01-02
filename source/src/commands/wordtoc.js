// @ts-check
// תוכן עניינים במסמך Word: הוספה, עדכון, אפשרויות והסרה. כמו ב־Word, השורות נכתבות במסמך ומתעדכנות לפי פקודה.
// מספרי העמודים הם של "עמודי Word" (ui/wordpages), גם כשהמסמך מוצג ברצף.
import { EditorState } from 'prosemirror-state'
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
import { captionNames, lineWidth, pageLabel, stylesOf, tocEntriesOf, tocSwitches } from '../word/wordmode/tocEntries.js'
import { findTocs, restOf, rowLook, takeApart, TOC_END, tocHead, tocXml, withInstr } from '../word/wordmode/tocRows.js'
import { nodeSig } from '../word/wordimport.js'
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
 * @param {(tab: any, doc: PMNode) => Promise<boolean>} work @param {string} [failed] ההודעה כשהיא נכשלה */
export async function guarded(work, failed = 'תוכן העניינים לא עודכן. המסמך נשאר כמו שהיה.') {
  const { tab, view } = docState
  if (!canWrite(view)) return false
  if (busy) return false
  busy = true
  try {
    return await work(tab, view.state.doc)
  } catch (e) {
    services.logError?.(e, 'wordtoc')
    services.toast(failed)
    return false
  } finally {
    busy = false
  }
}
let busy = false
/** הודעה, ודבר לא השתנה @param {string} text */
export function stop(text) {
  services.toast(text)
  return false
}
export const unchanged = (tab, doc) =>
  docState.tab === tab && docState.view.state.doc === doc && canWrite(docState.view)

/** פסקאות שנכתבו כ־XML, כצמתים של המסמך ועם המקור שלהן @param {any} io @param {string} root @param {string} xml */
export async function paragraphs(io, root, xml) {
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
export const withParts = (pkg, made) => ({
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

/** שורות תוכן העניינים: המספר של כל כותרת לפי המקום שלה @param {any} tab @param {PMNode} doc
 * @param {{ from: number, to: number, entries: Entry[], numbered: (e: Entry) => boolean, build: (pages: string[]) => string, done: string }} job
 * @param {{ io: any, root: string }} file */
function placeToc(tab, doc, { entries, numbered, ...job }, file) {
  const sections = sectionsXml(doc, tab),
    ids = entries.map(e => e.id)
  return place(
    tab,
    doc,
    {
      ...job,
      pages: entries.map(e => (numbered(e) ? '1' : '')),
      count: async (engine, next, meta, pkg) => {
        const numbers = await pagesOf(engine, next, meta, pkg, ids)
        return entries.map((e, i) => (numbered(e) ? pageLabel(numbers[i] || 1, sections[e.section] || '') : ''))
      }
    },
    file
  )
}

/**
 * מחליף את from–to בשורות חדשות. לפני שהמסמך משתנה נבדקים מספרי העמודים
 * pages – המספרים שמתחילים מהם; count – המספרים במסמך שכבר יש בו השורות; finish – מה שמשתנה יחד עם השורות: הוא מקבל את
 * העסקה, את הפסקאות החדשות ואת ההגדרות, ומחזיר את ההגדרות
 * @param {any} tab @param {PMNode} doc
 * @param {{ from: number, to: number, pages: string[], build: (pages: string[]) => string, done: string,
 *   count: (engine: PageEngine, next: PMNode, meta: any, pkg: any) => Promise<string[]>,
 *   shape?: (nodes: PMNode[]) => PMNode[], finish?: (tr: any, meta: any, pkg: any) => any }} job
 * @param {{ io: any, root: string }} file
 */
export async function place(tab, doc, { from, to, pages, build, count, shape, finish, done }, { io, root }) {
  const engine = new PageEngine()
  let /** @type {any} */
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
    made.nodes = shape ? shape(made.nodes) : closing(made.nodes, ended)
    pkg = withParts(tab.wordPkg, made)
    pkg.around = replaceAround(
      tab.wordPkg.around,
      old,
      made.nodes.map(n => n.attrs.id)
    )
  }
  /** המסמך עם השורות, בלי לשנות את מה שפתוח */
  const write = () => {
    const { tr } = EditorState.create({ doc })
    if (from < to || made.nodes.length) tr.replaceWith(from, to, made.nodes)
    const meta = withStyles(tab.meta, made)
    return { tr, meta: finish ? finish(tr, meta, pkg) : meta }
  }
  try {
    await put()
    if (pages.some(Boolean)) {
      await engine.start()
      for (let pass = 0; pass < PASSES; pass++) {
        const { tr, meta } = write(),
          labels = await count(engine, tr.doc, meta, pkg)
        if (labels.join('|') === pages.join('|')) break
        pages = labels
        await put()
      }
    }
  } finally {
    engine.stop()
  }
  if (!unchanged(tab, doc)) {
    services.toast('המסמך השתנה בזמן העדכון, ולכן דבר לא נכתב. אפשר לעדכן שוב.')
    return false
  }
  const { view } = docState,
    { tr: change, meta } = write(),
    { tr } = view.state
  for (const step of change.steps) tr.step(step)
  Object.assign(tab.wordPkg, pkg)
  tab.meta.styles.para = meta.styles.para
  if (meta.wnum) tab.meta.wnum = meta.wnum
  if (meta.word.sect !== tab.meta.word.sect) tab.meta.word.sect = meta.word.sect
  editorHooks.metaChanged({
    keepEditors: true,
    tr: tr.setMeta(SETTLED, true).setMeta(SECTION_EDIT, true)
  })
  view.focus()
  services.toast(done)
  return true
}

/** @param {any} tab */
export async function fileOf(tab) {
  const io = await reader(tab.wordPkg),
    root = /<w:document\b[^>]*>/.exec(await io.text('word/document.xml'))?.[0] || '<w:document>'
  return { io, root, styles: stylesOf(await io.text('word/styles.xml')) }
}
const mostlyHebrew = entries => entries.filter(e => /[֐-׿]/.test(e.text)).length * 2 >= entries.length
const markOf = e => e.mark || refBookmark(e.id)
/** טקסט שעומד בפסקה אחת עם תחילת השדה או סופו נכתב מהקובץ. אם שינו אותו כאן, השינוי היה אובד
 * @param {TocField} field @param {any} pkg @param {{ before: string, after: string }} beside מה שנכתב שוב מכל צד */
export function touched({ paras }, pkg, { before, after }) {
  const changed = ({ node }) => {
    const was = pkg.orig[node.attrs.id]
    return !!was && was[0] !== nodeSig(node)
  }
  return (
    (!!restOf({ before, after: '' }) && changed(paras[0])) ||
    (!!restOf({ before: '', after }) && changed(paras[paras.length - 1]))
  )
}
export const TOUCHED = 'באותה פסקה שבה השדה מתחיל או נגמר יש טקסט ששיניתם. שמרו את המסמך, פתחו אותו שוב ואז נסו שוב.'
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
    if (touched(toc, tab.wordPkg, { before: parts.before, after: parts.end ? '' : parts.after })) return stop(TOUCHED)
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
    return placeToc(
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

/** שורות חדשות לפני הפסקה שבה הסמן, כמו ב־Word
 * @param {string} code @param {TocOptions} options @param {{ none: string, done: string, title?: (rtl: boolean, styles: Map<string, any>) => string }} set */
const insertRows = (code, options, { none, done, title }) =>
  guarded(async (tab, doc) => {
    const { $from } = docState.view.state.selection,
      instr = changed(code, options),
      switches = /** @type {any} */ (tocSwitches(instr)),
      file = await fileOf(tab),
      entries = tocEntriesOf(doc, tab.meta, tab.wordPkg, file.styles, switches, findTocs(doc, tab.wordPkg))
    if (!entries.length) return stop(none)
    if (options.pages !== false && !source.ready()) return stop(NO_ENGINE)
    const rtl = mostlyHebrew(entries),
      at = $from.depth ? $from.before(1) : $from.pos,
      sections = sectionsXml(doc, tab),
      section = sections[entries.find(e => e.pos >= at)?.section ?? sections.length - 1] || '',
      look = rowLook(new Map(), file.styles, {
        width: lineWidth(section),
        rtl,
        leader: options.leader,
        figures: !!switches.c
      }),
      parts = { head: tocHead(instr), before: '', tail: '', after: '', end: true },
      heading = title?.(rtl, file.styles) || ''
    return placeToc(
      tab,
      doc,
      {
        from: at,
        to: at,
        entries,
        numbered: () => options.pages !== false,
        build: pages =>
          heading + tocXml(entries, pages, look, parts, { link: true, mark: markOf }) + `<w:p>${TOC_END}</w:p>`,
        done
      },
      file
    )
  })

/** @param {boolean} rtl @param {Map<string, any>} styles */
function tocTitle(rtl, styles) {
  const heading = [...styles].find(([, s]) => TITLE.test(s.name))?.[0],
    bidi = rtl ? '<w:bidi/>' : '',
    text = rtl ? 'תוכן העניינים' : 'Contents'
  return heading
    ? `<w:p><w:pPr><w:pStyle w:val="${heading}"/>${bidi}</w:pPr><w:r>${rtl ? '<w:rPr><w:rtl/></w:rPr>' : ''}<w:t>${text}</w:t></w:r></w:p>`
    : `<w:p><w:pPr><w:keepNext/>${bidi}<w:spacing w:after="120"/></w:pPr><w:r><w:rPr><w:b/><w:bCs/><w:sz w:val="28"/><w:szCs w:val="28"/>${rtl ? '<w:rtl/>' : ''}</w:rPr><w:t>${text}</w:t></w:r></w:p>`
}
/** תוכן עניינים חדש, או עדכון של הקיים @param {TocOptions} [options] */
export const insertWordToc = (options = {}) =>
  hasWordToc()
    ? updateWordToc(options)
    : insertRows(INSTR, options, {
        none: 'אין במסמך כותרות. סמנו את הכותרות בסגנון "כותרת", והן יופיעו בתוכן העניינים.',
        done: 'תוכן העניינים נוסף. אחרי שינויים במסמך מעדכנים אותו ב"עדכון".',
        title: tocTitle
      })

/** רשימה של הכיתובים בתווית אחת. כמו ב־Word, בלי כותרת מעליה @param {string} name הסדרה (SEQ) @param {TocOptions} [options] */
export const insertWordFigures = (name, options = {}) =>
  insertRows(` TOC \\h \\z \\c "${name}" `, options, {
    none: 'אין במסמך כיתובים לרשימה הזו.',
    done: 'הרשימה נוספת. אחרי שינויים במסמך מעדכנים אותה: הסמן ברשימה, ו"רשימת איורים".'
  })
/** רשימת האיורים שבה הסמן, או null */
export function figuresHere() {
  const { doc, selection } = docState.view.state
  return (
    findTocs(doc, docState.tab.wordPkg).find(
      t => tocSwitches(t.instr)?.c && selection.from >= t.from && selection.from <= t.to
    ) || null
  )
}
/** הסדרות שיש להן כיתובים במסמך, לפי הסדר */
export const figureNames = () => captionNames(docState.view.state.doc, docState.tab.wordPkg)

export const removeWordToc = () =>
  guarded(async (tab, doc) => {
    const toc = current()
    if (!toc) return stop('אין במסמך תוכן עניינים.')
    const file = await fileOf(tab),
      parts = takeApart(toc, file.root, file.styles)
    if (!parts) return stop(NOT_HERE)
    if (touched(toc, tab.wordPkg, parts)) return stop(TOUCHED)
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
  const toc = figuresHere() || current(),
    sw = toc && tocSwitches(toc.instr),
    leader = toc && /<w:tab\b(?=[^>]*w:val="(?:right|end)")[^>]*w:leader="(\w+)"/.exec(toc.xmls.join(''))?.[1]
  return { exists: !!toc, depth: sw?.o?.[1] || 3, pages: !sw?.n, leader: leader || 'dot' }
}
