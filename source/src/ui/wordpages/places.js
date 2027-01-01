// @ts-check
// "עמודי Word": איזו פסקה בעמוד היא איזו פסקה במסמך, ואיזו אות היא איזה מקום בה.
// המנוע קורא את הקובץ שנכתב מהמסמך, ולכן הפסקאות באותו סדר. לפעמים יש ביניהן פסקה שיש רק באחד מהם
// (למשל בטבלה שנשמרת כמו במקור), ואז ממשיכים מהפסקה הבאה שהטקסט שלה זהה.
// בתצוגה בלי סימוני שינויים (editor/track/display.js) מה שמוסתר אינו בקובץ, ופסקה שהסוף שלה מוסתר מחוברת לבאה אחריה.
import { display, isShownOut } from '../../editor/track/display.js'

/**
 * @typedef {import('prosemirror-model').Node} PMNode
 * @typedef {{ path: number[], text: string, objects: string[], spots?: { text: string, at: number[] } }} PagePara
 * @typedef {{ nodes: PMNode[], starts: number[], start: number, size: number }} DocPara
 */

/** סימן של דבר שאינו אות: ציון הערה, תמונה */
export const THING = '\ufffc'
const LOOK_AHEAD = 60

/** @typedef {{ text: string, at: number[], view: string }} Spots */
/** @type {WeakMap<PMNode, Spots>} */
const spots = new WeakMap()
/** הטקסט של פסקה כמו שהמנוע רואה אותו, והמקום של כל תו בה @param {PMNode} node */
export function spotsOf(node) {
  const view = display()
  let s = spots.get(node)
  if (s?.view === view) return s
  let text = ''
  /** @type {number[]} */
  const at = []
  node.forEach((c, offset) => {
    if (isShownOut(c)) return
    if (c.isText) for (let i = 0; i < /** @type {string} */ (c.text).length; i++) at.push(offset + i)
    else at.push(offset)
    text += c.isText ? c.text : c.type.name === 'hard_break' ? '\n' : THING
  })
  at.push(node.content.size)
  s = { text, at, view }
  spots.set(node, s)
  return s
}
/** כמו spotsOf, גם כשהפסקה שבעמוד היא כמה פסקאות במסמך @param {DocPara} para */
function spotsIn({ nodes, starts, start }) {
  if (nodes.length === 1) return spotsOf(nodes[0])
  const parts = nodes.map(spotsOf)
  return {
    text: parts.map(p => p.text).join(''),
    at: parts.flatMap((p, i) => (i < parts.length - 1 ? p.at.slice(0, -1) : p.at).map(x => x + starts[i] - start))
  }
}

/** שורות של טבלה שבתוך תא עומדות בעורך בפסקה אחת, אבל בקובץ אין שם פסקה @param {PMNode} node */
export function holdsRows(node) {
  for (let i = 0; i < node.childCount; i++) if (node.child(i).attrs.grid) return true
  return false
}

/** הפסקאות של הגוף, בלי אלה שבתוך הערות @param {PMNode} doc */
export function docParas(doc) {
  /** @type {DocPara[]} */
  const out = []
  /** @type {PMNode | null} */
  let open = null // הסוף של הפסקה הקודמת מוסתר
  doc.descendants((node, pos, parent) => {
    if (!node.isTextblock) return !node.isLeaf && !isShownOut(node)
    const last = out[out.length - 1]
    if (open && open === parent) {
      last.nodes.push(node)
      last.starts.push(pos + 1)
      last.size = pos + 1 + node.content.size - last.start
    } else out.push({ nodes: [node], starts: [pos + 1], start: pos + 1, size: node.content.size })
    open = isShownOut(node) ? parent : null
    return false
  })
  return out
}

/** מה שרואים בפסקה שבמנוע, והמקום של כל תו בה. סימנייה לא נראית, ולשדה יש טקסט משלו @param {PagePara} p */
function pageSpots(p) {
  if (p.spots) return p.spots
  let text = ''
  /** @type {number[]} */
  const at = []
  let k = 0
  for (let i = 0; i < p.text.length; i++) {
    const seen = p.text[i] === THING ? p.objects[k++] || '' : p.text[i]
    for (let n = 0; n < seen.length; n++) at.push(i)
    text += seen
  }
  at.push(p.text.length)
  return (p.spots = { text, at })
}

