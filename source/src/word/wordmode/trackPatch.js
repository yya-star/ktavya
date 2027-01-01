// @ts-check
// מעקב אחר שינויים במסמך Word פתוח. הטקסט נכתב לתוך הפסקה המקורית בלי קשר למעקב (contentPatch.js), וכאן כל ריצה, סוף פסקה
// ושורת טבלה מקבלים את w:ins ו־w:del לפי הסימנים שבמסמך. שינוי שלא נגעו בו, גם הזזה (w:moveFrom), נשאר כמו שהיה
import { readChange, rowsChange, stampOf } from '../../io/docx/track.js'
import { child } from '../../io/docx/parts.js'
import { changeOf, KINDS } from '../../editor/track/marks.js'
import { rowsIn } from '../tableobject.js'
import { changeSig } from '../wordimport.js'
import { ParagraphPatch, inside, is, newItems, readUnits, serialize } from './contentPatch.js'

/** @typedef {import('../../editor/track/marks.js').BlockChange} Change */
const WRAPPERS = { ins: ['ins', 'moveTo'], del: ['del', 'moveFrom'] },
  ALL = [...WRAPPERS.ins, ...WRAPPERS.del],
  NO_NAME = 'מגיה'
const ERASED = { t: 'delText', instrText: 'delInstrText' },
  RESTORED = { delText: 't', delInstrText: 'instrText' }

/** @param {Change | null} change */
const key = change =>
  KINDS.map(kind => (change?.[kind] ? [change[kind].author || '', change[kind].date || ''].join('|') : '')).join('/')
/** @param {any} node @returns {Change} */
const wantedOf = node =>
  Object.fromEntries(KINDS.flatMap(kind => (changeOf(node, kind) ? [[kind, changeOf(node, kind)]] : [])))
/** @param {Element} el @returns {Change} */
function actualOf(el) {
  /** @type {Change} */
  const out = {}
  for (const kind of KINDS) {
    const at = WRAPPERS[kind].map(name => inside(el.parentElement, name)).find(Boolean)
    if (at) out[kind] = stampOf(at)
  }
  return out
}

export class TrackPatch {
  /** @param {string} root תג הפתיחה של document.xml @param {string} body */
  constructor(root, body) {
    this.root = root
    this.ids = [...body.matchAll(/<w:(?:ins|del|moveFrom|moveTo)\b[^>]*\bw:id="(\d+)"/g)].reduce(
      (n, m) => Math.max(n, +m[1]),
      900000
    )
    /** עטיפות שנוצרו עכשיו: ריצות רצופות של אותו שינוי נכנסות לאחת @type {WeakMap<Element, { key: string, inner: Element }>} */
    this.made = new WeakMap()
  }

  /** @param {string} xml @param {string} [root] */
  parse(xml, root = this.root) {
    const doc = new DOMParser().parseFromString(root + xml + '</w:document>', 'application/xml')
    return doc.getElementsByTagName('parsererror').length ? null : doc.documentElement
  }

  /** פסקה שנכתבה, עם השינויים שבמסמך @param {string} xml @param {any} node @param {string} [root]
   * @returns {string | null} null – המבנה לא מוכר */
  paragraph(xml, node, root = this.root) {
    const [p, ...more] = this.parse(xml, root)?.children || []
    if (!is(p, 'p') || more.length) return null
    const done = this.content(p, node)
    if (done == null) return null
    return (node.isTextblock && this.end(p, node.attrs.tc)) || done ? serialize(p, root) : xml
  }

  /** רק סוף הפסקה @param {string} xml @param {any} node */
  ending(xml, node) {
    const p = this.parse(xml)?.firstElementChild
    return p && this.end(p, node.attrs.tc) ? serialize(p, this.root) : xml
  }

  /** שורה של הערה היא פסקה, והשינוי של סופה רשום על מעבר השורה שאחריה
   * @param {string} xml @param {any} note @param {number} line @param {string} root */
  noteLine(xml, note, line, root) {
    const mark = note.children.filter(c => c.type.name === 'hard_break')[line],
      p = mark && this.parse(xml, root)?.firstElementChild
    return p && this.end(p, wantedOf(mark)) ? serialize(p, root) : xml
  }

  /** שורה של טבלה מורכבת, שנשמרת כאובייקט @param {string} xml @param {any} node */
  row(xml, node) {
    const made = this.parse(xml),
      want = wantedOf(node),
      rows = [...(made?.children || [])].flatMap(el => rowsIn(el, null))
    if (!rows.length || key(rowsChange(rows)) === key(want)) return xml
    for (const row of rows) {
      let props = child(row, 'trPr')
      if (!props) {
        props = made.ownerDocument.createElementNS(row.namespaceURI, 'w:trPr')
        row.insertBefore(props, [...row.children].find(el => !is(el, 'tblPrEx')) || null)
      }
      for (const el of [...props.children]) if (is(el, ...ALL)) el.remove()
      const before = child(props, 'trPrChange') || null
      for (const kind of KINDS) if (want[kind]) props.insertBefore(this.sign(row, kind, want[kind]), before)
      if (!props.children.length) props.remove()
    }
    return [...made.children].map(el => serialize(el, this.root)).join('')
  }

