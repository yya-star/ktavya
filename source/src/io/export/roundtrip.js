// @ts-check
// בדיקה הלוך־חזור ל־Word – מייצאים את החיבור ל־DOCX, קוראים את הקובץ בחזרה (אותו קורא של "פתיחה"),
// ומשווים: טקסט הגוף ועיצוב הפסקה של רושם, פסקה אחר פסקה, מספר הביאורים בכל סדרה, כותרות, טבלאות ותמונות. לא נוגע בחיבור.
// מוצג מחלון הייצוא ל־Word (io/fileops/export.js).
import { wordAnchors } from './notePlan.js'
import { exportDOCX } from './docx.js'
import { prepareImages } from './pictureraster.js'
import { readDocx } from '../docx/read.js'
import { hintAttrs } from '../../doc/wordhints.js'
import { isPicture } from '../../doc/inlinepicture.js'

const norm = t => t.replace(/[‎‏­]/g, '').replace(/\s+/g, ' ').trim()

/** סיכום של מסמך: פסקאות הגוף (בלי טקסט הביאורים), ביאורים לפי סדרה עם הטקסט שלהם, כותרות, טבלאות, תמונות.
 * ביאור בתוך ביאור שנכתב כהערה של Word (שם אין הערה בתוך הערה) נכתב בייצוא בסוגריים בתוך הביאור שמעליו – וכך גם כאן
 * @param {import('prosemirror-model').Node} doc
 * @param {Record<string, string>} [modes] */
export function docSummary(doc, modes = {}) {
  /** @type {string[]} */
  const paras = []
  /** @type {Record<string, number>} */
  const notes = {}
  /** @type {Record<string, string[]>} */
  const noteTexts = {}
  /** @type {string[]} */
  const looks = []
  let headings = 0,
    tables = 0,
    images = 0
  const asWordNote = n => ['footnote', 'endnote'].includes(modes[n.attrs.sys] || 'footnote')
  const textOf = (node, inNote = false) => {
    let t = ''
    node.descendants(n => {
      if (n.type.name === 'note') {
        if (inNote && asWordNote(n)) {
          t += ' (' + textOf(n, true) + ')'
          return false
        }
        notes[n.attrs.sys] = (notes[n.attrs.sys] || 0) + 1
        ;(noteTexts[n.attrs.sys] = noteTexts[n.attrs.sys] || []).push(textOf(n, true))
        return false
      }
      if (n.isText) t += n.text
      else if (n.type.name === 'hard_break') t += ' '
      else if (isPicture(n)) images++
      return true
    })
    return norm(t)
  }
  doc.descendants(n => {
    if (n.type.name === 'table') tables++
    if (isPicture(n)) images++
    if (n.isTextblock) {
      if (n.type.name === 'heading') headings++
      const t = textOf(n)
      if (t) {
        paras.push(t)
        // עיצוב פסקה שאין לו מקבילה ב־Word (נשמר כרמז, doc/wordhints.js)
        looks.push(JSON.stringify(hintAttrs(n.attrs) || {}))
      }
      return false
    }
    return true
  })
  return { paras, looks, notes, noteTexts, headings, tables, images }
}

/** @returns {Promise<{ ok: boolean, lines: string[] }>} */
export async function docxRoundTrip(doc, meta, opts = {}) {
  await prepareImages(doc)
  const { blob } = exportDOCX(doc, meta, opts)
  const back = await readDocx(await blob.arrayBuffer())
  const a = docSummary(doc, opts.modes),
    b = docSummary(back.doc, opts.modes)
  const lines = []
  const name = sys => meta.systems.find(s => s.id === sys)?.name || sys
  // טקסט הגוף
  const n = Math.max(a.paras.length, b.paras.length)
  let first = -1,
    diffs = 0
  for (let i = 0; i < n; i++)
    if (a.paras[i] !== b.paras[i]) {
      diffs++
      if (first < 0) first = i
    }
  if (diffs) {
    const was = (a.paras[first] || '(אין)').slice(0, 50),
      now = (b.paras[first] || '(אין)').slice(0, 50)
    lines.push(
      `טקסט הגוף: ${diffs} פסקאות שונות (מתוך ${a.paras.length}). הראשונה – פסקה ${first + 1}: "${was}" ← "${now}"`
    )
  }
  // ביאורים – לפי מה שנבחר בחלון: סדרה שהושמטה או נכתבה בתוך הטקסט לא חוזרת כביאור
  const modes = opts.modes || {}
  for (const sys of new Set([...Object.keys(a.notes), ...Object.keys(b.notes)])) {
    const want = ['omit', 'inline'].includes(modes[sys]) ? 0 : a.notes[sys] || 0,
      got = b.notes[sys] || 0
    if (want !== got) lines.push(`${name(sys)}: ${want} ביאורים, בקובץ חזרו ${got}`)
    else if (want) {
      // אותו מספר – משווים גם את הטקסט של כל ביאור
      const ta = a.noteTexts[sys] || [],
        tb = b.noteTexts[sys] || []
      const i = ta.findIndex((t, k) => t !== tb[k])
      if (i >= 0)
        lines.push(
          `${name(sys)}: הטקסט של ביאור ${i + 1} שונה: "${ta[i].slice(0, 40)}" ← "${(tb[i] || '').slice(0, 40)}"`
        )
    }
  }
  if (!diffs && Object.keys(a.notes).every(sys => ['omit', 'footnote', 'endnote'].includes(modes[sys]))) {
    const backAnchors = wordAnchors(back.doc, modes)
    for (const [sys, expected] of wordAnchors(doc, modes)) {
      const actual = backAnchors.get(sys) || []
      if (actual.length !== expected.length) continue
      const moved = expected.findIndex((position, i) => position !== actual[i])
      if (moved >= 0) lines.push(name(sys) + ' – ציון ' + (moved + 1) + ' חזר למיקום אחר בטקסט')
    }
  }
  if (!diffs && a.paras.length === b.paras.length) {
    const odd = a.looks.map((x, i) => (x === b.looks[i] ? -1 : i)).filter(i => i >= 0)
    if (odd.length)
      lines.push(
        `עיצוב פסקה של רושם (הזחת שורה שנייה, שורה אחרונה במרכז ועוד): ${odd.length} פסקאות לא חזרו כמו שהיו. הראשונה – פסקה ${odd[0] + 1}`
      )
  }
  if (a.headings !== b.headings) lines.push(`כותרות: ${a.headings}, בקובץ ${b.headings}`)
  if (a.tables !== b.tables) lines.push(`טבלאות: ${a.tables}, בקובץ ${b.tables}`)
  if (a.images !== b.images) lines.push(`תמונות: ${a.images}, בקובץ ${b.images}`)
  for (const w of back.warnings || []) lines.push('בקריאה: ' + w)
  return { ok: !lines.length, lines }
}
