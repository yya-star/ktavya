// @ts-check
// עותק של מסמך Word פתוח בשביל תצוגת העימוד (docs/word-layout.md). העותק חי בזיכרון בלבד: הוא לא לשונית ולא טיוטה, ושום דבר
// לא חוזר ממנו למסמך. המזהים של הפסקאות וההערות נשארים, ולפיהם עוברים מהעמוד למסמך
import { Fragment } from 'prosemirror-model'
import { OBJECTS } from '../../doc/objectmark.js'
import { schema } from '../../doc/schema.js'
import { defaultSystems, namedTitles, newDocMeta, readyLayout, switchTemplate } from '../../doc/model.js'
import { convertContent, loadPictures } from './convert.js'
import { numLevels } from '../wordnumbers.js'
import { bookNumbers } from '../wordmode/noteSettings.js'
import { wordFacts } from './notestyles.js'
import { applyRecord, parseRecord, recordable } from './record.js'

/** @typedef {import('prosemirror-model').Node} Node */

// הערות השוליים והערות הסיום הרגילות. בעותק יש להן מזהה אחר: העיצוב של העמודים כולל כללים לפי מזהה, והם היו חלים גם על
// הציונים שבעורך
const FOOT = 's4',
  END = 's5',
  PLAIN = { [FOOT]: 'wf', [END]: 'we' },
  ROLES = ['main', 'ext', 'source'],
  // הציונים של מה שמעבר לשלוש הראשונות, כדי שלא יתערבבו זה בזה
  MARKS = ['paren-num', 'signs', 'alpha', 'bracket-num', 'roman']
/** המזהה של פסקה שנוצרה מטבלה ששמורה כאובייקט: הפסקה שבמסמך, ומספר השורה */
const PART = '/t'
/** המזהה במסמך של פסקה או הערה שבעותק @param {string} id */
export const sourceId = id => id.split(PART)[0]

const clone = v => JSON.parse(JSON.stringify(v))

/** רשומת העימוד: מה שנבחר ברושם ועוד לא נשמר, ואם לא נבחר דבר – מה שבקובץ
 * @param {any} meta @param {import('./notestyles.js').WordFacts} facts @returns {string} */
export const recordOf = (meta, facts) => meta.word?.layoutRecord ?? facts.record

/** מה שאינו מוצג בעימוד כמו במסמך: ציור שהמקום שלו ריק; תיבת טקסט, ושורה של טבלה מורכבת, שמהן מוצג הטקסט בלבד
 * @param {Node} doc @returns {{ kind: 'drawings' | 'boxes' | 'rows', pos: number }[]} */
export function unseenIn(doc) {
  /** @type {{ kind: 'drawings' | 'boxes' | 'rows', pos: number }[]} */
  const out = []
  doc.descendants((n, pos) => {
    if (n.isText) for (const m of (n.text || '').matchAll(OBJECTS)) out.push({ kind: 'drawings', pos: pos + m.index })
    else if (n.type.name === 'word_object' && n.attrs.grid) out.push({ kind: 'rows', pos })
    else if (n.type.name === 'word_object' && n.attrs.lost) out.push({ kind: 'drawings', pos })
    else if (n.type.name === 'word_object' && !n.attrs.src && !n.attrs.math) out.push({ kind: 'boxes', pos })
  })
  return out
}
/** כמה מכל סוג @param {Node} doc @returns {{ drawings: number, boxes: number, rows: number }} */
export function missing(doc) {
  const out = { drawings: 0, boxes: 0, rows: 0 }
  for (const { kind } of unseenIn(doc)) out[kind]++
  return out
}

/** הסגנון של הערה. טיוטה מגרסה קודמת לא זוכרת אותו במסמך, והוא נקרא מהקובץ
 * @param {Node} note @param {any} meta @param {Map<string, string>} styles */
const nameOf = (note, meta, styles) =>
  meta.word?.noteKinds
    ? meta.systems.find(s => s.id === note.attrs.sys && s.word)?.name || ''
    : styles.get(note.attrs.id) || ''