/** לפי מה מזהים פסקה: רווחים ותמונות נכתבים לפעמים אחרת @param {string} text */
const sign = text => text.replace(/[\s\ufffc]+/g, '')

/** מקום בטקסט אחד, כמקום בטקסט השני של אותה פסקה. כשהם שונים – לפי מה שזהה בתחילה ובסוף
 * @param {string} from @param {string} to @param {number} i */
function across(from, to, i) {
  if (from === to) return i
  let a = 0
  while (a < from.length && a < to.length && from[a] === to[a]) a++
  if (i <= a) return i
  let z = 0
  while (z < from.length - a && z < to.length - a && from[from.length - 1 - z] === to[to.length - 1 - z]) z++
  return from.length - i <= z ? to.length - (from.length - i) : Math.min(i, to.length - z)
}

/** זוגות של פסקאות שהטקסט שלהן יחיד בשני הצדדים, בסדר עולה בשניהם (הסדרה הארוכה ביותר)
 * @param {string[]} a @param {string[]} b @returns {[number, number][]} */
function anchors(a, b) {
  const once = (/** @type {string[]} */ list) => {
    const at = new Map()
    list.forEach((t, i) => t && at.set(t, at.has(t) ? -1 : i))
    return at
  }
  const inB = once(b)
  /** @type {[number, number][]} */
  const pairs = []
  for (const [t, i] of once(a)) {
    const j = inB.get(t)
    if (i >= 0 && j >= 0) pairs.push([i, j])
  }
  pairs.sort((p, q) => p[0] - q[0])
  /** @type {number[]} */
  const tails = []
  /** @type {number[]} */
  const before = []
  pairs.forEach(([, j], k) => {
    let lo = 0,
      hi = tails.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (pairs[tails[mid]][1] < j) lo = mid + 1
      else hi = mid
    }
    before[k] = lo ? tails[lo - 1] : -1
    tails[lo] = k
  })
  const out = []
  for (let k = tails.length ? tails[tails.length - 1] : -1; k >= 0; k = before[k]) out.push(pairs[k])
  return out.reverse()
}

/** הפסקה שאחריה @param {number[]} path */
const nextTo = path => [...path.slice(0, -1), path[path.length - 1] + 1]

export class Places {
  /** @param {PMNode} doc @param {[number[], string, string[]][]} pages */
  constructor(doc, pages) {
    /** @type {PagePara[]} */
    this.pages = pages.map(([path, text, objects]) => ({ path, text, objects }))
    this.index()
    this.take(doc)
    this.pair()
  }

  /** אחרי שינוי בתוך פסקה: אותן פסקאות, במקום חדש @param {PMNode} doc */
  take(doc) {
    this.doc = doc
    this.paras = docParas(doc)
  }

  /** טקסט שהוקלד או נמחק בפסקה @param {number} j @param {number} off @param {number} del @param {string} text */
  type(j, off, del, text) {
    const page = this.pages[j]
    page.text = page.text.slice(0, off) + text + page.text.slice(off + del)
    page.spots = undefined
  }

  /** Enter: סוף הפסקה הופך לפסקה חדשה אחריה. false כשהפסקה שבעמוד אינה פסקה אחת במסמך @param {number} j @param {number} off */
  split(j, off) {
    const { path, text, objects } = this.pages[j],
      k = this.toDoc[j]
    if (!(k >= 0) || this.paras[k].nodes.length > 1) return false
    const before = text.slice(0, off).split(THING).length - 1
    this.shift(path, 1)
    this.pages.splice(
      j,
      1,
      { path, text: text.slice(0, off), objects: objects.slice(0, before) },
      { path: nextTo(path), text: text.slice(off), objects: objects.slice(before) }
    )
    this.toPage = this.toPage.map(x => (x > j ? x + 1 : x))
    this.toPage.splice(k + 1, 0, j + 1)
    this.toDoc = this.toDoc.map(x => (x > k ? x + 1 : x))
    this.toDoc.splice(j + 1, 0, k + 1)
    this.index()
    return true
  }
  /** הפסקה הבאה מתחברת לזו. false כשאינה הבאה גם בעמוד וגם במסמך @param {number} j */
  join(j) {
    const a = this.pages[j],
      b = this.pages[j + 1],
      k = this.toDoc[j]
    if (!(k >= 0) || this.toDoc[j + 1] !== k + 1 || b?.path.join() !== nextTo(a.path).join()) return false
    if (this.paras[k].nodes.length > 1 || this.paras[k + 1].nodes.length > 1) return false
    this.pages.splice(j, 2, { path: a.path, text: a.text + b.text, objects: [...a.objects, ...b.objects] })
    this.shift(b.path, -1)
    this.toPage.splice(k + 1, 1)
    this.toPage = this.toPage.map(x => (x > j ? x - 1 : x))
    this.toDoc.splice(j + 1, 1)
    this.toDoc = this.toDoc.map(x => (x > k ? x - 1 : x))
    this.index()
    return true
  }
  /** המקומות של מה שעומד אחרי הפסקה באותו גוף או תא, גם בתוך טבלה שעומדת שם @param {number[]} path @param {number} by */
  shift(path, by) {
    const d = path.length - 1
    for (const p of this.pages)
      if (p.path[d] > path[d] && path.every((x, i) => i === d || p.path[i] === x))
        p.path = p.path.map((x, i) => (i === d ? x + by : x))
  }
  index() {
    this.byPath = new Map(this.pages.map((p, i) => [p.path.join(), i]))
  }

