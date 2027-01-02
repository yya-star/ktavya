// @ts-check
// פסקה של Word שתמונה או מעבר עמוד שבתוכה חילקו אותה בפתיחה לכמה בלוקים (io/docx/wordpara.js). כשלא נגעו באף אחד מהם
// היא נשמרת כמו שהייתה בקובץ, עם כל מה שרושם לא מציג: צורות, SmartArt והמקום המדויק של התמונה
import { changeSig, nodeSig } from '../wordimport.js'
import { elementText } from '../../io/docx/xmltext.js'
import { serialize } from './contentPatch.js'

// מעבר עמוד שבתוך תיבת טקסט אינו מחלק את הפסקה
const INNER = /<(w:drawing|w:pict|w:object|mc:AlternateContent)\b[\s\S]*?<\/\1>/g,
  BREAK = /<w:br\b[^>]*\bw:type="page"[^>]*>/g

const isBreak = n => n.type.name === 'page_break'

/** @param {any} x @param {Parted} rec @param {number} k */
const same = (x, rec, k) =>
  x.attrs.id === rec.ids[k] && nodeSig(x) === rec.sigs[k] && changeSig(x) === (rec.tcs?.[k] || '')

/** @typedef {{ ids: string[], sigs: string[], tcs?: string[], xml: string, after?: string, records?: any[][] }} Parted
 * after – הפסקה שלפניה בקובץ; records – הרשומה של כל חלק (חסרים בטיוטה מגרסה קודמת)
 * @param {import('prosemirror-model').Node} doc @param {Record<string, Parted>} [parted]
 * @returns {Map<any, { xml: string, nodes: any[] } | null>} מה לכתוב במקום כל בלוק כזה: הראשון בשם כולם, והשאר כלום */
export function partedParagraphs(doc, parted = {}) {
  const whole = new Map()
  /** @param {import('prosemirror-model').Node} parent */
  const visit = parent =>
    parent.children.forEach((n, i) => {
      const rec = parted[n.attrs.id]
      if (!rec) return n.isTextblock ? undefined : visit(n)
      const now = parent.children.slice(i, i + rec.ids.length)
      if (now.length === rec.ids.length && now.every((x, k) => same(x, rec, k)))
        now.forEach((x, k) => whole.set(x, k ? null : { xml: rec.xml, nodes: now }))
    })
  if (Object.keys(parted).length) visit(doc)
  return whole
}

/** הסימניות של כל חלקי הפסקה, כל אחת סביב החלק שלה: הפניה לעמוד של טקסט שאחרי מעבר עמוד מראה את העמוד שלו
 * @param {{ xml: string, nodes: any[] }} paragraph @param {number} head סוף המאפיינים של הפסקה, או 0 כשאין לה
 * @param {(id: string) => string[]} around פתיחה וסגירה של הסימניות לבלוק */
export function partedTargets({ xml, nodes }, head, around) {
  const end = xml.lastIndexOf('</w:p>'),
    breaks = [...xml.replace(INNER, x => ' '.repeat(x.length)).matchAll(BREAK)],
    found = breaks.length === nodes.filter(isBreak).length,
    /** @type {{ from: number, to: number, open: string, close: string }[]} */
    parts = [{ from: head || xml.indexOf('>') + 1, to: end, open: '', close: '' }]
  for (const n of nodes) {
    if (found && isBreak(n)) {
      const m = breaks[parts.length - 1]
      parts[parts.length - 1].to = m.index
      parts.push({ from: m.index + m[0].length, to: end, open: '', close: '' })
    }
    const [open, close] = around(n.attrs.id),
      part = parts[parts.length - 1]
    part.open += open
    part.close += close
  }
  let out = '',
    done = 0
  /** @param {number} at @param {string} marks @param {boolean} inRun */
  const put = (at, marks, inRun) => {
    out += xml.slice(done, at) + (inRun && marks ? splitRun(xml, at, marks) : marks)
    done = at
  }
  parts.forEach((part, i) => {
    put(part.from, part.open, i > 0)
    put(part.to, part.close, i < parts.length - 1)
  })
  return out + xml.slice(done)
}

/** סימניות לא עומדות בתוך run, ולכן הוא נסגר לפניהן ונפתח אחריהן @param {string} xml @param {number} at @param {string} marks */
function splitRun(xml, at, marks) {
  const start = Math.max(xml.lastIndexOf('<w:r>', at), xml.lastIndexOf('<w:r ', at)),
    open = /^<w:r\b[^>]*>/.exec(xml.slice(start, at))?.[0] || '<w:r>',
    rest = xml.slice(start + open.length, at)
  return '</w:r>' + marks + open + (/^<w:rPr[\s/>]/.test(rest) ? elementText(rest, 'w:rPr') : '')
}