/** המערכות של המסמך: הסגנונות "רושם – …" לפי הסדר בקובץ, סגנונות אחרים לפי סדר ההופעה, ואחריהם הערות השוליים הרגילות
 * והערות הסיום. order – המקום ברשימה שכוללת גם סגנון בלי הערות: כך רשומת העימוד מונה אותן
 * @param {Node} doc @param {any} meta @param {import('./notestyles.js').WordFacts} facts */
function systemsOf(doc, meta, { styles, known, own }) {
  const names = new Set()
  doc.descendants(n => {
    if (n.type.name === 'note' && n.attrs.sys !== END) names.add(nameOf(n, meta, styles))
  })
  names.delete('')
  const base = defaultSystems(),
    all = [...new Set([...own, ...names])]
  /** @type {any[]} */
  const list = all
    .filter(name => names.has(name))
    .map((name, i) => {
      const { name: styleName, color } = known.get(name) || { name, color: '' },
        more = i - ROLES.length,
        markFmt = MARKS[more % MARKS.length]
      return {
        ...base[Math.min(i, ROLES.length - 1)],
        ...(more >= 0 && { markFmt, labelFmt: markFmt }),
        id: 'w' + (i + 1),
        name,
        styleName,
        order: all.indexOf(name),
        ...(color && { color }),
        nameSet: true, // השם של הסגנון קודם לשם שבתבנית
        role: ROLES[i] || 'other',
        key: ''
      }
    })
  const ids = new Map(list.map(s => [s.name, s.id])),
    plain = Object.entries(PLAIN).map(([id, own]) => ({
      ...clone(
        bookNumbers(
          meta,
          meta.systems.find(s => s.id === id)
        )
      ),
      id: own
    }))
  return { list: [...list, ...plain], ids }
}

/** לכל מערכת מדור משלה: התבנית מצרפת להערות השוליים את מה שמעבר לשלוש הראשונות @param {any} meta */
function ownSections(meta) {
  const L = meta.layout
  for (const s of meta.systems.filter(s => s.role === 'other')) {
    const at = L.sections.findIndex(x => x.systems.includes(s.id)),
      shared = L.sections[at]
    if (!shared || shared.systems.length < 2) continue
    shared.systems = shared.systems.filter(id => id !== s.id)
    L.sections.splice(at, 0, { ...clone(shared), id: 'x-' + s.id, systems: [s.id], title: s.name, showTitle: false })
  }
}

/** ההזחה של הרמה, ביחידות של הפסקה. הזחה שנקבעה בפסקה עצמה גוברת, כמו בעורך @param {any} a @param {any} level @param {number} size */
function levelIndent(a, level, size) {
  const { start = 0, hang = 0, first = 0 } = level?.ind || {},
    em = twips => Math.round((twips / 20 / size) * 1000) / 1000
  return {
    indent: a.indent ?? em(start),
    firstIndent: a.firstIndent ?? em(hang ? -hang : first)
  }
}

/**
 * הפקת עותק. אותו מפיק משמש את כל העימודים של אותה לשונית: פסקה שלא השתנתה היא אותו אובייקט גם בעותק הבא, ולכן מנוע
 * העימוד לא מודד אותה שוב
 */
export class LayoutCopy {
  /** @type {WeakMap<Node, Node[]>} */
  #blocks = new WeakMap()
  #key = ''

