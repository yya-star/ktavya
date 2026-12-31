// @ts-check
// ההבדלים בין מקור לנוסח מתוקן, כרשימת עריכות במקומות של המקור: מה נמחק, מה נוסף ואיפה, ומה נשאר בעיצוב אחר. עריכות של
// כמה מתקנים על אותו מקור מצטרפות זו לזו בלי חישוב מחדש (build.js).
import { changedAttrs, marksKey, plainText } from './format.js'
import { normalizer, tokensOf } from './tokens.js'
import { targetOf } from './ids.js'
import { runsOf } from './sequence.js'
import { groupPairs, pairRows, pairUnits, unitOf } from './units.js'
import { isWhole } from '../track/marks.js'

/** @typedef {import('./tokens.js').Token} Token */
/** עריכה בתוך פסקה או ביאור, מ־from עד to: del – נמחק; parts – נוסף, וכל חלק אחרי הראשון פותח פסקה שהמאפיינים שלה ב־heads;
 * look – אותו טקסט כמו שהוא במתוקן; comments – הערות מגיה שיש במתוקן על מה שנשאר
 * @typedef {{ from: number, to: number, del?: boolean, parts?: any[][], heads?: any[], look?: any[], comments?: any[] }} Edit */
/** הבדל בעיצוב בלבד, לסיכום @typedef {{ kind: string, text: string, attrs?: string[] }} Restyle */
/** צד בהשוואה: המסמך והיעדים שאפשר להפנות אליהם @typedef {{ doc: any, meta: any, targets: Map<string, string> }} Side */

const COMMENT = 'comment'

/** @param {any} doc @returns {Map<string, string>} לכל מזהה – התחלת הטקסט שלו */
export function targetsOf(doc) {
  const out = new Map()
  doc.descendants(node => {
    if (node.attrs.id) out.set(node.attrs.id, node.type.name + ' ' + node.textContent.slice(0, 120))
  })
  return out
}

const systemName = (side, id) => side.meta.systems?.find(s => s.id === id)?.name || id

export class Diff {
  /** @param {Side} base @param {Side} rev @param {import('./tokens.js').Options} options */
  constructor(base, rev, options) {
    this.base = base
    this.rev = rev
    this.options = options
    this.unit = unitOf(normalizer({ ...options, ignoreSpace: true }))
    /** @type {Map<number, Edit[]>} לפי המקום של הפסקה או הביאור */
    this.lines = new Map()
    /** @type {Map<number, any[]>} בלוקים שנוספו לפני המקום הזה */
    this.inserts = new Map()
    /** @type {Set<number>} בלוקים שנמחקו, ופסקאות שהסוף שלהן נמחק */
    this.gone = new Set()
    /** @type {Set<number>} מתוכם – הפסקאות שנמחקו כולן */
    this.removed = new Set()
    /** @type {Map<number, any>} הצומת המתאים במתוקן, כשהמאפיינים שלו שונים */
    this.looks = new Map()
    /** @type {[string, string][]} מזהה במקור ומזהה במתוקן */
    this.pairs = []
    /** @type {Restyle[]} */
    this.restyled = []
    /** @type {(() => void)[]} פסקאות שעוד לא הושוו */
    this.queue = []
  }

  /** @param {() => Promise<void> | void} pause */
  async run(pause) {
    this.blocks(this.base.doc, 0, this.rev.doc)
    for (const job of this.queue) {
      job()
      await pause()
    }
    this.queue = []
    return this
  }

  /** הבלוקים שבתוך שני צמתים מתאימים @param {any} a @param {number} start תחילת התוכן של a @param {any} b
   * @param {{ first?: boolean, loose?: boolean }} [how] first – הבלוק הראשון בשניהם מתאים תמיד */
  blocks(a, start, b, { first = false, loose = false } = {}) {
    const skip = first ? 1 : 0,
      olds = a.children.slice(skip),
      news = b.children.slice(skip),
      at = [start + (first ? a.firstChild.nodeSize : 0)]
    for (const node of olds) at.push(at.at(-1) + node.nodeSize)
    if (first) this.line([{ node: a.firstChild, pos: start }], [b.firstChild])
    const A = olds.map(this.unit),
      B = news.map(this.unit)
    const pairs = pairUnits(A, B, loose).filter(
      ([i, j]) => olds[i].type.name !== 'table' || pairRows(olds[i], news[j], this.unit).length
    )
    let i = 0,
      j = 0
    for (const { a0, a1, b0, b1 } of [
      ...groupPairs(A, B, pairs),
      { a0: olds.length, a1: olds.length, b0: news.length, b1: news.length }
    ]) {
      for (; i < a0; i++) this.remove(olds[i], at[i])
      if (b0 > j) this.inserts.set(at[a0], news.slice(j, b0))
      if (a0 === olds.length) break
      if (a0 === a1 && b0 === b1) this.same(olds[a0], at[a0], news[b0])
      else
        this.line(
          olds.slice(a0, a1 + 1).map((node, k) => ({ node, pos: at[a0 + k] })),
          news.slice(b0, b1 + 1)
        )
      i = a1 + 1
      j = b1 + 1
    }
  }

