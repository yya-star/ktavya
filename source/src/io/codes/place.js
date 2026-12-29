// @ts-check
// שיבוץ ביאורים שהוקלדו בקובץ נפרד: כל ביאור נכנס לטקסט כהערה, לפי הסימן, הסעיף והדיבור המתחיל שלו (codes/match.js).
// שום ביאור לא נמחק: דיבור שלא נמצא מונח במקום משוער, ומה שאין לו סימן או סעיף בטקסט נכתב בסוף החיבור. שניהם נרשמים
import { Fragment } from 'prosemirror-model'
import { schema } from '../../doc/schema.js'
import { adoptTextStyles, textStyleOf } from '../../doc/textstyles.js'
import { gematria, newId } from '../../util.js'
import { hebValue } from '../mergedocx.js'
import { align, wordsIn } from './match.js'
import { flatText, textblocks } from './scan.js'

const WORD = /^(סימן|סי['׳]|סעיף|סע['׳]|ס["״']{1,2}'?ק)(?=\s)/
const WEAK = 1.5 // ציון של התאמה חלקית: מילה דומה, או רק חלק מהמילים
const TITLE = 40 // שורה ראשונה קצרה מזה, לפני הסימן הראשון, היא שם הביאור
const { heading, paragraph, note, hard_break } = schema.nodes

/** @typedef {{ doc: any, name?: string, textStyles?: Record<string, any>, labels?: Map<number, { text: string, size: number }> }} Part
 * @typedef {{ sys: string, name?: string, parts: Part[] }} Notes
 * @typedef {{ kind: 'siman' | 'seif' | 'item', value: number, text: string }} Mark
 * @typedef {{ siman: number | null, seif: number | null, where: string, num: number | null, label: string, lemma: string, content: any[] }} Item */

/** המספר של סימן, סעיף או ס״ק: "סימן קכ״ח", "ב", "12". בלי המילה – רק כשאין שם דבר מלבד המספר
 * @param {string} text @returns {{ word: string, value: number, rest: string } | null} */
export function numberOf(text) {
  const t = text.trim(),
    word = t.match(WORD)?.[0] || '',
    [, token, rest] = t.slice(word.length).match(/^\s*(\S+)\s*(.*)$/s) || []
  if (!token || (!word && rest)) return null
  const clean = token.replace(/[^א-ת\d"'׳״]/g, ''),
    value = /^\d+$/.test(clean) ? +clean : /\d/.test(clean) ? null : hebValue(clean)
  return value ? { word, value, rest } : null
}

/** מה פותחת הפסקה: סימן, סעיף או ס״ק. inner – מה מסמן מספר בלי מילה לידו, בתוך סימן
 * @param {any} node @param {{ text: string } | undefined} label @param {'seif' | 'item'} inner @param {boolean} inSiman
 * @returns {Mark | null} */
function markOf(node, label, inner, inSiman) {
  const own = label ? label.text : node.textContent,
    n = numberOf(own)
  if (!n) return null
  const text = own.trim().replace(/[.:]$/, '')
  if (label) return { kind: /^סע/.test(n.word) ? 'seif' : inner, value: n.value, text }
  // פסקה רגילה פותחת סעיף רק כשכתוב בה "סעיף ב" ותו לא
  if (node.type !== heading && (!n.word || n.rest)) return null
  const kind = !n.word
    ? inSiman
      ? 'seif'
      : 'siman'
    : /^סי/.test(n.word)
      ? 'siman'
      : /^סע/.test(n.word)
        ? 'seif'
        : 'item'
  return { kind, value: n.value, text }
}

/** הסעיפים שבטקסט, עם המילים של כל אחד @param {Part[]} parts */
function sectionsOf(parts) {
  const out = []
  /** @type {any} */
  let now = null
  const open = (siman, seif, level) => out.push((now = { siman, seif, level, words: [], last: null }))
  parts.forEach(({ doc, labels }, part) =>
    doc.forEach((node, _, index) => {
      if (!node.isTextblock) return
      const label = labels?.get(index),
        mark = markOf(node, label, 'seif', now?.siman != null)
      if (mark?.kind === 'siman') return open(mark.value, null, node.attrs.level || 0)
      if (mark?.kind === 'seif') open(now?.siman ?? null, mark.value, now?.level || 0)
      if (node.type === heading || (mark && !label)) return
      if (!now) open(null, null, 0)
      const skip = label?.size || 0
      now.last = { part, index, end: node.content.size }
      for (const w of wordsIn(flatText(node))) if (w.at >= skip) now.words.push({ ...w, part, index })
    })
  )
  return out
}

const marked = n => n.isText && n.marks.some(m => m.type.name === 'bold' || m.type.name === 'wchar')
/** הדיבור המתחיל: מה שמודגש בראש הביאור, ואם אין – עד הנקודה הראשונה @param {any[]} content */
export function lemmaOf(content) {
  const first = content.findIndex(n => n.isText && /[א-ת]/.test(n.text))
  if (first < 0) return ''
  if (marked(content[first])) {
    let out = ''
    for (const n of content.slice(first)) {
      if (n.isText && n.text.trim() && !marked(n)) break
      if (n.isText) out += n.text
    }
    return out.trim()
  }
  const text = content.map(n => (n.isText ? n.text : ' ')).join(''),
    end = text.search(/[.:–]|\s-\s/)
  return text
    .slice(0, end > 0 ? end : undefined)
    .trim()
    .split(/\s+/)
    .slice(0, 6)
    .join(' ')
}

const inline = node => node.content.content.slice()
/** @param {Part[]} parts @returns {{ items: Item[], loose: any[][], title: string }} */
function itemsOf(parts) {
  /** @type {Item[]} */
  const items = []
  const loose = []
  let title = ''
  for (const { doc, labels } of parts) {
    // שורות של טבלה או רשימה בתוך ביאור נכנסות אליו כשורות
    const lines = []
    doc.forEach((node, _, index) => {
      for (const block of node.isTextblock ? [node] : node.isAtom ? [] : textblocks(node))
        lines.push({ block, label: block === node ? labels?.get(index) : undefined })
    })
    let siman = null,
      seif = null,
      where = ''
    /** @type {Item | null} */
    let now = null
    const marks = lines.map(({ block, label }) => {
      const m = markOf(block, label, 'item', siman != null)
      if (m?.kind === 'siman') siman = m.value
      // אות שאינה מספר קריא פותחת ביאור בכל זאת
      return m || (label ? { kind: 'item', value: 0, text: label.text } : null)
    })
    siman = null
    const numbered = marks.some(m => m?.kind === 'item'),
      structured = marks.some(Boolean),
      led = lines.some(({ block }, i) => !marks[i] && block.type !== heading && startsMarked(block))
    lines.forEach(({ block, label }, i) => {
      const mark = marks[i]
      let content = inline(block)
      if (mark && mark.kind !== 'item') {
        if (mark.kind === 'siman') {
          siman = mark.value
          seif = null
          where = named('סימן', mark.text)
        } else {
          seif = mark.value
          where = where.replace(/ ?סעיף.*$/, '') + (where ? ' ' : '') + named('סעיף', mark.text)
        }
        now = null
        if (!label) return
      }
      if (label) content = block.content.cut(label.size).content.slice()
      else if (mark) content = []
      if (!mark && !block.textContent.trim() && !content.some(n => !n.isText && n.type !== hard_break)) return
      if (!mark && siman == null && seif == null && structured && !now) {
        // לפני הסימן הראשון: שם הביאור, או הקדמה
        if (!title && !loose.length && block.textContent.length <= TITLE) title = block.textContent.trim()
        else loose.push(content)
        return
      }
      if (block.type === heading && !mark) return void loose.push(content)
      const starts = mark ? mark.kind === 'item' || !numbered : !now || (!numbered && (!led || startsMarked(block)))
      if (starts) {
        now = {
          siman,
          seif,
          where,
          num: (mark?.kind === 'item' && mark.value) || null,
          label: mark?.kind === 'item' ? named('ס״ק', mark.text) : '',
          lemma: '',
          content
        }
        items.push(now)
      } else if (now) now.content.push(...(now.content.length ? [hard_break.create()] : []), ...content)
    })
  }
  for (const item of items) item.lemma = lemmaOf(item.content)
  return { items, loose, title }
}
const startsMarked = block => {
  let first = null
  block.forEach(n => (first ||= n.isText && !n.text.trim() ? null : n))
  return !!first && marked(first)
}
const named = (word, text) => (WORD.test(text) ? text : word + ' ' + text)

/** @param {Part[]} mains הטקסט @param {Notes[]} notes הביאורים, לכל סוג הערה @param {{ before?: boolean }} [opts] before – הציון לפני המילה
 * @returns {{ docs: any[], issues: string[], placed: number, guessed: number, left: number, systems: Record<string, { title: string, reset: string | null }> }} */
export function placeNotes(mains, notes, { before = false } = {}) {
  const sections = sectionsOf(mains),
    /** @type {Map<string, { at: number, node: any }[]>} */
    inserts = new Map(),
    issues = [],
    ends = [],
    /** @type {Record<string, { title: string, reset: string | null }>} */
    systems = {}
  let placed = 0,
    guessed = 0,
    left = 0
  for (const { sys, name, parts } of notes) {
    const { items, loose, title } = itemsOf(parts),
      who = name || title || parts[0]?.name || sys
    const say = (item, what) =>
      issues.push([who, [item.where, item.label].filter(Boolean).join(' '), what].filter(Boolean).join(' · '))
    const quote = item => (item.lemma ? '"' + item.lemma.slice(0, 50) + '" ' : '')
    systems[sys] = { title, reset: resetOf(items, sections) }

    const put = (item, words, i, last) => {
      const w = words[i],
        spot = w || last,
        at = w ? (before ? w.at : w.end) : last.end,
        key = spot.part + ':' + spot.index
      if (!inserts.has(key)) inserts.set(key, [])
      inserts.get(key)?.push({ at, node: note.create({ id: newId('n'), sys }, Fragment.fromArray(item.content)) })
      placed++
    }
    /** @type {Item[]} */
    let carried = []
    let cursor = 0
    const full = items.filter(item => {
      if (item.content.some(n => !n.isText || n.text.trim())) return true
      say(item, 'ביאור ריק בקובץ')
      return false
    })
    for (let a = 0; a < full.length || carried.length;) {
      const head = carried[0] || full[a]
      let z = a
      while (z < full.length && full[z].siman === head.siman && full[z].seif === head.seif) z++
      const group = [...carried, ...full.slice(a, z)]
      carried = []
      a = z
      const same = s => s.siman === head.siman && (head.seif == null || s.seif === head.seif)
      let found = sections.findIndex((s, i) => i >= cursor && same(s))
      if (found < 0) found = sections.findIndex(same)
      let target = found < 0 ? [] : [sections[found]]
      if (found >= 0) cursor = found
      if (found < 0 || head.seif == null) {
        // בלי סעיף, או סעיף שאינו בטקסט – מחפשים בכל הסימן
        const all = sections.filter(s => s.siman === head.siman || head.siman == null)
        if (found < 0 && all.length)
          say(head, 'הסעיף לא נמצא בטקסט, ולכן החיפוש היה בכל הסימן (' + count(group.length) + ')')
        target = all
      }
      const words = target.flatMap(s => s.words),
        last = [...target].reverse().find(s => s.last)?.last
      if (!last) {
        say({ ...head, label: '' }, 'לא נמצא בטקסט, ולכן נכתב בסוף החיבור (' + count(group.length) + ')')
        left += group.length
        ends.push({ title: who + (head.where ? ' · ' + head.where : ''), list: group.map(g => g.content) })
        continue
      }
      let got = align(
        words.map(w => w.text),
        group.map(g => g.lemma)
      )
      let list = group
      // ביאורים בסוף הסעיף שמתאימים דווקא לסעיף הבא: כותרת הסעיף הוקלדה בקובץ מאוחר מדי
      let tail = got.length
      while (tail && got[tail - 1].at == null) tail--
      const next = target.length === 1 ? sections[sections.indexOf(target[0]) + 1] : null
      if (tail < list.length && next?.siman === head.siman && next.seif != null && next.words.length) {
        const rest = list.slice(tail),
          hit = align(
            next.words.map(w => w.text),
            rest.map(g => g.lemma)
          )
        if (hit.filter(h => h.at != null).length * 2 >= hit.length) {
          say(rest[0], 'מכאן שייך לסעיף הבא, ששם נמצא הדיבור (' + count(rest.length) + ')')
          carried = rest.map(g => ({ ...g, seif: next.seif, where: moved(g.where, next.seif) }))
          list = list.slice(0, tail)
          got = got.slice(0, tail)
        }
      }
      let prev = -1
      list.forEach((item, k) => {
        const { at, score } = got[k]
        let i = at
        if (i == null) {
          const after = got.slice(k + 1).find(g => g.at != null)?.at
          i = Math.min(prev + 1, after ?? words.length - 1, words.length - 1)
          guessed++
          say(item, quote(item) + 'לא נמצא בטקסט, והציון הונח במקום משוער')
        } else if (score < WEAK) say(item, quote(item) + 'נמצא בהתאמה חלקית, ליד "' + around(words, i) + '"')
        if (i >= 0) prev = i
        put(item, words, i, last)
      })
    }
    issues.push(...numbering(full, who, systems[sys].reset))
    if (loose.length) {
      left += loose.length
      issues.push(who + ' · טקסט שאינו שייך לסימן נכתב בסוף החיבור')
      ends.push({ title: who, list: loose })
    }
  }
  const docs = mains.map(({ doc }, part) =>
    doc.copy(
      Fragment.fromArray(
        doc.content.content.map((node, index) => {
          const list = inserts.get(part + ':' + index)
          return list ? node.copy(insertAll(node.content, list)) : node
        })
      )
    )
  )
  if (ends.length) {
    const end = docs.length - 1,
      block = (type, attrs, content) => type.create({ id: newId('b'), ...attrs }, content)
    docs[end] = docs[end].copy(
      docs[end].content.append(
        Fragment.fromArray([
          block(heading, { level: 2, numbered: false }, schema.text('ביאורים שלא נמצא מקומם')),
          ...ends.flatMap(e => [
            block(heading, { level: 3, numbered: false }, schema.text(e.title)),
            ...e.list.map(content => block(paragraph, {}, Fragment.fromArray(content)))
          ])
        ])
      )
    )
  }
  return { docs, issues, placed, guessed, left, systems }
}
const count = n => (n === 1 ? 'ביאור אחד' : n + ' ביאורים')
const moved = (where, seif) => where.replace(/ ?סעיף.*$/, '') + ' סעיף ' + gematria(seif)
const around = (words, i) =>
  words
    .slice(i, i + 3)
    .map(w => w.raw)
    .join(' ')

function insertAll(content, list) {
  let out = Fragment.empty,
    at = 0
  // הסדר בין ביאורים באותו מקום נשאר כמו שנכנסו
  for (const { at: to, node } of list.map((x, i) => ({ ...x, i })).sort((a, b) => a.at - b.at || a.i - b.i)) {
    out = out.append(content.cut(at, to)).addToEnd(node)
    at = to
  }
  return out.append(content.cut(at))
}

/** המספור מתחיל מחדש בכל סימן? לפי המספרים שהוקלדו @param {Item[]} items @param {any[]} sections */
function resetOf(items, sections) {
  const list = items.filter(x => x.num != null)
  let turns = 0,
    back = 0
  for (let i = 1; i < list.length; i++)
    if (list[i].siman !== list[i - 1].siman) {
      turns++
      if (/** @type {number} */ (list[i].num) <= /** @type {number} */ (list[i - 1].num)) back++
    }
  const level = sections.find(s => s.siman != null)?.level
  return turns && back >= turns * 0.6 && level >= 1 && level <= 3 ? 'h' + level : null
}

/** מספרים שחסרים או כפולים בקובץ: הציון ברושם ממוספר לבד, ולכן ממנו והלאה המספר יהיה אחר
 * @param {Item[]} items @param {string} who @param {string | null} reset */
function numbering(items, who, reset) {
  const out = []
  let expected = 0,
    siman = null
  for (const item of items) {
    if (item.num == null) {
      expected++
      continue
    }
    if (item.siman !== siman) {
      siman = item.siman
      expected = reset ? 1 : item.num
    }
    if (item.num !== expected && item.num !== 1) {
      const missing = item.num - expected
      out.push(
        [who, [item.where, item.label].filter(Boolean).join(' ')].join(' · ') +
          ' · ' +
          (missing > 0 ? 'חסר לפניו ' + (missing === 1 ? 'מספר אחד' : missing + ' מספרים') : 'המספר כבר היה') +
          ' בקובץ, והמספור האוטומטי ישתנה מכאן'
      )
    }
    expected = item.num + 1
  }
  return out
}

/** סגנונות הטקסט של כל הקבצים ברשימה אחת: סגנונות באותו שם הם סגנון אחד @param {Part[]} parts @returns {Record<string, any>} */
export function shareStyles(parts) {
  const pool = { styles: { wchars: {} } }
  for (const part of parts) {
    const ids = adoptTextStyles(pool, part.textStyles || {}, Object.keys(part.textStyles || {}))
    const fix = node => {
      if (node.isText) {
        const id = ids.get(textStyleOf(node.marks))
        return id ? node.mark(schema.marks.wchar.create({ id }).addToSet(node.marks)) : node
      }
      return node.childCount ? node.copy(Fragment.fromArray(node.content.content.map(fix))) : node
    }
    part.doc = fix(part.doc)
  }
  for (const part of parts) part.textStyles = pool.styles.wchars
  return pool.styles.wchars
}