  /** left – מה שברשומת העימוד ולא הוחל
   * @param {{ doc: Node, meta: any, wordPkg: any, template?: string }} source
   * @returns {Promise<{ doc: Node, meta: any, left: string[] }>} */
  async make({ doc, meta: from, wordPkg, template = 'regular' }) {
    const [facts] = await Promise.all([wordFacts(wordPkg), loadPictures(doc)]),
      { styles } = facts,
      { list, ids } = systemsOf(doc, from, facts),
      record = recordable(template) ? parseRecord(recordOf(from, facts)) : null,
      meta = copyMeta(from, list, template, !!record && !record.print),
      left = record ? applyRecord(meta, record, template) : []
    // מה שקובע איך פסקה מומרת, חוץ מהפסקה עצמה
    const key = JSON.stringify([[...ids], from.wnum, from.styles, from.settings.defaultStyle])
    if (key !== this.#key) this.#blocks = new WeakMap()
    this.#key = key
    const sysOf = note => (note.attrs.sys === END ? PLAIN[END] : ids.get(nameOf(note, from, styles)) || PLAIN[FOOT])
    /** @type {Node[]} */
    const blocks = []
    doc.forEach(block => {
      let made = this.#blocks.get(block)
      if (!made) this.#blocks.set(block, (made = this.#convert(block, from, wordPkg, sysOf)))
      blocks.push(...made)
    })
    return { doc: schema.nodes.doc.create(doc.attrs, blocks), meta, left }
  }

  /** @param {Node} block @param {any} meta @param {any} pkg @param {(note: Node) => string} sysOf */
  #convert(block, meta, pkg, sysOf) {
    const doc = convertContent(
      schema.nodes.doc.create(null, [block]),
      pkg?.objects,
      (id, i) => id + PART + i,
      true,
      pkg?.notes
    )
    /** @param {Node} n @returns {Node} */
    const walk = n => {
      if (n.isLeaf && n.type.name !== 'note') return n
      const kids = [],
        { wl } = n.attrs
      n.forEach(c => kids.push(walk(c)))
      if (n.type.name === 'note') return n.type.create({ ...n.attrs, sys: sysOf(n) }, kids, n.marks)
      if (!wl) return kids.every((k, i) => k === n.child(i)) ? n : n.copy(Fragment.from(kids))
      const [at, label] = wl.split('|'),
        [numId, ilvl] = at.split(':'),
        level = numLevels(meta.wnum, numId)?.[ilvl],
        style = meta.styles.para[n.attrs.style || meta.settings.defaultStyle] || meta.styles.para.body,
        look = { fmt: 'none', text: '', bold: level?.bold ?? !!style.bold, color: level?.color || '' }
      if (label) kids.unshift(schema.nodes.list_mark.create({ li: { level: 0, levels: [look], label } }))
      const own = levelIndent(n.attrs, level, n.attrs.size || style.size || 12)
      return n.type.create({ ...n.attrs, ...own, wl: null, wnum: null }, kids, n.marks)
    }
    return doc.children.map(walk)
  }
}

/** ההגדרות של העותק: הסגנונות והדף מהמסמך, והעימוד מהתבנית
 * @param {any} from @param {any[]} systems @param {string} template
 * @param {boolean} plain משנה ברורה בלי המראה של ספר מודפס, כשרשומת העימוד מבקשת כך */
function copyMeta(from, systems, template, plain) {
  const meta = newDocMeta(from.title)
  meta.created = '' // המנוע מודד הכול מחדש כשההגדרות משתנות
  meta.systems = systems
  meta.styles = clone(from.styles)
  Object.assign(meta.settings, clone(from.settings), { pwTitles: true })
  delete meta.settings.comments
  const page = clone(from.layout.page)
  // העימוד מתחיל מהדף של המסמך. הכותרת ומספר העמוד הם של התבנית
  delete page.header
  delete page.pageNum
  Object.assign(meta.layout.page, page)
  meta.layout.template = '' // כדי שהפריסה תיבנה למערכות של המסמך, ולא תילקח מזו של חיבור חדש
  switchTemplate(meta, template)
  if (plain && template === 'mb') {
    meta.layout = readyLayout(template, systems)
    namedTitles(meta)
  }
  Object.assign(meta.layout.page, page)
  // הטורים של המסמך, בתבניות שבהן הגוף יכול להיות בטורים
  const { columns, colGap, colRule } = from.layout.body
  if (columns > 1 && (template === 'regular' || template === 'classic'))
    Object.assign(meta.layout.body, { columns, ...(colGap != null && { colGap }), colRule: !!colRule })
  meta.layouts = {}
  ownSections(meta)
  return meta
}