  pair() {
    const a = this.paras.map(p => sign(spotsIn(p).text)),
      b = this.pages.map(p => sign(pageSpots(p).text))
    /** @type {number[]} */
    this.toPage = a.map(() => -1)
    /** @type {number[]} */
    this.toDoc = b.map(() => -1)
    // פסקאות שהטקסט שלהן מופיע פעם אחת בכל צד קובעות, וביניהן הולכים צעד אחר צעד
    let i = 0,
      j = 0
    for (const [x, y] of [...anchors(a, b), [a.length, b.length]]) {
      this.pairPart(a, b, i, x, j, y)
      i = x
      j = y
    }
  }
  /** הפסקאות שמ־i עד ii במסמך, מול אלה שמ־j עד jj במנוע
   * @param {string[]} a @param {string[]} b @param {number} i @param {number} ii @param {number} j @param {number} jj */
  pairPart(a, b, i, ii, j, jj) {
    while (i < ii && j < jj) {
      // השורות של טבלה שבתוך תא הן בעורך פסקה אחת. היא עומדת מול הפסקה הראשונה של הטבלה, והשאר בלי מקום במסמך
      if (!a[i] && this.pages[j].path.length > 1 && !holdsRows(this.paras[i].nodes[0]) && this.inner(i, j)) {
        j++
        continue
      }
      if (a[i] !== b[j]) {
        const step = this.nextSame(a, b, i, ii, j, jj)
        // אין המשך זהה בקרוב: אותה פסקה, והטקסט שלה נכתב בקובץ קצת אחרת
        if (step && (step[0] || step[1])) {
          i += step[0]
          j += step[1]
          continue
        }
      }
      this.toPage[i] = j
      this.toDoc[j] = i
      i++
      j++
    }
  }
  /** הפסקה שבמנוע נמצאת בטבלה פנימית יותר מזו שבמסמך. בנתיב: מקום בגוף, ואז שורה, תא ומקום בתא לכל טבלה
   * @param {number} i @param {number} j */
  inner(i, j) {
    const $p = /** @type {PMNode} */ (this.doc).resolve(this.paras[i].start)
    let tables = 0
    for (let d = $p.depth; d > 0; d--) if ($p.node(d).type.spec.tableRole === 'table') tables++
    return (this.pages[j].path.length - 1) / 3 > tables
  }
  /** הצעד הקצר ביותר לשתי פסקאות זהות. פסקה ריקה אינה סימן
   * @param {string[]} a @param {string[]} b @param {number} i @param {number} ii @param {number} j @param {number} jj */
  nextSame(a, b, i, ii, j, jj) {
    for (let far = 1; far <= LOOK_AHEAD; far++)
      for (let x = 0; x <= far; x++) {
        const y = far - x
        if (i + x < ii && j + y < jj && a[i + x] && a[i + x] === b[j + y]) return x === y ? [0, 0] : [x, y]
      }
    return null
  }

