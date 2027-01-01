// @ts-check
// פעולות על טקסט בכל החיבור: מציאת זוגות סוגריים, והחלת סגנון על מילה שנמצאה בחיפוש.
// כל פעולה היא עסקה אחת, כך ש־Ctrl+Z מבטל אותה בשלמותה.
import { schema } from '../doc/schema.js'
import { inlineChange } from './track/marks.js'
import { search } from '../ui/shell/findMatches.js'

export const BRACKETS = { round: ['(', ')'], square: ['[', ']'], curly: ['{', '}'] }
const NOTE_CHAR = '￼'

export class TextScanner {
  // מקטעי טקסט: כל פסקה, ובנפרד תוכן כל ביאור (אם withNotes). ביאור בתוך פסקה מסומן בתו ממלא מקום.
  // מה שנמחק במעקב אחר שינויים אינו חלק מהטקסט
  static segments(doc, withNotes) {
    const segs = []
    // עורך של ביאור אחד: הביאור עצמו הוא המקטע
    if (doc.inlineContent) return [TextScanner.ownText(doc, -1)]
    const walk = (node, pos) => {
      let text = '',
        posMap = []
      node.forEach((child, off) => {
        if (inlineChange(child, 'del')) return
        const p = pos + 1 + off
        if (child.isText) {
          text += child.text
          for (let i = 0; i < child.text.length; i++) posMap.push(p + i)
        } else {
          text += NOTE_CHAR
          posMap.push(-1)
          if (withNotes && child.type.name === 'note') walk(child, p)
        }
      })
      segs.push({ text, posMap })
    }
    doc.descendants((node, pos) => {
      if (node.isTextblock) {
        walk(node, pos)
        return false
      }
      return true
    })
    return segs
  }

  // הטקסט של צומת אחד, בלי מה שבתוך הביאורים שבו; pos – המקום שלפני הצומת
  static ownText(node, pos) {
    let text = ''
    const posMap = []
    node.forEach((child, off) => {
      if (inlineChange(child, 'del')) return
      text += child.isText ? child.text : NOTE_CHAR
      if (child.isText) for (let i = 0; i < child.text.length; i++) posMap.push(pos + 1 + off + i)
      else posMap.push(-1)
    })
    return { text, posMap }
  }

  // זוגות סוגריים בכל מקטע (כולל מקוננים). מחזיר [{open, close, seg}] באינדקסים של המקטע.
  static bracketPairs(seg, kinds) {
    const opens = new Map(),
      closes = new Map(),
      stacks = {},
      pairs = []
    for (const k of kinds) {
      const [o, c] = BRACKETS[k]
      opens.set(o, k)
      closes.set(c, k)
      stacks[k] = []
    }
    for (let i = 0; i < seg.text.length; i++) {
      const ch = seg.text[i]
      if (opens.has(ch)) stacks[opens.get(ch)].push(i)
      else if (closes.has(ch)) {
        const st = stacks[closes.get(ch)]
        if (st.length) pairs.push({ open: st.pop(), close: i })
      }
    }
    return pairs
  }

  // טווחי מסמך רציפים עבור אינדקסים [a,b) במקטע, בלי לכלול ביאורים
  static ranges(seg, a, b) {
    const out = []
    let start = null,
      prev = null
    for (let i = a; i < b; i++) {
      const p = seg.posMap[i]
      if (p < 0 || (prev != null && p !== prev + 1)) {
        if (start != null) out.push([start, prev + 1])
        start = null
      }
      if (p >= 0) {
        if (start == null) start = p
        prev = p
      } else prev = null
    }
    if (start != null) out.push([start, prev + 1])
    return out
  }

