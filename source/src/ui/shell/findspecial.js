// @ts-check
// סימנים מיוחדים בחיפוש ובהחלפה, כמו ב־Word (^p מעבר פסקה, ^l שבירת שורה, ^t טאב, ^? תו כלשהו, ^# ספרה...),
// ובחירה של כל התוצאות או של כל הפסקאות שיש בהן תוצאה – כדי לעצב את כולן בבת אחת.
import { schema } from '../../doc/schema.js'
import { StyleSelection } from '../../editor/styleselect.js'
import { inlineChange } from '../../editor/track/marks.js'

// בקבוצות, כמו ברשימה של Word: [קבוצה, [[קוד, שם]...]]
export const FIND_SPECIALS = [
  [
    'סימני פסקה',
    [
      ['^p', 'מעבר פסקה'],
      ['^l', 'שבירת שורה'],
      ['^t', 'טאב'],
      ['^w', 'רווח (אחד או יותר)']
    ]
  ],
  [
    'מעברים',
    [
      ['^m', 'מעבר עמוד'],
      ['^n', 'מעבר טור'],
      ['^b', 'מעבר מקטע']
    ]
  ],
  ['ביאורים', [['^f', 'סימן ביאור']]],
  [
    'תווים כלליים',
    [
      ['^?', 'תו כלשהו'],
      ['^#', 'ספרה כלשהי'],
      ['^$', 'אות כלשהי'],
      ['^^', 'התו ^']
    ]
  ]
]
export const REPLACE_SPECIALS = [
  [
    'סימני פסקה',
    [
      ['^p', 'מעבר פסקה'],
      ['^l', 'שבירת שורה'],
      ['^t', 'טאב']
    ]
  ],
  [
    'אחר',
    [
      ['^&', 'הטקסט שנמצא'],
      ['^^', 'התו ^']
    ]
  ]
]

// מעברים בטקסט הרציף: תו בקרה לכל סוג. הטווח שלו במסמך – הצומת כולו, כך שהחלפה בריק מוחקת אותו
const BREAKS = { page_break: '\f', column_break: '\u000b', section_break: '\u001d' }
const NOTE_MARK = '￼'

