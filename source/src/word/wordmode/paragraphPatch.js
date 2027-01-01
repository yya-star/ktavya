// Selective updates to paragraphs from a Word file. Formatting a selection
// must not throw away bookmarks, field instructions, section breaks or tabs.
import { hashString } from '../../util.js'
import { slimAttrs, slimJSON } from '../../doc/lateattrs.js'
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

export function paragraphSnapshot(node) {
  const { id, wl, tc, ...other } = slimAttrs(node.type.name, node.attrs)
  const direct = fields.map(name => {
    const value = other[name] ?? null // מאפיין חדש חסר כשאינו בשימוש, וגם בפסקאות שנשמרו לפני שהיה קיים
    delete other[name]
    return value
  })
  return { direct, other: digest([node.type.name, other]), content: digest(slimJSON(node.content.toJSON())) }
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

export function patchParagraph(node, record, root, generated, renderRuns) {
  if (!record?.[3] || !root) return null
  const original = record[3],
    current = paragraphSnapshot(node)
  if (original.other !== current.other) return null
  const changed = new Set(fields.filter((key, i) => (original.direct[i] ?? null) !== current.direct[i]))
  if (!changed.size) return null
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
  for (const [attr, tag] of [
    ['wnum', 'numPr'],
    ['shade', 'shd'],
    ['edges', 'pBdr'],
    ['noLineNum', 'suppressLineNumbers']
  ]) {
    if (changed.has(attr)) setProperty(props, tag, child(desired, tag))
  }
  // Replace only the edited dimension, leaving first-line and line spacing
  // options untouched. An absolute measurement supersedes character units.
  /** @type {Array<[string,string,string,string[]]>} */
  const dimensions = [
    ['indent', 'ind', 'start', ['left', 'startChars', 'leftChars']],
    ['indentEnd', 'ind', 'end', ['right', 'endChars', 'rightChars']],
    ['spaceBefore', 'spacing', 'before', ['beforeLines', 'beforeAutospacing']],
    ['spaceAfter', 'spacing', 'after', ['afterLines', 'afterAutospacing']]
  ]
  for (const [attr, tag, key, aliases] of dimensions) {
    if (!changed.has(attr)) continue
    const part = child(props, tag) || xml.createElementNS(ns, 'w:' + tag)
    for (const field of [key, ...aliases]) part.removeAttributeNS(ns, field)
    const value = child(desired, tag)?.getAttributeNS(ns, key)
    if (value != null) part.setAttributeNS(ns, 'w:' + key, value)
    if (!part.parentNode && part.attributes.length) setProperty(props, tag, part)
    if (!part.attributes.length && !part.hasChildNodes()) part.remove()
  }
  const serializer = new XMLSerializer()
  if (original.content === current.content) return serializer.serializeToString(p)
  return '<w:p>' + serializer.serializeToString(props) + renderRuns(node) + '</w:p>'
}
