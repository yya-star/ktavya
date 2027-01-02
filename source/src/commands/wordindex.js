// @ts-check
// מפתח עניינים במסמך Word: הוספה, עדכון, אפשרויות והסרה. כמו ב־Word, השורות הן פסקאות בתוך שדה INDEX, והן מתעדכנות לפי
// פקודה. הטורים של המפתח הם של מקטע רציף משלו, ומספרי העמודים הם של "עמודי Word".
import { docState } from '../ctx/doc.js'
import { editorHooks } from '../ctx/editor.js'
import { services } from '../ctx/services.js'
import { SETTLED } from '../editor/track/record.js'
import { zipParts } from '../io/docx/parts.js'
import { source } from '../ui/wordpages/engine.js'
import { shownDoc } from '../editor/track/display.js'
import { newId } from '../util.js'
import {
  INDEX,
  indexLevel,
  indexLook,
  indexRows,
  indexSwitches,
  mostlyHebrew,
  readMarks
} from '../word/wordmode/indexEntries.js'
import { engineParas, spotsOfMarks } from '../word/wordmode/indexPlaces.js'
import { SECTION_EDIT, loadLast, sectionAtPos, sectionValue, sectionsOf } from '../word/wordmode/sectionList.js'
import { columnsOf, withColumns, withNumbers, withoutChange, withStart } from '../word/wordmode/sections.js'
import { pageLabel } from '../word/wordmode/tocEntries.js'
import { findTocs, restOf, takeApart, TOC_END, tocHead, withInstr } from '../word/wordmode/tocRows.js'
import { writeWordDocx } from '../word/wordmode/write.js'
import { fileOf, guarded, paragraphs, place, stop, TOUCHED, touched, unchanged, withParts } from './wordtoc.js'

/** @typedef {import('prosemirror-model').Node} PMNode */
/** @typedef {import('../word/wordmode/sectionList.js').WordSection} WordSection */
/** @typedef {import('../word/wordmode/tocRows.js').TocField} TocField */
/** @typedef {{ cols: number, letters: boolean, runin: boolean }} IndexOptions */

const KIND = { code: INDEX, level: indexLevel },
  FAILED = 'מפתח העניינים לא נכתב. המסמך נשאר כמו שהיה.',
  NOT_HERE = 'המפתח הזה בנוי בצורה שרושם אינו מעדכן. אפשר לעדכן אותו ב־Word, והוא נשמר כמו שהוא.',
  RANGES = 'במסמך יש ערך שמסומן על טווח של עמודים, ואת זה רושם אינו מחשב. אפשר לעדכן את המפתח ב־Word.',
  NO_MARKS = 'אין במסמך ערכים מסומנים. מסמנים אותם ב"סימון ערך למפתח", והמפתח נבנה מהם.',
  NO_ENGINE = 'מספרי העמודים של המפתח מחושבים רק כשהמסמך פתוח בתוכנה.',
  EMPTY = '<w:sectPr></w:sectPr>'

/** המפתח שבו הסמן, ואם אינו במפתח – הראשון @returns {TocField | null} */
function current() {
  const { doc, selection } = docState.view.state,
    list = findTocs(doc, docState.tab.wordPkg, INDEX)
  return list.find(t => selection.from >= t.from && selection.from <= t.to) || list[0] || null
}

/** המקטעים שנגמרים בתוך השדה @param {WordSection[]} list @param {TocField} field */
const endsIn = (list, field) => list.filter(s => s.node && s.pos >= field.from && s.pos < field.to)

/** מה שנקבע עכשיו במפתח, לחלון האפשרויות @returns {IndexOptions & { exists: boolean }} */
export function wordIndexOptions() {
  const field = current(),
    switches = field && indexSwitches(field.instr),
    { doc, selection } = docState.view.state,
    list = sectionsOf(doc, docState.tab.wordPkg, docState.meta),
    own = field && endsIn(list, field).at(-1),
    here = list[sectionAtPos(list, field ? field.to - 1 : selection.from)]
  return {
    exists: !!field,
    cols: field ? columnsOf((own || here).xml || EMPTY).n : 2,
    letters: switches?.heading != null,
    runin: !!switches?.runin
  }
}

