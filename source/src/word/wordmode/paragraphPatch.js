// Selective updates to paragraphs from a Word file. Formatting a selection
// must not throw away bookmarks, field instructions, section breaks or tabs.
import { hashString } from '../../util.js'
import { serialize } from './contentPatch.js'
import { byRef, slimAttrs, slimJSON } from '../../doc/lateattrs.js'
const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const fields = ['indent', 'indentEnd', 'spaceBefore', 'spaceAfter', 'shade', 'wnum', 'edges', 'noLineNum']
const order =
  'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange'.split(
    ' '
  )
const digest = value => {
  const text = JSON.stringify(value)
  return hashString(text) + ':' + text.length
}

/** מאפיין של העורך ← התגית שלו ב־pPr. מה שכתוב בה מוחלף כולו */
const TAGS = {
  style: 'pStyle',
  keepNext: 'keepNext',
  keepTogether: 'keepLines',
  breakBefore: 'pageBreakBefore',
  widow: 'widowControl',
  wnum: 'numPr',
  noLineNum: 'suppressLineNumbers',
  edges: 'pBdr',
  border: 'pBdr',
  borderColor: 'pBdr',
  shade: 'shd',
  tabs: 'tabs',
  dir: 'bidi',
  ctxSpace: 'contextualSpacing',
  mirror: 'mirrorIndents',
  align: 'jc',
  outline: 'outlineLvl'
}
/** מאפיין ← המידות שלו בתוך ind או spacing. מידה מוחלטת באה גם במקום מידה בתווים או בשורות
 * @type {Record<string, [string, string[], string[]]>} */
const SIZES = {
  indent: ['ind', ['start'], ['left', 'startChars', 'leftChars']],
  indentEnd: ['ind', ['end'], ['right', 'endChars', 'rightChars']],
  firstIndent: ['ind', ['firstLine', 'hanging'], ['firstLineChars', 'hangingChars']],
  spaceBefore: ['spacing', ['before'], ['beforeLines', 'beforeAutospacing']],
  spaceAfter: ['spacing', ['after'], ['afterLines', 'afterAutospacing']],
  lineHeight: ['spacing', ['line', 'lineRule'], []],
  lineExact: ['spacing', ['line', 'lineRule'], []],
  lineMin: ['spacing', ['line', 'lineRule'], []]
}
/** המאפיינים שיש בהם ערך @param {any} node */
function ownAttrs(node) {
  /** @type {Record<string, any>} */
  const out = {}
  const { id, wl, tc, ...rest } = slimAttrs(node.type.name, node.attrs)
  for (const key in rest) if (rest[key] != null) out[key] = rest[key]
  return out
}

/** @param {any} node @param {boolean} [rtl] הפסקה מימין לשמאל ב־Word עצמו, ולא רק על המסך */
export function paragraphSnapshot(node, rtl) {
  const { id, wl, tc, ...other } = slimAttrs(node.type.name, node.attrs)
  const direct = fields.map(name => {
    const value = other[name] ?? null // מאפיין חדש חסר כשאינו בשימוש, וגם בפסקאות שנשמרו לפני שהיה קיים
    delete other[name]
    return value
  })
  return {
    direct,
    other: digest([node.type.name, other]),
    content: digest(byRef(slimJSON(node.content.toJSON()))),
    ...(rtl == null ? {} : { rtl, type: node.type.name, attrs: ownAttrs(node) })
  }
}
const child = (element, name) => Array.from(element.children).find(e => e.namespaceURI === ns && e.localName === name)

function setProperty(props, name, replacement) {
  const old = child(props, name)
  if (old) {
    if (replacement) old.replaceWith(replacement)
    else old.remove()
    return
  }
  if (!replacement) return
  const next = Array.from(props.children).find(
    e => e.namespaceURI === ns && order.indexOf(e.localName) > order.indexOf(name)
  )
  props.insertBefore(replacement, next || null)
}