  /** @param {any} node @param {number} pos */
  remove(node, pos) {
    if (isWhole(node)) this.gone.add(pos)
    else if (node.isTextblock) {
      this.gone.add(pos)
      this.removed.add(pos)
      if (node.content.size) this.edit(pos, { from: pos + 1, to: pos + 1 + node.content.size, del: true })
    } else node.forEach((child, offset) => this.remove(child, pos + 1 + offset))
  }

  /** @param {number} pos @param {Edit} edit */
  edit(pos, edit) {
    if (!this.lines.has(pos)) this.lines.set(pos, [])
    this.lines.get(pos).push(edit)
  }

  /** אותו בלוק בשני המסמכים @param {any} a @param {number} pos @param {any} b */
  same(a, pos, b) {
    const { name } = a.type
    if (a.isTextblock) return this.line([{ node: a, pos }], [b])
    this.restyle(a, pos, b)
    if (a.isLeaf) return
    if (name !== 'table')
      return this.blocks(a, pos + 1, b, { first: name === 'list_item', loose: name.startsWith('table_') })
    const starts = [pos + 1]
    for (const row of a.children) starts.push(starts.at(-1) + row.nodeSize)
    let i = 0,
      j = 0
    for (const [x, y] of [...pairRows(a, b, this.unit), [a.childCount, b.childCount]]) {
      for (; i < x; i++) this.gone.add(starts[i])
      if (y > j) this.inserts.set(starts[x], b.children.slice(j, y))
      if (x < a.childCount) this.row(a.child(x), starts[x], b.child(y))
      i = x + 1
      j = y + 1
    }
  }

  row(a, pos, b) {
    this.restyle(a, pos, b)
    a.forEach((cell, offset, k) => this.same(cell, pos + 1 + offset, b.child(k)))
  }

  /** @param {any} a @param {number} pos @param {any} b */
  restyle(a, pos, b) {
    if (a.attrs.id && b.attrs.id) this.pairs.push([a.attrs.id, b.attrs.id])
    if (a.hasMarkup(b.type, b.attrs, b.marks)) return
    this.looks.set(pos, b)
    const attrs = changedAttrs(a, b),
      { name } = a.type
    if (!attrs.length) return
    const kind = a.isTextblock
      ? 'paragraph'
      : name.startsWith('table')
        ? 'table'
        : name.endsWith('_list')
          ? 'list'
          : name === 'image' || name === 'note'
            ? name
            : 'other'
    this.restyled.push({ kind, text: plainText(a), attrs })
  }

  /** @param {{ node: any, pos: number }[]} olds @param {any[]} news אחד מהם באורך 1 */
  line(olds, news) {
    this.restyle(olds[0].node, olds[0].pos, news[0])
    // פסקאות שהתאחדו: גם אם מהראשונה לא נשאר דבר, מה שנשאר נראה כמו במתוקן
    for (const { pos } of olds.slice(1)) this.looks.set(pos, { attrs: { ...news[0].attrs, id: null } })
    if (olds.length > 1 || news.length > 1 || !olds[0].node.content.eq(news[0].content))
      this.queue.push(() => this.words(olds, news))
  }

  /** @param {{ node: any, pos: number }[]} olds @param {any[]} news */
  words(olds, news) {
    // המקומות במתוקן הם בתוך התוכן של כל פסקה; owner – לאיזו פסקה האיבר שייך
    /** @param {any[]} nodes @param {(i: number) => number} start @param {Side} side @param {string} end */
    const all = (nodes, start, side, end) =>
      nodes.flatMap((node, owner) => {
        const list = tokensOf(node, start(owner), this.options, child => this.atomKey(child, side)).map(t => ({
          ...t,
          owner
        }))
        const from = start(owner) + node.content.size
        if (owner < nodes.length - 1)
          list.push({ key: end, from, to: from, light: false, space: false, end: true, owner })
        return list
      })
    const a = all(
        olds.map(o => o.node),
        i => olds[i].pos + 1,
        this.base,
        '\u0002a'
      ),
      b = all(news, () => 0, this.rev, '\u0002b')
    this.matchNotes(a, b)
    const restyled = []
    for (const run of runsOf(a, b)) {
      const was = a.slice(run.a0, run.a1),
        now = b.slice(run.b0, run.b1)
      if (run.same) was.forEach((token, k) => this.keep(olds, news, token, now[k], restyled))
      else if (this.options.ignoreSpace && [...was, ...now].every(token => token.space))
        this.spaces(olds, news, a, run, was, now)
      else this.change(olds, news, a, run, was, now)
    }
    if (restyled.length) this.restyled.push({ kind: 'text', text: restyled.join('').replace(/\s+/g, ' ').trim() })
  }