// ---------- פסקה כזו שנערכה ----------
const WRAPS = ['r', 'hyperlink', 'ins', 'del', 'moveFrom', 'moveTo', 'smartTag', 'dir', 'bdo']
const child = (/** @type {Element} */ el, /** @type {string} */ name) =>
  [...el.children].find(c => c.localName === name) || null

/** חותך את הפסקה לפני האלמנט, ומחזיר את הילד שלה שמתחיל בו. מה שהאלמנט עומד בתוכו נחלק לשניים
 * @param {Element} p @param {Element} el */
function cutBefore(p, el) {
  let at = el
  while (at.parentElement && at.parentElement !== p) {
    const parent = at.parentElement,
      props = ['rPr', 'smartTagPr'].map(name => child(parent, name)).find(Boolean) || null
    if (at.previousElementSibling && at.previousElementSibling !== props) {
      // ההמשך הוא העותק: מה שכבר נחתך לפניו ממשיך להתחיל באותו אלמנט
      const rest = /** @type {Element} */ (parent.cloneNode(false))
      if (props) rest.append(props.cloneNode(true))
      /** @type {ChildNode | null} */
      let next = at
      while (next) {
        const moved = next
        next = next.nextSibling
        rest.append(moved)
      }
      parent.after(rest)
      at = rest
    } else at = parent
  }
  return at
}
/** מה שאחרי האלמנט, או null כשהוא האחרון @param {Element} p @param {Element} el */
function cutAfter(p, el) {
  /** @type {Element | null} */
  let at = el
  while (at && at !== p && !at.nextElementSibling) at = at.parentElement
  return at && at !== p && at.nextElementSibling ? cutBefore(p, at.nextElementSibling) : null
}

/** הרשומה של כל חלק, כמו של פסקה שעומדת לבדה: לפיה עריכה בחלק אחד משנה בקובץ רק מה שנערך
 * @param {Element} paragraph @param {{ el: Element, text: boolean }[]} splits מה שחילק אותה, והאם יש אחריו טקסט
 * @param {any[]} blocks @param {(node: any, xml: Element) => any[]} record
 * @returns {any[][] | undefined} undefined כשהמעבר עומד בתוך מבנה שאי אפשר לחלק */
export function partRecords(paragraph, splits, blocks, record) {
  const copy = /** @type {Element} */ (paragraph.cloneNode(true)),
    from = [...paragraph.getElementsByTagName('*')],
    to = [...copy.getElementsByTagName('*')],
    /** @type {{ xml: Element[] }[]} */
    parts = [{ xml: [] }],
    props = child(copy, 'pPr')
  let text = blocks.length - splits.length - splits.filter(s => s.text).length > 0
  /** @type {(Element | null)[]} */
  const starts = []
  for (const split of splits) {
    let el = to[from.indexOf(split.el)]
    for (let up = el?.parentElement; up && up !== copy; up = up.parentElement)
      if (up.localName === 'AlternateContent') el = up
    for (let up = el?.parentElement; up && up !== copy; up = up.parentElement)
      if (!WRAPS.includes(up.localName)) return undefined
    if (!el) return undefined
    const start = cutBefore(copy, el)
    starts.push(start, cutAfter(copy, el))
  }
  // חלק בלי טקסט משלו (סימנייה או התחלה של שדה) שייך למעבר שלידו
  let part = parts[0],
    k = 0
  const next = () => parts.push((part = { xml: [] }))
  for (const el of [...copy.children]) {
    if (el === props) continue
    while (k < starts.length && starts[k] === el) {
      const opens = k % 2 === 0
      if (opens ? text : splits[(k - 1) / 2].text) next()
      if (opens) text = true
      k++
    }
    while (k < starts.length && starts[k] === null) k++
    part.xml.push(el)
  }
  if (parts.length !== blocks.length) return undefined
  const plain = /** @type {Element | null} */ (props?.cloneNode(true) || null)
  for (const name of ['sectPr', 'pPrChange']) plain && child(plain, name)?.remove()
  return parts.map(({ xml }, i) => {
    const p = /** @type {Element} */ (copy.cloneNode(false)),
      own = i === parts.length - 1 ? props : plain
    if (own) p.append(own.cloneNode(true))
    p.append(...xml)
    return record(blocks[i], p)
  })
}