  // טווחים לעיצוב: what = 'brackets' (הסוגריים בלבד) | 'all' (הסוגריים והתוכן) | 'inside' (התוכן בלבד)
  // closeAt – רק הזוג שהסוגר שלו במקום הזה (עיצוב בזמן ההקלדה)
  static bracketRanges(doc, { kinds, what, notes, from = 0, to = Infinity, closeAt = null }) {
    const out = []
    let count = 0
    for (const seg of TextScanner.segments(doc, notes)) {
      for (const { open, close } of TextScanner.bracketPairs(seg, kinds)) {
        const a = seg.posMap[open],
          b = seg.posMap[close]
        if (a < from || b >= to || (closeAt != null && b !== closeAt)) continue
        count++
        if (what === 'brackets')
          out.push(...TextScanner.ranges(seg, open, open + 1), ...TextScanner.ranges(seg, close, close + 1))
        else if (what === 'inside') out.push(...TextScanner.ranges(seg, open + 1, close))
        else out.push(...TextScanner.ranges(seg, open, close + 1))
      }
    }
    return { ranges: out, count }
  }

  // סימונים שמוחלים לפי בחירה בדיאלוג
  static marksFor({ pct, charStyle, font, bold, color }) {
    const M = schema.marks,
      marks = []
    if (pct && pct !== 100) marks.push(M.scale.create({ pct }))
    if (charStyle && M[charStyle]) marks.push(M[charStyle].create())
    if (font) marks.push(M.font.create({ family: font }))
    if (bold) marks.push(M.bold.create())
    if (color) marks.push(M.color.create({ color }))
    return marks
  }

  static applyMarks(tr, ranges, marks) {
    for (const [a, b] of ranges) for (const m of marks) tr.addMark(a, b, m)
    return tr
  }

  static clearMarks(tr, ranges, types) {
    for (const [a, b] of ranges) for (const t of types) tr.removeMark(a, b, t)
    return tr
  }

  // החלת סגנון על מילה: סגנון פסקה (לפסקאות שבהן היא מופיעה, או רק שמתחילות בה) או סגנון תו (לכל מופע)
  static applyStyleToMatches(state, { query, style, word, atStart, nikud = true }) {
    const hits = search(state.doc, query, {
      nikud,
      punct: false,
      cs: false,
      word,
      regex: false,
      notes: false,
      finals: false
    })
    const tr = state.tr
    let n = 0
    if (style.kind === 'char') {
      const mark = style.text ? schema.marks.wchar.create({ id: style.text }) : schema.marks[style.id].create()
      for (const h of hits) {
        if (atStart && !TextScanner.isParaStart(state.doc, h.from)) continue
        tr.addMark(h.from, h.to, mark)
        n++
      }
      return { tr, n }
    }
    const done = new Set()
    for (const h of hits) {
      const $p = state.doc.resolve(h.from)
      const depth = TextScanner.textblockDepth($p)
      if (depth < 0) continue
      const pos = $p.before(depth)
      if (done.has(pos)) continue
      if (atStart && !TextScanner.isParaStart(state.doc, h.from)) continue
      done.add(pos)
      const node = state.doc.nodeAt(pos),
        index = $p.index(depth - 1)
      // בתא של טבלה, בפריט של רשימה ובדף שער אין כותרות
      if (style.kind === 'heading' && !$p.node(depth - 1).canReplaceWith(index, index + 1, schema.nodes.heading))
        continue
      if (style.kind === 'heading')
        tr.setNodeMarkup(pos, schema.nodes.heading, {
          ...TextScanner.pick(node.attrs, schema.nodes.heading),
          level: style.level
        })
      else
        tr.setNodeMarkup(pos, schema.nodes.paragraph, {
          ...TextScanner.pick(node.attrs, schema.nodes.paragraph),
          style: style.id === 'body' ? null : style.id
        })
      n++
    }
    return { tr, n }
  }

  static textblockDepth($p) {
    for (let d = $p.depth; d >= 0; d--) if ($p.node(d).isTextblock) return d
    return -1
  }
  static isParaStart(doc, pos) {
    const $p = doc.resolve(pos),
      d = TextScanner.textblockDepth($p)
    if (d < 0) return false
    return !doc.textBetween($p.start(d), pos, '', '').replace(/[\s ״׳"'(\[]/g, '')
  }
  static pick(attrs, type) {
    const out = {}
    for (const k of Object.keys(type.spec.attrs || {})) if (k in attrs) out[k] = attrs[k]
    return out
  }
}