  /** בלוק שכולו נוסף או נמחק: תמונה, מעבר עמוד @param {string} xml @param {any} node */
  block(xml, node) {
    const made = this.parse(xml)
    if (!made) return xml
    for (const p of made.children) {
      if (!is(p, 'p')) continue
      for (const run of [...p.getElementsByTagName('w:r')]) if (!inner(run)) this.settle(run, node.attrs.tc || {})
      this.end(p, node.attrs.tc)
    }
    return [...made.children].map(el => serialize(el, this.root)).join('')
  }

  /** @param {Element} p @param {any} node @returns {boolean | null} האם השתנה משהו */
  content(p, node) {
    const { items, where } = newItems([node])
    const units = readUnits(p, items, true)
    if (!units) return null
    const patch = new ParagraphPatch(p, units, null, false, [])
    const wanted = where.map(w => wantedOf(node.childAfter(w.from).node)),
      keys = wanted.map(key)
    for (let i = items.length - 1; i > 0; i--) if (keys[i] !== keys[i - 1]) patch.cutAt(i)
    const uniform = (from, to) => keys.slice(from, to).every(k => k === keys[from])
    let changed = false
    const settle = (el, want) => {
      if (key(actualOf(el)) !== key(want)) this.settle(el, want)
      // ריצה חדשה יכלה להיכתב לתוך מחיקה שכבר קיימת, או להיות מועתקת מתוכה
      else if (inside(el.parentElement, 'moveFrom') || !retag(el, !!inside(el.parentElement, 'del'))) return
      changed = true
    }
    for (const unit of patch.units) {
      // גבול של פסקה בהערה (notePatch.js)
      if (is(unit.el, 'br') && unit.el.getAttribute('w:type') === 'ktPara') continue
      const whole = unit.whole
      if (!whole) settle(patch.holder(unit), wanted[unit.at])
      else if (uniform(unit.at, unit.at + unit.size)) {
        const runs = [...whole.getElementsByTagName('w:r')].filter(r => !inner(r))
        for (const el of is(whole, 'sdt', 'fldSimple', 'ruby') && runs.length ? runs : [patch.holder(unit)])
          settle(el, wanted[unit.at])
      }
    }
    // שדה שכל מה שהוא מציג נמחק, נמחק איתו
    for (const f of patch.fields) {
      const same = f.to > f.from && uniform(f.from, f.to),
        change = part => key(actualOf(inside(part, 'r') || part)),
        // בשדה שאינו בעצמו שינוי, קוד שנוסף או נמחק הוא החלפה של הכתובת, והיא לא שייכת לטקסט
        readdressed = change(f.parts[0]) === key({}) && !(same && wanted[f.from].del)
      for (const part of f.parts) {
        const run = inside(part, 'r')
        if (readdressed && change(part) !== key({})) continue
        if (run && (same || actualOf(run).del)) settle(run, same ? wanted[f.from] : {})
      }
    }
    return changed
  }

  /** @param {Element} el ריצה, או נוסחה @param {Change} want */
  settle(el, want) {
    for (let at = this.wrapper(el); at; at = this.wrapper(el)) this.release(el, at)
    retag(el, !!want.del)
    if (!want.ins && !want.del) return
    const near = el.previousElementSibling,
      before = near && this.made.get(near)
    if (before?.key === key(want)) return void before.inner.append(el)
    let outer = null,
      innerMost = null
    for (const kind of KINDS) {
      if (!want[kind]) continue
      const made = this.sign(el, kind, want[kind])
      if (innerMost) innerMost.append(made)
      else outer = made
      innerMost = made
    }
    el.replaceWith(outer)
    innerMost.append(el)
    this.made.set(outer, { key: key(want), inner: innerMost })
  }

  /** @param {Element} el */
  wrapper(el) {
    let at = el.parentElement
    while (at && !is(at, 'p') && !is(at, ...ALL)) at = at.parentElement
    return is(at, ...ALL) ? at : null
  }

  /** מוציא את הריצה מהשינוי שהיא בתוכו; מה שלפניה ומה שאחריה נשארים בו @param {Element} el @param {Element} from */
  release(el, from) {
    let at = el
    while (at !== from) {
      const parent = at.parentElement
      for (const side of /** @type {const} */ (['previousSibling', 'nextSibling'])) {
        if (!at[side]) continue
        const rest = /** @type {Element} */ (parent.cloneNode(false))
        while (at[side]) side === 'previousSibling' ? rest.prepend(at[side]) : rest.append(at[side])
        if (side === 'nextSibling' && is(rest, ...ALL))
          rest.setAttributeNS(rest.namespaceURI, 'w:id', String(++this.ids))
        parent[side === 'previousSibling' ? 'before' : 'after'](rest)
      }
      at = parent
    }
    from.replaceWith(...from.childNodes)
  }