  /** הפסקה שבה מקום במסמך @param {number} pos */
  paraAt(pos) {
    let lo = 0,
      hi = this.paras.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (this.paras[mid].start <= pos) lo = mid
      else hi = mid - 1
    }
    return this.paras.length ? lo : -1
  }

  /** @param {number} pos @returns {{ path: number[], off: number } | null} */
  toPages(pos) {
    const k = this.paraAt(pos)
    if (k < 0) return null
    // פסקה שאין לה מקום בעמודים: הקרובה שלפניה
    let p = k
    while (p > 0 && this.toPage[p] < 0) p--
    const page = this.pages[this.toPage[p]]
    if (!page) return null
    if (p !== k) return { path: page.path, off: page.text.length }
    const { start, size } = this.paras[k],
      { text, at } = spotsIn(this.paras[k]),
      inside = Math.max(0, Math.min(size, pos - start))
    let i = at.findIndex(x => x >= inside)
    if (i < 0) i = text.length
    const there = pageSpots(page),
      j = across(text, there.text, i)
    // מיד אחרי האות הקודמת, ולפני סימנייה שעומדת אחריה
    const off = j > 0 && there.at[j - 1] !== there.at[j] ? there.at[j - 1] + 1 : there.at[j]
    return { path: page.path, off }
  }

  /** המקום בעמודים של תמונה או ציור שעומדים ב־pos. תמונה בפסקה משלה אינה פסקה של טקסט, והיא נמצאת לפי הסדר בין הפסקאות
   * @param {number} pos @returns {{ path: number[], off: number } | null} */
  objectSpot(pos) {
    const node = this.doc.nodeAt(pos)
    if (!node) return null
    if (node.isInline) {
      const spot = this.toPages(pos),
        page = spot && this.pages[/** @type {number} */ (this.byPath.get(spot.path.join()))]
      if (!spot || !page) return null
      // לפני הציור יכולה לעמוד סימנייה, שאינה במסמך
      const off = page.text.indexOf(THING, spot.off)
      return off < 0 ? null : { path: spot.path, off }
    }
    const k = this.paraAt(pos),
      before = k >= 0 && this.paras[k].start <= pos ? k : -1,
      spots = this.loneSpots(before),
      i = this.loneNodes(before).indexOf(pos)
    return i < 0 || this.loneNodes(before).length !== spots.length ? null : spots[i]
  }
  /** @param {number[]} path @param {number} off @returns {number | null} */
  objectAt(path, off) {
    const j = this.byPath.get(path.join())
    if (j == null) return null
    if (this.toDoc[j] >= 0) {
      const pos = this.toDocument(path, off)
      for (const at of pos == null ? [] : [pos, pos - 1])
        if (at >= 0 && /^(word_object|inline_image)$/.test(this.doc.nodeAt(at)?.type.name || '')) return at
      return null
    }
    let p = j
    while (p >= 0 && this.toDoc[p] < 0) p--
    const before = p < 0 ? -1 : this.toDoc[p],
      nodes = this.loneNodes(before),
      spots = this.loneSpots(before),
      i = spots.findIndex(s => s.path.join() === path.join())
    return i < 0 || nodes.length !== spots.length ? null : nodes[i]
  }
  /** המקומות של תמונות בפסקה משלהן, מהפסקה הזאת ועד הבאה @param {number} k */
  loneNodes(k) {
    const from = k < 0 ? 0 : this.paras[k].start + this.paras[k].size,
      to = this.paras[k + 1]?.start ?? this.doc.content.size
    /** @type {number[]} */
    const found = []
    this.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === 'image' && pos >= from && pos < to) found.push(pos)
      return !node.isTextblock
    })
    return found
  }
  /** @param {number} k */
  loneSpots(k) {
    const out = []
    for (let j = k < 0 ? 0 : this.toPage[k] + 1; j < this.pages.length && this.toDoc[j] < 0; j++) {
      const page = this.pages[j],
        off = page.text.indexOf(THING)
      if (off >= 0 && page.objects.includes(THING)) out.push({ path: page.path, off })
    }
    return out
  }

  /** @param {number[]} path @param {number} off @returns {number | null} */
  toDocument(path, off) {
    const j = this.byPath.get(path.join())
    if (j == null) return null
    let p = j
    while (p > 0 && this.toDoc[p] < 0) p--
    const para = this.paras[this.toDoc[p]]
    if (!para) return null
    // טקסט שהעורך אינו מחזיק כטקסט (תיבת טקסט, טבלה בתוך תא): אין שם מקום לסמן
    if (p !== j) return sign(pageSpots(this.pages[j]).text) ? null : para.start + para.size
    const { text, at } = spotsIn(para),
      there = pageSpots(this.pages[j]),
      i = there.at.findIndex(x => x >= off)
    return para.start + at[Math.min(at.length - 1, across(there.text, text, i < 0 ? there.text.length : i))]
  }
}