/** @param {string} instr @param {Partial<IndexOptions>} options */
function changed(instr, { cols, letters, runin }) {
  let code = instr.trimEnd()
  const without = name => (code = code.replace(new RegExp(`\\s*\\\\${name}(?:\\s*"[^"]*"|(?=\\s|$))`, 'i'), ''))
  if (letters != null) {
    without('h')
    if (letters) code += ' \\h "A"'
  }
  if (runin != null) {
    without('r')
    if (runin) code += ' \\r'
  }
  if (cols != null) {
    without('c')
    code += ` \\c "${cols}"`
  }
  return code + ' '
}

/** הסימונים שבמסמך, כמו שהוא נכתב עכשיו @param {Uint8Array} bytes @param {string} type איזה מפתח (המתג ‎\f) */
async function marksIn(bytes, type) {
  const io = zipParts(/** @type {ArrayBuffer} */ (bytes.slice().buffer)),
    text = async name => {
      const part = io.names().includes(name) && (await io(name, true))
      return part ? new TextDecoder().decode(part) : ''
    },
    { marks, paras } = readMarks(await text('word/document.xml'), {
      foot: await text('word/footnotes.xml'),
      end: await text('word/endnotes.xml')
    })
  return { marks: marks.filter(m => m.type === type), paras }
}

/**
 * השורות והמקטע שלהן. שדה קיים: הפסקה של תחילתו והפסקה של סופו נשארות, כשהן לא שורות בעצמן
 * @param {any} tab @param {PMNode} doc @param {any} file @param {string} instr
 * @param {{ from: number, to: number, head: string, tail: string, looks?: Map<number, any>, ownTail?: boolean,
 *   columns: number, keep: WordSection | undefined, finish?: (tr: any, pkg: any) => void, done: string }} job
 * head, tail – מה שנכתב לפני השורה הראשונה ואחרי האחרונה; ownTail – בפסקה משלו; columns – מקטע חדש למפתח, 0 – בלי;
 * keep – המקטע שנגמר בשורה האחרונה
 */
async function write(tab, doc, file, instr, job) {
  const switches = indexSwitches(instr)
  if (!switches) return stop(NOT_HERE)
  const bytesOf = async (next, meta, pkg) => (await writeWordDocx(shownDoc(next), meta, pkg, { quick: true })).bytes,
    { marks } = await marksIn(await bytesOf(doc, tab.meta, tab.wordPkg), switches.type)
  if (!marks.length) return stop(NO_MARKS)
  if (marks.some(m => m.range)) return stop(RANGES)
  if (marks.some(m => !m.see) && !source.ready()) return stop(NO_ENGINE)
  const rtl = mostlyHebrew(marks.map(m => m.names[0])),
    look = indexLook(job.looks || new Map(), file.styles, rtl),
    { from, to, head, tail, ownTail, columns, keep } = job,
    list = sectionsOf(doc, tab.wordPkg, tab.meta),
    around = list[sectionAtPos(list, from)],
    xml = around.xml || EMPTY,
    /** המספור ממשיך גם כשהמקטע שחולק התחיל במספר משלו */
    going = own => withStart(withNumbers(own, { start: null }), 'continuous')
  return place(
    tab,
    doc,
    {
      from,
      to,
      pages: marks.map(m => (m.see ? '' : '1')),
      build: pages => {
        const rows = indexRows(marks, pages, switches, look),
          alone = (/** @type {string} */ xml) => `<w:p>${xml}</w:p>`
        // במקטע משלו, כמו ב־Word: פסקה שסוגרת את המקטע שלפניו, השורות, ופסקה שסוגרת את המקטע שלו
        if (columns)
          return alone(head) + rows.map(r => alone(r.ppr + r.body)).join('') + alone('') + (tail ? alone(tail) : '')
        const last = ownTail ? '' : tail
        return (
          rows.map((r, i) => alone(r.ppr + (i ? '' : head) + r.body + (i < rows.length - 1 ? '' : last))).join('') +
          (ownTail ? alone(tail) : '')
        )
      },
      shape: nodes => {
        const ending = (at, value) =>
          nodes.map((n, i) => (i === at ? n.type.create({ ...n.attrs, sect: value }, n.content) : n))
        if (keep) return ending(nodes.length - 1, sectionValue(keep))
        if (!columns) return nodes
        nodes = ending(0, sectionValue({ ...around, xml: withoutChange(xml) }))
        const last = nodes.length - (tail ? 2 : 1)
        return ending(last, sectionValue({ ...around, xml: going(withColumns(withoutChange(xml), { n: columns })) }))
      },
      finish: (tr, meta, pkg) => {
        job.finish?.(tr, pkg)
        if (!columns) return meta
        const value = sectionValue({ ...around, xml: going(xml) })
        if (!around.node) return { ...meta, word: { ...meta.word, sect: value } }
        tr.setNodeAttribute(tr.mapping.map(around.pos), 'sect', value)
        return meta
      },
      count: async (engine, next, meta, pkg) => {
        const bytes = await bytesOf(next, meta, pkg),
          now = await marksIn(bytes, switches.type),
          sizes = await engine.show(bytes),
          [paras] = await engine.run([['paragraphs']]),
          spots = spotsOfMarks(now, engineParas(paras)),
          found = await engine.run(spots.map(s => ['caret', s.path, s.off, 0]))
        return now.marks.map((m, i) => (m.see ? '' : pageLabel(found[i] ? sizes[3 * found[i][0] + 2] : 1, m.section)))
      },
      done: job.done
    },
    file
  )
}