  /** @param {Element} near @param {'ins' | 'del'} kind @param {{ author: string, date: string }} stamp */
  sign(near, kind, { author, date }) {
    // נוסחה שייכת למרחב שמות אחר
    const ns = near.ownerDocument.documentElement.namespaceURI,
      el = near.ownerDocument.createElementNS(ns, 'w:' + kind)
    el.setAttributeNS(ns, 'w:id', String(++this.ids))
    el.setAttributeNS(ns, 'w:author', author || NO_NAME)
    if (date) el.setAttributeNS(ns, 'w:date', date)
    return el
  }

  /** סוף הפסקה @param {Element} p @param {Change | null} want @returns {boolean} */
  end(p, want) {
    const ns = p.namespaceURI
    let props = child(p, 'pPr'),
      mark = child(props, 'rPr')
    if (key(readChange(mark)) === key(want)) return false
    if (!props) p.prepend((props = p.ownerDocument.createElementNS(ns, 'w:pPr')))
    if (!mark) {
      mark = p.ownerDocument.createElementNS(ns, 'w:rPr')
      props.insertBefore(mark, [...props.children].find(el => is(el, 'sectPr', 'pPrChange')) || null)
    }
    for (const el of [...mark.children]) if (is(el, ...ALL)) el.remove()
    for (const kind of [...KINDS].reverse()) {
      if (!want?.[kind]) continue
      mark.prepend(this.sign(p, kind, want[kind]))
    }
    if (!mark.children.length) mark.remove()
    return true
  }
}

/** ריצה בתוך תיבת טקסט אינה של הפסקה @param {Element} run */
const inner = run => !!inside(run.parentElement, 'r')

/** טקסט שנמחק כתוב בתג אחר. טקסט שבתיבת טקסט אינו של הריצה
 * @param {Element} el @param {boolean} erased @returns {boolean} האם היה מה להחליף */
function retag(el, erased) {
  let found = false
  for (const [from, to] of Object.entries(erased ? ERASED : RESTORED))
    for (const old of [...el.getElementsByTagName('w:' + from)]) {
      if (is(el, 'r') && inside(old, 'r') !== el) continue
      rename(old, 'w:' + to)
      found = true
    }
  return found
}

/** @param {Element} el @param {string} name */
function rename(el, name) {
  const made = el.ownerDocument.createElementNS(el.namespaceURI, name)
  for (const a of el.attributes) made.setAttributeNS(a.namespaceURI, a.name, a.value)
  made.append(...el.childNodes)
  el.replaceWith(made)
}

const signs = /<w:(?:ins|del)\b[^>]*?(?:\/>|><\/w:(?:ins|del)>)/g
/** מאפייני השורה. שורה שנוספה או נמחקה, או שכל הטבלה כזו @param {string} trPr @param {any} row @param {any} table
 * @param {string} was השינוי שהיה רשום בה @param {string} made הרישום החדש */
export function patchRowChange(trPr, row, table, was, made) {
  if (changeSig(row.attrs.tc ? row : table) === (was || '')) return trPr
  const [own, ...old] = trPr.split(/(?=<w:trPrChange\b)/),
    plain = own.replace(signs, '').replace(/<w:trPr\s*\/>/, '')
  if (!plain) return made ? `<w:trPr>${made}</w:trPr>` : ''
  return old.length ? plain + made + old.join('') : plain.replace(/<\/w:trPr>$/, () => made + '</w:trPr>')
}

const BEFORE_TRACK =
  'writeProtection view zoom removePersonalInformation removeDateAndTime doNotDisplayPageBoundaries displayBackgroundShape printPostScriptOverText printFractionalCharacterWidth printFormsData embedTrueTypeFonts embedSystemFonts saveSubsetFonts saveFormsData mirrorMargins alignBordersAndEdges bordersDoNotSurroundHeader bordersDoNotSurroundFooter gutterAtTop hideSpellingErrors hideGrammaticalErrors activeWritingStyle proofState formsDesign attachedTemplate linkStyles stylePaneFormatFilter stylePaneSortMethod documentType mailMerge revisionView'.split(
    ' '
  )
/** האם Word ירשום שינויים בקובץ @param {string} settings @param {boolean} on */
export function patchTrackSetting(settings, on) {
  const tag = /<w:trackRevisions\b[^>]*\/>/.exec(settings)?.[0],
    was = !!tag && !/w:val="(?:0|false|off)"/.test(tag)
  if (was === on) return settings
  const plain = settings.replace(/<w:trackRevisions\b[^>]*\/>/, '')
  if (!on) return plain
  const head = new RegExp(
    `^[\\s\\S]*?<w:settings\\b[^>]*>(?:\\s*<w:(${BEFORE_TRACK.join('|')})\\b(?:[^>]*/>|[\\s\\S]*?</w:\\1>))*`
  )
  return plain.replace(head, start => start + '<w:trackRevisions/>')
}
