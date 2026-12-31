// Offsets refer to the searched document. An inactive tab or draft owns its own style defaults.
import { docState } from '../../ctx/doc.js'
import { inlineChange } from '../../editor/track/marks.js'
import { hasFindSpecial, specialSearch } from './findspecial.js'
import { fmtActive, matchesFormat, formatRuns } from './findformat.js'
import { needsWords, wordSearch, edgesOk } from './findwords.js'
import { matchesLook, lookRuns } from './findlook.js'

const NIK = /[֑-ׇֽֿׁׂׅׄ]/
const FINALS = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const CONTROLS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/
const SPACES = /[ \t\u00a0]/
const PUNCT = /[.,;:!?()\[\]{}"'״׳\-–—־…]/

function normalize(str, o) {
  let out = ''
  const map = []
  for (let i = 0; i < str.length; i++) {
    let c = str[i]
    if (o.nikud && NIK.test(c)) continue
    if (o.punct && PUNCT.test(c)) continue
    if (o.space && SPACES.test(c)) continue
    if (o.controls === false && CONTROLS.test(c)) continue
    if (!o.cs) c = c.toLowerCase()
    if (o.finals) c = FINALS[c] || c
    out += c
    for (let j = 0; j < c.length; j++) map.push(i)
  }
  return { out, map }
}

// אוסף מקטעי טקסט: כל פסקה וכל תוכן הערה בנפרד
function segments(doc, withNotes) {
  const segs = []
  function walk(node, pos, nid) {
    let text = '',
      posMap = []
    function flush() {
      if (text)
        segs.push({
          text,
          posMap,
          nid,
          first: posMap[0] === pos + 1,
          last: posMap.at(-1) === pos + node.content.size
        })
      text = ''
      posMap = []
    }
    node.forEach((child, off) => {
      const p = pos + 1 + off
      if (inlineChange(child, 'del')) return // נמחק במעקב
      if (child.isText) {
        text += child.text
        for (let i = 0; i < child.text.length; i++) posMap.push(p + i)
      } else {
        flush()
        if (withNotes && child.type.name === 'note') walk(child, p, child.attrs.id)
      }
    })
    flush()
  }
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      walk(node, pos, null)
      return false
    }
    return true
  })
  return segs
}

// A note or a manual break splits searchable text, but does not start a paragraph.
// Disable only the affected assertions so alternatives, escapes and sets still work.
function paragraphPattern(re, first, last) {
  const src = re.source
  if ((first || !src.includes('^')) && (last || !src.includes('$'))) return re
  let pattern = '',
    inSet = false
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    // A dollar sign can also occur in a named capture or its backreference.
    if (!inSet && (src.startsWith('(?<', i) || src.startsWith('\\k<', i))) {
      const name = src.slice(i + 3).match(/^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*>/u)
      if (name) {
        pattern += src.slice(i, i + 3) + name[0]
        i += 2 + name[0].length
        continue
      }
    }
    if (c === '\\') {
      pattern += c + src[++i]
      continue
    }
    if (c === '[') inSet = true
    if (c === ']') inSet = false
    pattern += !inSet && ((c === '^' && !first) || (c === '$' && !last)) ? '(?!)' : c
  }
  return pattern === src ? re : new RegExp(pattern, re.flags)
}

const literalNumbers = q => q.replace(/\^\^|\^(?=\d)/g, '^^')

