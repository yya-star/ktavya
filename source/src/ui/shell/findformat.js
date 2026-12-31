// @ts-check
// חיפוש לפי עיצוב והחלפה בעיצוב (כמו "עיצוב" בחלון החיפוש של Word): סגנון פסקה, סגנון תו, מודגש ונטוי.
// בלי טקסט לחיפוש – נמצאים קטעי הטקסט שבעיצוב הזה. החלפה בשדה ריק עם עיצוב – רק משנה את העיצוב, הטקסט נשאר.
import { schema } from '../../doc/schema.js'
import { styleKeyOf } from '../../editor/styleselect.js'
import { textStyleOf, textStyles } from '../../doc/textstyles.js'
import { inlineChange } from '../../editor/track/marks.js'

export const CHAR_MARKS = ['dibur', 'source', 'quote', 'spaced', 'rashi', 'inline_note']
// סגנון טקסט בשם חופשי ברשימות: 't:' והמזהה
const TEXT = 't:'
export const emptyFormat = () => ({
  find: { para: '', char: '', bold: '', italic: '' },
  repl: { para: '', char: '', bold: '', italic: '' }
})
export const fmtActive = f => !!f && Object.values(f).some(Boolean)

function textOk(node, f) {
  const has = name => node.marks.some(m => m.type.name === name)
  const named = textStyleOf(node.marks)
  if (f.char === 'none') {
    if (named || CHAR_MARKS.some(has)) return false
  } else if (f.char && !(f.char.startsWith(TEXT) ? named === f.char.slice(TEXT.length) : has(f.char))) return false
  if (f.bold && has('bold') !== (f.bold === 'yes')) return false
  if (f.italic && has('italic') !== (f.italic === 'yes')) return false
  return true
}
const blockOk = (node, f, meta) => !f.para || styleKeyOf(node, meta) === f.para

// האם כל הטקסט בטווח בעיצוב המבוקש
export function matchesFormat(doc, from, to, f, meta) {
  let ok = true
  doc.nodesBetween(from, to, node => {
    if (!ok) return false
    if (node.isTextblock && !blockOk(node, f, meta)) ok = false
    else if (node.isText && !textOk(node, f)) ok = false
    return ok
  })
  return ok
}

// בלי טקסט לחיפוש: רצפים מרביים של טקסט בעיצוב המבוקש, בכל פסקה (ובביאורים, אם withNotes)
export function formatRuns(doc, f, meta, withNotes) {
  const hits = []
  const walk = (node, pos, nid) => {
    node.forEach((child, off) => {
      const p = pos + 1 + off
      if (!child.isTextblock) {
        if (!child.isLeaf && (withNotes || child.type.name !== 'note'))
          walk(child, p, child.type.name === 'note' ? child.attrs.id : nid)
        return
      }
      const take = blockOk(child, f, meta)
      let run = null
      const flush = () => {
        if (run) hits.push({ from: run.from, to: run.to, nid, pre: '', match: run.text, post: '' })
        run = null
      }
      child.forEach((c, o2) => {
        const q = p + 1 + o2
        if (take && c.isText && !inlineChange(c, 'del') && textOk(c, f)) {
          if (run && run.to === q) {
            run.to = q + c.nodeSize
            run.text += c.text
          } else {
            flush()
            run = { from: q, to: q + c.nodeSize, text: c.text }
          }
          return
        }
        flush()
        if (withNotes && c.type.name === 'note') walk(c, q, c.attrs.id)
      })
      flush()
    })
  }
  walk(doc, -1, null)
  for (const h of hits) if (h.match.length > 60) h.match = h.match.slice(0, 57) + '…'
  return hits
}

// העיצוב החדש על טווח: סגנון תו מחליף סגנון תו אחר, מודגש/נטוי – הוספה או הסרה, סגנון פסקה לפסקאות שבטווח
export function applyFormat(tr, from, to, f) {
  const M = schema.marks
  if (f.char) {
    for (const k of CHAR_MARKS) if (k !== f.char) tr.removeMark(from, to, M[k])
    tr.removeMark(from, to, M.wchar)
    if (f.char.startsWith(TEXT)) tr.addMark(from, to, M.wchar.create({ id: f.char.slice(TEXT.length) }))
    else if (f.char !== 'none') tr.addMark(from, to, M[f.char].create())
  }
  for (const k of ['bold', 'italic'])
    if (f[k] === 'add') tr.addMark(from, to, M[k].create())
    else if (f[k] === 'remove') tr.removeMark(from, to, M[k])
  if (f.para)
    tr.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type === schema.nodes.paragraph) tr.setNodeMarkup(pos, null, { ...node.attrs, style: f.para })
      return !node.isTextblock
    })
  return tr
}

// רשימות לבחירה בחלון: סגנונות הפסקה והכותרות של החיבור, וסגנונות התו
export function formatChoices(meta) {
  const paras = Object.entries(meta?.styles?.para || {}).map(([k, s]) => [k, s.name || k])
  const heads = [1, 2, 3, 4].map(n => ['h' + n, 'כותרת ' + n])
  const chars = CHAR_MARKS.map(k => [k, meta?.styles?.chars?.[k]?.name || k])
  for (const t of textStyles(meta)) chars.push([TEXT + t.id, t.name])
  return { paras, heads, chars }
}
