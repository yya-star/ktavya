// @ts-check
// המקטעים של מסמך Word פתוח, כשהוא הופך לחיבור רושם: מעברי המקטע עם הטורים, הדף ומספרי העמודים שלהם, והכותרות.
// הם נקראים מהקובץ כמו שהיה נשמר עכשיו, ולכן עוברים גם מקטעים וכותרות שנערכו כאן, באותם קוראים של פתיחת קובץ (io/docx)
import { Fragment } from 'prosemirror-model'
import { services } from '../../ctx/services.js'
import { schema } from '../../doc/schema.js'
import { ownPage } from '../../doc/sections.js'
import { readHeads } from '../../io/docx/headers.js'
import { attr, child, isOn, zipParts } from '../../io/docx/parts.js'
import { sectionReader } from '../../io/docx/sections.js'
import { loadLast, sectionsOf } from '../wordmode/sectionList.js'
import { writeWordDocx } from '../wordmode/write.js'

/** breaks – מעבר מקטע, והמקום שלו במסמך; columns – טורי המקטע הראשון; heads – הגדרות העמוד; lost – מה שלא יעבור, במילים
 * @typedef {{ doc: import('prosemirror-model').Node, breaks: [number, import('prosemirror-model').Node][], columns: any, heads: any,
 *   vAlign: string, lost: string[] }} Converted */

/** @param {import('prosemirror-model').Node} doc @param {any} meta @param {any} pkg @returns {Promise<Converted>} */
export async function readSections(doc, meta, pkg) {
  try {
    return await sectionsNow(doc, meta, pkg)
  } catch (e) {
    // הטקסט עובר גם כשהמקטעים לא נקראו
    services.logError?.(e, 'convert sections')
    return { doc, breaks: [], columns: null, heads: null, vAlign: '', lost: [UNREAD] }
  }
}
const UNREAD = 'מעברי המקטע, הכותרות ומספרי העמודים.'

/** @param {import('prosemirror-model').Node} doc @param {any} meta @param {any} pkg @returns {Promise<Converted>} */
async function sectionsNow(doc, meta, pkg) {
  await loadLast(pkg)
  const list = sectionsOf(doc, pkg, meta),
    { bytes } = await writeWordDocx(doc, meta, pkg, { quick: true }),
    read = zipParts(bytes.slice().buffer),
    main = await read('word/document.xml'),
    settings = await read('word/settings.xml'),
    reader = sectionReader(main, {}, { mirror: isOn(child(settings, 'mirrorMargins')) }),
    sects = reader.allSects,
    lost = new Set(missing(sects))
  /** @type {Converted} */
  const out = {
    doc,
    breaks: [],
    columns: null,
    heads: null,
    vAlign: attr(child(sects.at(-1), 'vAlign'), 'val') || '',
    lost: []
  }
  const heads = await readHeads(
    read,
    main,
    sects,
    settings,
    null,
    undefined,
    () => lost.add('תמונה בכותרת העמוד, מסוג שרושם לא מציג.'),
    () => lost.add('בכותרת העמוד יותר משלוש שורות, או כמה תמונות באותו מקום. הנוספות לא יעברו.')
  )
  out.heads = heads.page
  reader.setMore(heads.sections)
  if (sects.length === list.length) {
    // הטורים של המקטע הראשון הם של החיבור. מעבר בתחילתו צריך רק כשהדף שלו שונה
    const { cols, colGap, colRule = false, ...look } = reader.sectAttrs(sects[0]),
      first = sects.length > 1 && ownPage({ ...look, start: 'page' }) && reader.firstBreak()
    if (cols > 1) out.columns = { columns: cols, ...(colGap != null && { colGap }), colRule }
    if (first) out.breaks.push([0, first])
    for (const [i, sect] of sects.entries()) {
      let node = reader.sectionAfter(sect)
      if (!node) continue
      // בלי קו בין הטורים נכתב במפורש כשיש קו בחיבור
      if (out.columns?.colRule && node.attrs.cols > 1 && !node.attrs.colRule)
        node = node.type.create({ ...node.attrs, colRule: false })
      out.breaks.push([list[i].to, node])
      if (node.attrs.start === 'continuous' && changesPage(sects, i + 1, heads.sections[i + 1]))
        lost.add('כותרות, שוליים או מספור עמודים שמשתנים במקטע רציף. בחיבור הם משתנים רק במקטע שמתחיל בעמוד חדש.')
    }
  } else if (sects.length > 1) lost.add('מעברי המקטע.')
  out.lost = [...lost]
  return out
}

/** @param {Converted} sections */
export function withBreaks({ doc, breaks }) {
  /** @type {import('prosemirror-model').Node[]} */
  const nodes = [],
    left = [...breaks]
  doc.forEach((node, pos) => {
    while (left.length && left[0][0] <= pos) nodes.push(/** @type {any} */ (left.shift())[1])
    nodes.push(node)
  })
  return breaks.length ? schema.nodes.doc.create(doc.attrs, Fragment.from([...nodes, ...left.map(b => b[1])])) : doc
}

/** מקטע שיש לו דף, כותרות או מספור משלו @param {Element[]} sects @param {number} i @param {any} more */
const changesPage = (sects, i, more) =>
  ['hf', 'pnFmt', 'pnStart', 'pnHide'].some(k => more?.[k] != null) ||
  ['top', 'bottom', 'left', 'right'].some(side => {
    const [was, now] = [i - 1, i].map(n => Number(attr(child(sects[n], 'pgMar'), side)) || 0)
    return Math.abs(now - was) > 20
  })

/** מאפיינים של מקטע שאין להם מקום בחיבור @param {Element[]} sects */
function missing(sects) {
  const differs = (/** @type {string} */ name) =>
      new Set(sects.map(s => child(s, name)?.outerHTML.replace(/ xmlns(:\w+)?="[^"]*"/g, '') || '')).size > 1,
    cols = sects.map(s => child(s, 'cols')),
    widths = (/** @type {Element | undefined} */ c) =>
      new Set([...(c?.children || [])].map(one => Math.round((Number(attr(one, 'w')) || 0) / 20)))
  return [
    cols.some(c => attr(c, 'equalWidth') != null && !isEqual(c) && widths(c).size > 1) &&
      'טורים ברוחב לא שווה. בחיבור הטורים יהיו שווים.',
    cols.some(c => Number(attr(c, 'num')) > 6) && 'יותר משישה טורים. בחיבור יהיו שישה.',
    sects.some((s, i) => i && attr(child(s, 'type'), 'val') === 'nextColumn') &&
      'מקטע שמתחיל בטור הבא. בחיבור הוא ימשיך ברצף.',
    differs('pgBorders') && 'מסגרת עמוד ששונה ממקטע למקטע. בחיבור היא אחת לכל העמודים.',
    differs('lnNumType') && 'מספור שורות ששונה ממקטע למקטע. בחיבור הוא אחד לכולם.',
    differs('vAlign') && 'יישור לגובה העמוד ששונה ממקטע למקטע. בחיבור הוא אחד לכולם.',
    sects.some(s => /^(?:tb|btLr)/.test(attr(child(s, 'textDirection'), 'val') || '')) && 'טקסט אנכי.'
  ].filter(x => typeof x === 'string')
}
const isEqual = (/** @type {Element | undefined} */ cols) =>
  !['0', 'false', 'off'].includes(attr(cols, 'equalWidth') || '')