/** הרשומות של הפסקאות, עם החלקים של כל פסקה מחולקת שנערכה במקומם בקובץ
 * @param {any} pkg @param {Map<any, any>} whole מה ש־partedParagraphs החזירה @returns {Record<string, any[]>} */
export function withParts(pkg, whole) {
  const orig = pkg.orig || {},
    kept = new Set([...whole.keys()].map(n => n.attrs.id)),
    /** @type {any[]} */
    parted = Object.values(pkg.parted || {}),
    edited = new Set(parted.filter(p => p.records && !kept.has(p.ids[0])))
  if (!edited.size) return orig
  /** @type {Record<string, any[]>} */
  const out = {},
    /** @type {Map<string, any[]>} */
    behind = new Map()
  for (const part of parted) behind.set(part.after, [...(behind.get(part.after) || []), part])
  const add = (/** @type {string} */ id) => {
    for (const part of behind.get(id) || []) {
      if (edited.has(part))
        part.ids.forEach((/** @type {string} */ own, /** @type {number} */ i) => (out[own] = part.records[i]))
      add(part.ids.at(-1))
    }
  }
  add('')
  for (const id in orig) {
    out[id] = orig[id]
    add(id)
  }
  return out
}

/** חלקים שעדיין עומדים זה אחרי זה נכתבים שוב כפסקה אחת, כמו שהיו בקובץ. חלק שהעיצוב שלו השתנה נשאר פסקה לעצמו
 * @param {string[]} blocks מה שנכתב לכל בלוק @param {readonly any[]} nodes @param {any} pkg @param {Map<any, any>} whole
 * @param {string} root תג הפתיחה של document.xml */
export function joinParts(blocks, nodes, pkg, whole, root) {
  const index = new Map(nodes.map((n, i) => [n.attrs.id, i]))
  for (const part of /** @type {any[]} */ (Object.values(pkg.parted || {}))) {
    if (!part.records || whole.has(nodes[index.get(part.ids[0]) ?? -1])) continue
    /** @type {{ i: number, p: Element, look: string, text: boolean } | null} */
    let last = null
    for (const id of part.ids) {
      const i = index.get(id),
        p = i != null && nodes[i].attrs.sect == null ? single(blocks[i], root) : null
      if (i == null || !p) {
        last = null
        continue
      }
      const props = child(p, 'pPr'),
        isText = !isBreak(nodes[i]),
        look = props ? lookOf(props) : ''
      if (last && last.i + 1 === i && (!last.text || !isText || last.look === look) && !sectionOf(last.p)) {
        const content = [...last.p.childNodes].filter(c => /** @type {Element} */ (c).localName !== 'pPr'),
          first = last
        // המאפיינים הם של הטקסט, גם כשעיצבו אותו ולמעבר העמוד שאחריו נשארו המאפיינים שהיו בקובץ
        if (!isText) {
          const had = child(first.p, 'pPr')
          if (had || first.text) props?.remove()
          if (had) p.prepend(p.ownerDocument.importNode(had, true))
        }
        const at = child(p, 'pPr')?.nextSibling ?? (child(p, 'pPr') ? null : p.firstChild)
        for (const c of content) p.insertBefore(p.ownerDocument.importNode(c, true), at)
        blocks[i] = serialize(p, root)
        blocks[first.i] = ''
        last = { i, p, look: isText || !first.text ? look : first.look, text: isText || first.text }
      } else last = { i, p, look, text: isText }
    }
  }
}
const sectionOf = (/** @type {Element} */ p) => {
  const props = child(p, 'pPr')
  return !!props && !!child(props, 'sectPr')
}
/** המראה של הפסקה, בלי סוף המקטע @param {Element} props */
function lookOf(props) {
  const copy = /** @type {Element} */ (props.cloneNode(true))
  for (const name of ['sectPr', 'pPrChange']) child(copy, name)?.remove()
  return new XMLSerializer().serializeToString(copy)
}
/** @param {string} xml @param {string} root @returns {Element | null} null כשזו אינה פסקה אחת */
function single(xml, root) {
  if (!/^<w:p[\s>]/.test(xml)) return null
  const doc = new DOMParser().parseFromString(root + xml + '</w:document>', 'application/xml'),
    { children } = doc.documentElement
  return children.length === 1 && children[0].localName === 'p' ? children[0] : null
}