  /** אילו ביאורים בפסקה הם אותו ביאור: לפי הטקסט שלהם @param {Token[]} a @param {Token[]} b */
  matchNotes(a, b) {
    const notes = (list, side) => {
      const own = list.filter(token => token.note)
      return {
        own,
        units: own.map(({ note }) => ({ ...this.unit(note), kind: 'note ' + systemName(side, note.attrs.sys) }))
      }
    }
    const old = notes(a, this.base),
      now = notes(b, this.rev)
    old.own.forEach((token, i) => (token.key = '\u0001old' + i))
    now.own.forEach((token, i) => (token.key = '\u0001new' + i))
    for (const [i, j] of pairUnits(old.units, now.units, true)) old.own[i].key = now.own[j].key = '\u0001note' + i
  }

  /** מה ששווה בשני הצדדים */
  keep(olds, news, was, now, restyled) {
    if (was.end) return
    if (was.note) {
      this.line([{ node: was.note, pos: was.from }], [now.note])
      return
    }
    const { node, pos } = olds[was.owner],
      old = node.content.cut(was.from - pos - 1, was.to - pos - 1),
      look = news[now.owner].content.cut(now.from, now.to)
    if (old.eq(look)) return
    const marked = child => child.marks.filter(m => m.type.name === COMMENT)
    const known = new Set(old.content.flatMap(marked).map(m => m.attrs.id)),
      comments = look.content.flatMap(marked).filter(m => !known.has(m.attrs.id))
    this.edit(pos, { from: was.from, to: was.to, look: look.content, ...(comments.length && { comments }) })
    const last = restyled.at(-1)
    if (marksKey(old) !== marksKey(look)) restyled.push(old.textBetween(0, old.size, '', ' '))
    else if (last && last !== '… ') restyled.push('… ')
  }

  /** רווחים שלא מתחשבים בהם: כמו במתוקן, אם העיצוב לפיו */
  spaces(olds, news, a, run, was, now) {
    const { owner, at } = this.place(olds, a, run),
      { pos } = olds[owner],
      look = now.flatMap(token => news[token.owner].content.cut(token.from, token.to).content)
    if (!was.length) this.edit(pos, { from: at, to: at, look })
    was.forEach((token, k) => this.edit(pos, { from: token.from, to: token.to, look: k ? [] : look }))
  }

  /** המקום שאחרי מה שנמחק, ובלי מחיקה – לפני מה שנשאר */
  place(olds, a, run) {
    const last = run.a1 > run.a0 ? a[run.a1 - 1] : null
    if (last?.end) return { owner: last.owner + 1, at: olds[last.owner + 1].pos + 1 }
    if (last) return { owner: last.owner, at: last.to }
    const next = a[run.a0]
    if (next) return { owner: next.owner, at: next.from }
    const owner = olds.length - 1
    return { owner, at: olds[owner].pos + 1 + olds[owner].node.content.size }
  }

  change(olds, news, a, run, was, now) {
    olds.forEach(({ pos }, owner) => {
      const own = was.filter(token => token.owner === owner),
        text = own.filter(token => !token.end)
      if (text.length) this.edit(pos, { from: text[0].from, to: text.at(-1).to, del: true })
      if (own.length > text.length) this.gone.add(pos)
    })
    if (!now.length) return
    const { owner, at } = this.place(olds, a, run)
    /** @type {any[][]} */
    const parts = [[]],
      heads = []
    let open = null
    const close = () => {
      if (open) parts.at(-1).push(...news[open.owner].content.cut(open.from, open.to).content)
      open = null
    }
    for (const token of now)
      if (token.end) {
        close()
        heads.push(news[token.owner + 1])
        parts.push([])
      } else if (open) open.to = token.to
      else open = { owner: token.owner, from: token.from, to: token.to }
    close()
    this.edit(olds[owner].pos, { from: at, to: at, parts, heads })
  }

  /** @param {any} node @param {Side} side */
  atomKey(node, side) {
    const { name } = node.type,
      { cache, n, to, ...attrs } = node.attrs // cache ו־n מחושבים מחדש
    if (name !== 'xref') return name + JSON.stringify(attrs)
    const other = side === this.base ? this.rev : this.base,
      [field, id] = targetOf(to || '')
    const target = other.targets.has(id) ? id : side.targets.get(id) || id
    return name + JSON.stringify([attrs, field, target])
  }
}