/** מפתח חדש לפני הפסקה שבה הסמן @param {IndexOptions} options */
export const insertWordIndex = options =>
  guarded(async (tab, doc) => {
    await loadLast(tab.wordPkg)
    const { $from } = docState.view.state.selection,
      at = $from.depth ? $from.before(1) : $from.pos,
      list = sectionsOf(doc, tab.wordPkg, tab.meta),
      same = columnsOf(list[sectionAtPos(list, at)].xml || EMPTY).n === options.cols,
      instr = changed(' INDEX', {
        letters: options.letters || undefined,
        runin: options.runin || undefined,
        cols: same ? undefined : options.cols
      }),
      file = await fileOf(tab)
    return write(tab, doc, file, instr, {
      from: at,
      to: at,
      head: tocHead(instr),
      tail: TOC_END,
      ownTail: true,
      columns: same ? 0 : options.cols,
      keep: undefined,
      done: 'המפתח נוסף. אחרי שינויים במסמך מעדכנים אותו ב"מפתח עניינים".'
    })
  }, FAILED)

/** @param {Partial<IndexOptions>} [options] רק מה ששונה */
export const updateWordIndex = (options = {}) =>
  guarded(async (tab, doc) => {
    const field = current()
    if (!field) return stop('אין במסמך מפתח עניינים.')
    await loadLast(tab.wordPkg)
    const file = await fileOf(tab),
      parts = field.whole ? takeApart(field, file.root, file.styles, KIND) : null,
      list = sectionsOf(doc, tab.wordPkg, tab.meta),
      ends = endsIn(list, field),
      rows = parts && rowsOf(field, parts)
    if (!parts || !rows) return stop(NOT_HERE)
    const beside = { before: parts.start ? '' : parts.before, after: parts.end ? '' : parts.after }
    if (touched(field, tab.wordPkg, beside)) return stop(TOUCHED)
    const { first, last, opens, closes } = rows,
      inside = ends.filter(s => s.pos >= first && s.pos < last)
    // מקטע שנגמר באמצע השורות אינו של המפתח
    if (inside.length > 1 || (inside[0] && inside[0].to !== last)) return stop(NOT_HERE)
    const { cols } = options,
      // המקטע של המפתח מתחיל ונגמר בתוכו
      own = cols == null ? undefined : ends.filter(s => s.from >= field.from).at(-1),
      instr = changed(field.instr, options),
      kept = instr.trim() === field.instr.trim(),
      fresh = cols != null && !own ? cols : 0
    if (fresh && inside.length) return stop(NOT_HERE)
    const head = opens ? parts.before + (kept ? parts.head : withInstr(parts.head, instr)) : '',
      tail = closes ? parts.tail + parts.after : '',
      id = newId(),
      opening = field.paras[0]
    return write(tab, doc, file, instr, {
      from: first,
      to: last,
      head,
      tail,
      looks: parts.looks,
      columns: fresh,
      keep: inside[0] && (own === inside[0] ? { ...own, xml: withColumns(own.xml, { n: cols }) } : inside[0]),
      finish: (tr, pkg) => {
        if (own && own !== inside[0])
          tr.setNodeAttribute(
            tr.mapping.map(own.pos),
            'sect',
            sectionValue({ ...own, xml: withColumns(own.xml, { n: cols }) })
          )
        if (opens || kept) return
        // הפסקה של תחילת השדה נשארת כמו שהיא, ורק הקוד שבה מתחלף. מזהה חדש, כדי שביטול יחזיר את הקוד הקודם
        const was = pkg.orig[opening.node.attrs.id],
          section = ends.find(s => s.pos === opening.pos)
        pkg.orig[id] = [was[0], withCode(was[1], instr), ...was.slice(2)]
        if (section) tr.setNodeAttribute(opening.pos, 'sect', sectionValue(section))
        tr.setNodeAttribute(opening.pos, 'id', id)
      },
      done: 'מפתח העניינים עודכן.'
    })
  }, FAILED)