/** המאפיינים שהשתנו מאז הקריאה, או null כשיש ביניהם מה שאין לו תגית משלו @param {any} node @param {any} original */
function changedAttrs(node, original) {
  const now = ownAttrs(node)
  if (!original.attrs) {
    // מסמך שנשמר בגרסה קודמת: ידוע רק אם היה שינוי במאפיינים האחרים
    const current = paragraphSnapshot(node)
    if (original.other !== current.other) return null
    return new Set(fields.filter((key, i) => (original.direct[i] ?? null) !== current.direct[i]))
  }
  const was = original.attrs,
    changed = new Set(
      [...Object.keys(was), ...Object.keys(now)].filter(k => JSON.stringify(was[k]) !== JSON.stringify(now[k]))
    )
  // הזחה שכובתה: אין לה תגית, וביטולה אינו משנה דבר בקובץ
  if (now.indent2 === false && !was.indent2) changed.delete('indent2')
  // סגנון של כותרת הופך את הפסקה לכותרת בעורך, וב־Word זה הסגנון בלבד
  if (changed.has('style')) for (const key of ['level', 'numbered']) changed.delete(key)
  else if (node.type.name !== original.type) return null
  if (now.breakBefore && now.breakBefore !== 'page') return null
  if (changed.has('dir') && now.align) changed.add('align')
  return [...changed].every(key => key in TAGS || key in SIZES || key === 'cap') ? changed : null
}

/** מאפיינים שהעורך לא מחזיק, ולכן אינם יורדים גם כשהעיצוב של הפסקה נכתב מחדש. סוף המקטע ביניהם */
const UNSEEN =
  'suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN adjustRightInd snapToGrid textDirection textAlignment textboxTightWrap divId cnfStyle rPr sectPr'.split(
    ' '
  )
/** @param {string} generated מאפייני הפסקה שנכתבו מהעורך @param {string} source המאפיינים שבקובץ @param {string} root */
export function keepUnseen(generated, source, root) {
  if (!source || !root || !UNSEEN.some(name => source.includes('<w:' + name))) return generated
  const wrap = (/** @type {string} */ x) => '<w:p>' + x + '</w:p>',
    xml = new DOMParser().parseFromString(root + wrap(generated) + wrap(source) + '</w:document>', 'application/xml')
  const [props, old] = [...xml.documentElement.children].map(p => child(p, 'pPr'))
  if (!props || !old || xml.getElementsByTagName('parsererror').length) return generated
  for (const name of UNSEEN) {
    const own = child(old, name)
    if (own && !child(props, name)) setProperty(props, name, own)
  }
  return serialize(props, root)
}

export function patchParagraph(node, record, root, generated, renderRuns) {
  if (!record?.[3] || !root) return null
  const original = record[3],
    changed = changedAttrs(node, original)
  if (!changed?.size) return null
  const xml = new DOMParser().parseFromString(
    root + record[1] + '<w:p>' + generated + '</w:p></w:document>',
    'application/xml'
  )
  const [p, source] = xml.documentElement.children
  if (p?.localName !== 'p' || source?.localName !== 'p' || xml.getElementsByTagName('parsererror').length)
    throw Error('לא ניתן לשמר את מבנה הפסקה בעת עדכון העיצוב.')
  let props = child(p, 'pPr')
  if (!props) {
    props = xml.createElementNS(ns, 'w:pPr')
    p.prepend(props)
  }
  const desired = child(source, 'pPr')
  for (const tag of new Set([...changed].map(key => TAGS[key]).filter(Boolean)))
    setProperty(props, tag, child(desired, tag))
  // מהמסגרת של אות פותחת משתנה רק הגובה. המרחק מהטקסט והמקום שלה נשארים
  if (changed.has('cap')) {
    const frame = child(props, 'framePr')
    if (frame && node.attrs.cap) frame.setAttributeNS(ns, 'w:lines', String(node.attrs.cap.lines))
    else setProperty(props, 'framePr', child(desired, 'framePr'))
  }
  // Replace only the edited dimension, leaving the others as they were.
  for (const attr of changed) {
    if (!SIZES[attr]) continue
    const [tag, keys, aliases] = SIZES[attr],
      part = child(props, tag) || xml.createElementNS(ns, 'w:' + tag)
    for (const field of [...keys, ...aliases]) part.removeAttributeNS(ns, field)
    for (const key of keys) {
      const value = child(desired, tag)?.getAttributeNS(ns, key)
      if (value) part.setAttributeNS(ns, 'w:' + key, value)
    }
    if (!part.parentNode && part.attributes.length) setProperty(props, tag, part)
    if (!part.attributes.length && !part.hasChildNodes()) part.remove()
  }
  const serializer = new XMLSerializer()
  // בסגנון אחר גם הריצות משתנות (contentPatch.js)
  if (!changed.has('style') && original.content === digest(byRef(slimJSON(node.content.toJSON()))))
    return serializer.serializeToString(p)
  return '<w:p>' + serializer.serializeToString(props) + renderRuns(node) + '</w:p>'
}