const CODE = {
  p: '\r',
  l: '\n',
  t: '\t',
  w: '[ \\t\\u00a0]+',
  '?': '[^\\r\\n\\f\\u000b\\u001d]',
  '#': '\\d',
  $: '\\p{L}',
  '^': '\\^',
  m: '\\f',
  n: '\\u000b',
  b: '\\u001d',
  f: '\\ufffc'
}
const PLAIN = { p: '\r', l: '\n', t: '\t', '^': '^' }
export const hasFindSpecial = q => /\^[pltw?#$^mnbf]/.test(q)
export const hasReplaceSpecial = r => /\^[plt&^]/.test(r)

// טקסט רציף של פסקאות סמוכות (באותו מיכל): בין פסקה לפסקה '\r', שבירת שורה '\n'.
// לכל תו – טווח במסמך [start, end); מעבר פסקה מכסה את הגבול, כך שמחיקתו מאחדת את הפסקאות. ביאור – תו ממלא מקום.
export function textRuns(doc, withNotes) {
  const out = []
  const collect = (node, pos, nid) => {
    let cur = null,
      prevEnd = 0
    node.forEach((child, off) => {
      const p = pos + 1 + off
      if (BREAKS[child.type.name]) {
        if (!cur) cur = { text: '', start: [], end: [], nid }
        cur.text += BREAKS[child.type.name]
        cur.start.push(p)
        cur.end.push(p + child.nodeSize)
        cur.brk = true
        return
      }
      if (!child.isTextblock) {
        if (cur) out.push(cur)
        cur = null
        if (!child.isLeaf) collect(child, p, nid)
        return
      }
      // אחרי מעבר – בלי מעבר פסקה (המעבר עצמו מפריד)
      if (cur?.brk) cur.brk = false
      else if (cur) {
        cur.text += '\r'
        cur.start.push(prevEnd)
        cur.end.push(p + 1)
      } else cur = { text: '', start: [], end: [], nid }
      child.forEach((c, o2) => {
        const q = p + 1 + o2
        if (inlineChange(c, 'del')) return // נמחק במעקב
        if (c.isText) {
          cur.text += c.text
          for (let i = 0; i < c.text.length; i++) {
            cur.start.push(q + i)
            cur.end.push(q + i + 1)
          }
        } else {
          const br = c.type.name === 'hard_break',
            note = c.type.name === 'note'
          cur.text += br ? '\n' : NOTE_MARK
          // סימן ביאור (^f) – הביאור כולו; שאר הצמתים בשורה – לא חלק מתוצאה
          cur.start.push(br || note ? q : -1)
          cur.end.push(br ? q + 1 : note ? q + c.nodeSize : -1)
          if (withNotes && c.type.name === 'note') collect(c, q, c.attrs.id)
        }
      })
      prevEnd = p + child.nodeSize - 1
    })
    if (cur) out.push(cur)
  }
  collect(doc, -1, null)
  return out
}

// השאילתה כביטוי: הטקסט הרגיל עובר את אותו נרמול של החיפוש (ניקוד, פיסוק, סופיות), הסימנים – לביטוי
export function specialPattern(q, o, normalize) {
  let src = '',
    lit = ''
  const flush = () => {
    src += normalize(lit, o).out.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    lit = ''
  }
  for (let i = 0; i < q.length; i++) {
    if (q[i] === '^' && CODE[q[i + 1]]) {
      flush()
      src += CODE[q[++i]]
    } else lit += q[i]
  }
  flush()
  return src ? new RegExp(src, 'gu' + (o.cs ? '' : 'i')) : null
}

export function specialSearch(doc, q, o, normalize, NIK) {
  const re = specialPattern(q, o, normalize)
  if (!re) return []
  const hits = []
  for (const s of textRuns(doc, o.notes)) {
    const n = normalize(s.text, o),
      H = n.out
    re.lastIndex = 0
    let m
    while ((m = re.exec(H))) {
      if (!m[0].length) {
        re.lastIndex++
        continue
      }
      const a = m.index,
        b = a + m[0].length
      if (o.word) {
        const before = H[a - 1],
          after = H[b]
        if ((before && /[\p{L}\p{M}\p{N}_]/u.test(before)) || (after && /[\p{L}\p{M}\p{N}_]/u.test(after))) continue
      }
      const fromI = n.map[a]
      let endI = n.map[b - 1] + 1
      while (endI < s.text.length && NIK.test(s.text[endI])) endI++
      const from = s.start[fromI],
        to = s.end[endI - 1]
      if (from < 0 || to < 0) continue
      const show = t =>
        t
          .replace(/￼/g, '*')
          .replace(/\r/g, ' ¶ ')
          .replace(/\n/g, ' ↵ ')
          .replace(/\f/g, ' ⤓ מעבר עמוד ')
          .replace(/\u000b/g, ' ⤓ מעבר טור ')
          .replace(/\u001d/g, ' ⤓ מעבר מקטע ')
      hits.push({
        from,
        to,
        nid: s.nid,
        pre: show(s.text.slice(Math.max(0, fromI - 25), fromI)),
        match: show(s.text.slice(fromI, endI)),
        post: show(s.text.slice(endI, Math.min(s.text.length, endI + 25)))
      })
    }
  }
  return hits
}

// החלפה עם סימנים: הטקסט נמחק, והחלקים נכנסים במקומו (^p מפצל את הפסקה, ^l שבירת שורה, ^& הטקסט שנמצא)
export function replaceSpecial(tr, from, to, rv) {
  const found = tr.doc.textBetween(from, to, '\r', '\n')
  tr.delete(from, to)
  let pos = from,
    lit = ''
  const flush = () => {
    if (lit) tr.insertText(lit, pos)
    pos += lit.length
    lit = ''
  }
  for (let i = 0; i < rv.length; i++) {
    const c = rv[i + 1]
    if (rv[i] !== '^' || !c || !(c in PLAIN || c === '&')) {
      lit += rv[i]
      continue
    }
    i++
    if (c === '&') lit += found
    else if (c === 'p') {
      flush()
      tr.split(pos)
      pos += 2
    } else if (c === 'l') {
      flush()
      tr.insert(pos, schema.nodes.hard_break.create())
      pos += 1
    } else lit += PLAIN[c]
  }
  flush()
  return tr
}

// בחירה מרובה: כל התוצאות, או כל הפסקאות שיש בהן תוצאה. עיצוב חל על כל הטווחים (StyleSelection)
export function selectHits(view, hits, paragraphs) {
  const doc = view.state.doc
  let spans = []
  if (!paragraphs) spans = hits.map(h => [h.from, h.to])
  else {
    const seen = new Set()
    for (const h of hits)
      doc.nodesBetween(h.from, h.to, (n, pos) => {
        if (!n.isTextblock) return true
        if (!seen.has(pos) && n.content.size) {
          seen.add(pos)
          spans.push([pos + 1, pos + n.nodeSize - 1])
        }
        return false
      })
  }
  spans = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])
  if (!spans.length) return 0
  view.dispatch(view.state.tr.setSelection(new StyleSelection(doc, spans, paragraphs ? 'find-p' : 'find')))
  view.focus()
  return spans.length
}