/** הפסקאות שהן השורות: בלי תחילת השדה וסופו כשהם בפסקה משלהם, ובלי הפסקאות הריקות שסוגרות מקטע לידן.
 * opens, closes – תחילת השדה וסופו בשורות עצמן @param {TocField} field @param {{ start: boolean, end: boolean }} parts */
function rowsOf({ paras, to }, { start, end }) {
  const blank = ({ node }) => !node.content.size
  let i = start ? 1 : 0,
    j = paras.length - (end ? 1 : 0)
  while (start && i < j && blank(paras[i])) i++
  while (end && j > i && blank(paras[j - 1])) j--
  return { first: paras[i]?.pos ?? to, last: paras[j]?.pos ?? to, opens: !start, closes: !end }
}
/** הקוד של השדה בפסקה שלמה. לפניו עשויים לעמוד בה שדות אחרים @param {string} xml @param {string} instr */
function withCode(xml, instr) {
  const at = [...xml.matchAll(/<w:fldChar\b[^>]*w:fldCharType="begin"/g)].map(m => m.index),
    from = at.filter(i => INDEX.test(codeOf(xml.slice(i)))).at(-1) ?? 0,
    to = xml.indexOf('"separate"', from)
  return xml.slice(0, from) + withInstr(xml.slice(from, to), instr) + xml.slice(to)
}
const codeOf = xml =>
  [...xml.slice(0, xml.indexOf('"separate"')).matchAll(/<w:instrText\b[^>]*>([^<]*)</g)].map(m => m[1]).join('')

/** המאפיינים של מקטע בלי מה ששונה תמיד אחרי מעבר רציף: איך הוא מתחיל, המספר הראשון והכותרות @param {string} xml */
const lasting = xml =>
  withStart(withNumbers(withoutChange(xml || EMPTY), { start: null }), 'page')
    .replace(/<w:(?:header|footer)Reference\b[^>]*\/>|\sw:rsid\w*="[^"]*"/g, '')
    .replace(/\s+/g, ' ')

export const removeWordIndex = () =>
  guarded(async (tab, doc) => {
    const field = current()
    if (!field) return stop('אין במסמך מפתח עניינים.')
    await loadLast(tab.wordPkg)
    const file = await fileOf(tab),
      parts = field.whole ? takeApart(field, file.root, file.styles, KIND) : null
    if (!parts) return stop(NOT_HERE)
    if (touched(field, tab.wordPkg, parts)) return stop(TOUCHED)
    const list = sectionsOf(doc, tab.wordPkg, tab.meta),
      ends = endsIn(list, field),
      before = ends[0],
      after = ends.length && list[list.indexOf(ends[ends.length - 1]) + 1],
      // בלי המפתח, מה שלפניו ומה שאחריו חוזרים להיות מקטע אחד. אם שינו אחד מהם, הגבול ביניהם נשאר
      joined = !!after && lasting(before.xml) === lasting(after.xml),
      border = !!before && !joined && before.from < field.from,
      left = restOf(parts) || (border || field.to - field.from === doc.content.size ? '<w:p></w:p>' : ''),
      made = left ? await paragraphs(file.io, file.root, left) : null
    if (!unchanged(tab, doc)) return false
    const { view } = docState,
      { tr } = view.state,
      nodes = made ? made.nodes : []
    if (made) Object.assign(tab.wordPkg, withParts(tab.wordPkg, made))
    if (border) nodes[0] = nodes[0].type.create({ ...nodes[0].attrs, sect: sectionValue(before) }, nodes[0].content)
    if (joined && after) {
      const value = sectionValue(before)
      if (after.node) tr.setNodeAttribute(after.pos, 'sect', value)
      else tab.meta.word.sect = value
    }
    if (nodes.length) tr.replaceWith(field.from, field.to, nodes)
    else tr.delete(field.from, field.to)
    editorHooks.metaChanged({
      keepEditors: true,
      tr: tr.setMeta(SETTLED, true).setMeta(SECTION_EDIT, true).scrollIntoView()
    })
    view.focus()
    services.toast('המפתח הוסר. הערכים המסומנים נשארו.')
    return true
  }, FAILED)