export function search(doc, q, o, meta = docState.meta) {
  // חיפוש לפי עיצוב (findformat.js): בלי טקסט – קטעי הטקסט שבעיצוב; עם טקסט – רק תוצאות שכולן בעיצוב
  const fmt = fmtActive(o.fmt) ? o.fmt : null
  if (!q && !fmt) return []
  const inFormat = hits =>
    !fmt
      ? hits
      : hits.filter(h => (o.full ? matchesLook(doc, h, fmt, meta) : matchesFormat(doc, h.from, h.to, fmt, meta)))
  if (!q) return withSections(doc, (o.full ? lookRuns : formatRuns)(doc, fmt, meta, o.notes))
  if (needsWords(q, o)) {
    let hits = wordSearch(doc, q, o, normalize, NIK)
    // ‎^2‏ הוא קוד, אבל גם חזקה: כשהקוד לא נמצא מחפשים את מה שכתוב
    if (!hits.length && !o.wild && /\^\d/.test(q)) hits = wordSearch(doc, literalNumbers(q), o, normalize, NIK)
    return withSections(doc, inFormat(hits))
  }
  // סימנים מיוחדים (^p וכו') – חיפוש על טקסט רציף של פסקאות סמוכות (findspecial.js)
  const special = !o.regex && hasFindSpecial(q)
  const hits = special ? specialSearch(doc, q, o, normalize, NIK) : []
  const segs = special ? [] : segments(doc, o.notes)
  let re = null
  if (o.regex) {
    try {
      re = new RegExp(q, (o.full ? 'dg' : 'g') + (o.cs ? '' : 'i'))
    } catch (e) {
      return []
    }
  }
  const nq = normalize(q, o).out
  if (!special && !re && !nq) return []
  const patterns = []
  for (const s of segs) {
    const n = re ? { out: s.text, map: s.text.split('').map((_, i) => i) } : normalize(s.text, o)
    const H = n.out
    const found = []
    if (re) {
      const key = (s.first ? 1 : 0) + (s.last ? 2 : 0)
      const pattern = (patterns[key] ??= paragraphPattern(re, s.first, s.last))
      pattern.lastIndex = 0
      let m
      while ((m = pattern.exec(H))) {
        if (!m[0].length) {
          pattern.lastIndex++
          continue
        }
        found.push([m.index, m.index + m[0].length, m.indices?.slice(1)])
      }
    } else {
      let i = H.indexOf(nq)
      while (i >= 0) {
        found.push([i, i + nq.length])
        i = H.indexOf(nq, i + nq.length)
      }
    }
    for (const [a, b, groups] of found) {
      if ((o.prefix || o.suffix) && !edgesOk(H, a, b, o)) continue
      if (o.word) {
        const before = H[a - 1],
          after = H[b]
        if ((before && /[\p{L}\p{M}\p{N}_]/u.test(before)) || (after && /[\p{L}\p{M}\p{N}_]/u.test(after))) continue
      }
      const fromI = n.map[a],
        toI = n.map[b - 1]
      // הרחבה לסימני ניקוד שאחרי התו האחרון
      let endI = toI + 1
      while (endI < s.text.length && NIK.test(s.text[endI])) endI++
      const from = s.posMap[fromI],
        to = (s.posMap[endI - 1] || s.posMap[toI]) + 1
      const ctxA = Math.max(0, fromI - 25),
        ctxB = Math.min(s.text.length, endI + 25)
      hits.push({
        from,
        to,
        nid: s.nid,
        ...(groups && {
          // קבוצה שנגמרת בסוף ההתאמה כוללת גם את הניקוד שצורף אליה, אחרת ההחלפה מוחקת אותו
          groups: groups.map(g =>
            g && g[1] > g[0] ? [s.posMap[g[0]], g[1] === b ? to : s.posMap[g[1] - 1] + 1] : null
          )
        }),
        pre: s.text.slice(ctxA, fromI).replace(/￼/g, ''),
        match: s.text.slice(fromI, endI),
        post: s.text.slice(endI, ctxB).replace(/￼/g, '')
      })
    }
  }
  return withSections(doc, inFormat(hits))
}

function withSections(doc, hits) {
  hits.sort((x, y) => x.from - y.from)
  // שם הפרק (הכותרת האחרונה לפני כל תוצאה)
  const heads = []
  doc.forEach((n, pos) => {
    if (n.type.name === 'heading') heads.push([pos, n.textContent])
  })
  let hi = -1
  for (const h of hits) {
    while (hi + 1 < heads.length && heads[hi + 1][0] <= h.from) hi++
    h.section = hi >= 0 ? heads[hi][1] : ''
  }
  return hits
}
