// @ts-check
// מאיפה בא העיצוב של טקסט ושל פסקה: מהסגנון, מסגנון הטקסט, או מעיצוב ישיר. משמש את "חשיפת עיצוב"
// (ui/shell/formatorigin.js) ואת "בחירת טקסט בעיצוב דומה" (commands/similar.js)
import { BLOCK_ATTR_KEYS } from './schema.js'
import { styleFor } from './paraframe.js'

// סימונים שאינם עיצוב
const MEANING = new Set(['anchor', 'link', 'comment', 'wchar'])
export const lookMarks = marks => marks.filter(m => !MEANING.has(m.type.name))
// מאפיינים שאינם עיצוב של הפסקה: זהות, סגנון, מספור מחושב וליטוש עמודים
const IDENTITY = new Set(['id', 'style', 'wnum', 'wl', 'numbered', 'breakBefore', 'nudge', 'track'])
export const directAttrs = node =>
  [...BLOCK_ATTR_KEYS, 'deco'].filter(k => !IDENTITY.has(k) && node.attrs[k] != null && node.attrs[k] !== '')

/** הסגנון שממנו הטקסט של הצומת יורש: של הפסקה, של הכותרת, או גוף ההערות @param {any} block @param {any} meta */
export const baseStyle = (block, meta) =>
  (block.type.name === 'note' ? meta.styles.para.note : styleFor(block, meta)) || {}

const FLAGS = ['bold', 'italic', 'underline']
/** המראה בפועל של טקסט, מכל המקורות יחד @param {readonly any[]} marks @param {any} block @param {any} meta */
export function textLook(marks, block, meta) {
  const st = baseStyle(block, meta),
    by = name => marks.find(m => m.type.name === name)?.attrs,
    named = meta.styles.wchars?.[by('wchar')?.id] || {},
    pick = (direct, key) => direct || named[key] || block.attrs[key] || st[key] || null
  const flags = Object.fromEntries(
    FLAGS.map(k => [k, !!by(k) || (named[k] ?? st[k] ?? (k === 'bold' && block.type.name === 'heading'))])
  )
  const rest = lookMarks(marks).filter(m => !['font', 'size', 'color', 'bold', 'italic'].includes(m.type.name))
  return {
    font: pick(by('font')?.family, 'font'),
    size: Number(pick(by('size')?.pt, 'size')),
    color: String(pick(by('color')?.color, 'color') || '').toLowerCase(),
    ...flags,
    // קו תחתון מסוג מסוים, הדגשת רקע, כתב רש״י… – לפי הסימון עצמו
    rest: rest
      .filter(m => m.type.name !== 'underline' || m.attrs.kind || m.attrs.color)
      .map(m => m.type.name + JSON.stringify(m.attrs))
      .sort()
      .join()
  }
}
