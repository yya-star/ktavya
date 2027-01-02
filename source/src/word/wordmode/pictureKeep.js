// @ts-check
// תמונה שנערכה במסמך Word: רק מה שהשתנה נכנס לציור המקורי. העורך מכיר חלק ממה ש־Word כותב בתמונה, וכשהיא נכתבה מחדש ירדו
// ממנה הקישור, השם והתיאור, האפקטים, והמקום והעיצוב של הפסקה שלה
import { hashString } from '../../util.js'
import { slimAttrs } from '../../doc/lateattrs.js'
import { pictureInFile } from '../wordpicture.js'
import { parseIn, serialize, is } from './contentPatch.js'

/** xml – הריצה של הציור; was – המאפיינים של הצומת בפתיחה, בלי התמונה עצמה; src – חתימה של התמונה, כשהיא ידועה;
 * rtl – הפסקה מימין לשמאל, גם כשזה נקבע בסגנון שלה
 * @typedef {{ xml: string, was: Record<string, any>, src?: string, rtl?: boolean }} Kept */

const APART = ['id', 'src', 'drawn', 'place', 'tc']
const srcKey = (/** @type {string} */ src) => hashString(src) + ':' + src.length

/** @param {any} node @param {string} xml @param {boolean} [rtl] @returns {Kept} */
export function keptPicture(node, xml, rtl) {
  const was = { ...slimAttrs(node.type.name, node.attrs) }
  for (const name of APART) delete was[name]
  return { xml, was, src: srcKey(node.attrs.src), ...(rtl && { rtl }) }
}

/** המקור של תמונה שנערכה. תמונה בתוך שורה נשמרה כאובייקט עד השינוי הראשון @param {any} node @param {any} P @returns {Kept | undefined} */
export function pictureSource({ attrs }, P) {
  const xml = P.objects?.[attrs.drawn]
  return P.pictures?.[attrs.drawn] || (xml && { xml, was: pictureInFile(xml, attrs) })
}

// מה שיש בו חלקים שהעורך לא מכיר: משווים אותו חלק אחר חלק. כל השאר מוחלף בשלמותו
const INNER = 'drawing inline anchor docPr graphic graphicData pic blipFill blip spPr xfrm'.split(' ')
// הסדר ש־Word דורש
const ORDER = [
  'simplePos positionH positionV extent effectExtent wrapNone wrapSquare wrapTight wrapThrough wrapTopAndBottom docPr cNvGraphicFramePr graphic',
  'xfrm custGeom prstGeom noFill solidFill gradFill blipFill pattFill grpFill ln effectLst effectDag scene3d sp3d extLst',
  'blip srcRect tile stretch',
  'grayscl duotone lum biLevel alphaModFix extLst'
].map(names => names.split(' '))
// הצורה כתובה באחד משני שמות
const TWINS = /** @type {Record<string, string>} */ ({ prstGeom: 'custGeom' })

const plain = (/** @type {Element} */ el) => new XMLSerializer().serializeToString(el)
const childOf = (/** @type {Element | null | undefined} */ el, /** @type {string} */ name) =>
  [...(el?.children || [])].find(c => c.localName === name)

/** @param {Element} parent @param {Element} made */
function insert(parent, made) {
  const order = ORDER.find(
      names => names.includes(made.localName) && [...parent.children].every(c => names.includes(c.localName))
    ),
    at = order?.indexOf(made.localName) ?? -1,
    next = [...parent.children].find(c => (order ? order.indexOf(c.localName) > at : c.localName === 'extLst'))
  parent.insertBefore(made, next || null)
}

/** מידה משתנה ביחס למה שכתוב בקובץ, כי המידה שהעורך מחשב אינה זהה לה @param {string} old @param {string} a @param {string} b */
const scaled = (old, a, b) => (Number(a) && Number(old) ? String(Math.round((Number(old) * Number(b)) / Number(a))) : b)

/** @param {Element} el המקור @param {Element} a כמו שהעורך היה כותב אותו בפתיחה @param {Element} b כמו שהוא כותב עכשיו */
function merge(el, a, b) {
  for (const name of new Set([...a.getAttributeNames(), ...b.getAttributeNames()])) {
    const now = b.getAttribute(name)
    if (/^xmlns/.test(name) || (a.localName === 'docPr' && /^(id|name)$/.test(name)) || a.getAttribute(name) === now)
      continue
    if (now == null) el.removeAttribute(name)
    else {
      const old = el.getAttribute(name)
      const value = /^c[xy]$/.test(name) && old ? scaled(old, a.getAttribute(name) || '', now) : now
      if (name.includes(':')) el.setAttributeNS(b.getAttributeNode(name)?.namespaceURI || null, name, value)
      else el.setAttribute(name, value)
    }
  }
  for (const name of new Set([...a.children, ...b.children].map(c => c.localName))) {
    const was = childOf(a, name),
      now = childOf(b, name),
      own = childOf(el, name) || childOf(el, TWINS[name] || '')
    if (name === 'nvPicPr' || (was && now && plain(was) === plain(now))) continue
    if (was && now && own && (INNER.includes(name) || name === 'extent' || name === 'ext')) merge(own, was, now)
    else {
      if (now) {
        const made = /** @type {Element} */ (el.ownerDocument.importNode(now, true))
        if (own) own.replaceWith(made)
        else insert(el, made)
      } else own?.remove()
    }
  }
}

/** שתי המידות של הציור: של המסגרת ושל התמונה שבתוכה. ext הוא גם השם של הרחבות (extLst) שבאות בקובץ לפניהן, ולכן לפי ההורה
 * @param {Element} frame */
function sizesIn(frame) {
  const pic = childOf(childOf(childOf(frame, 'graphic'), 'graphicData'), 'pic')
  return [childOf(frame, 'extent'), childOf(childOf(childOf(pic, 'spPr'), 'xfrm'), 'ext')]
}

/** before, after – מה שנכתב בלי המקור, אז ועכשיו @typedef {{ run: string, before: Element, after: Element, rtl?: boolean }} Patched */
/**
 * הציור המקורי עם מה שהשתנה בו, או null כשאין לו מקור
 * @param {any} node @param {Kept | undefined} kept @param {(node: any) => string} write הכתיבה הרגילה של התמונה
 * @param {string} root תג הפתיחה של document.xml @param {() => number} freeId
 * @returns {Patched | null}
 */
export function patchPicture(node, kept, write, root, freeId) {
  if (!kept) return null
  // תמונה שעברה משורה משלה לתוך השורה, או להפך: הרוחב נמדד אחרת
  const moved = 'w' in kept.was !== (node.type.name === 'inline_image'),
    { width, w } = node.attrs,
    here = moved ? { width, w } : {},
    old = node.type.create({ id: node.attrs.id, ...kept.was, src: node.attrs.src, ...here }),
    [before, after, source] = [write(old), write(node), kept.xml].map(xml => parseIn(root, xml).documentElement),
    frame = (/** @type {Element} */ el) => el.getElementsByTagName('w:drawing')[0]?.children[0],
    [a, b, own] = [before, after, source].map(frame)
  if (!a || !b || !own || !is(own.parentElement?.parentElement, 'r')) return null
  const file = (/** @type {Element} */ el) => el.getElementsByTagNameNS('*', 'blip')[0]?.getAttribute('r:embed'),
    sizeOf = (/** @type {Element} */ el) => ['cx', 'cy'].map(k => childOf(el, 'extent')?.getAttribute(k)).join(),
    size = sizeOf(own),
    same = kept.src ? kept.src === srcKey(node.attrs.src) : file(own) === file(b)
  if (a.localName === b.localName) merge(own, a, b)
  else {
    // בשורה ← מסביב לטקסט, או להפך: המסגרת חדשה, והתמונה שבתוכה היא המקורית
    for (const name of ['docPr', 'graphic', 'extent']) {
      const [x, y, z] = [own, a, b].map(el => childOf(el, name))
      if (!x || !y || !z) return null
      merge(x, y, z)
      z.replaceWith(b.ownerDocument.importNode(x, true))
    }
    own.replaceWith(own.ownerDocument.importNode(b, true))
  }
  const now = frame(source)
  if (!same || moved) {
    // קובץ תמונה אחר: מה שהיה לקובץ הקודם (גם הציור הווקטורי שלו) לא שייך לו
    const [x, y] = [now, b].map(el => el.getElementsByTagNameNS('*', 'blip')[0])
    if (!same) x?.replaceWith(now.ownerDocument.importNode(y, true))
    const sizes = sizesIn(b)
    sizesIn(now).forEach((el, i) => {
      for (const side of ['cx', 'cy']) el?.setAttribute(side, sizes[i]?.getAttribute(side) || '')
    })
  }
  // גודל באחוזים מהעמוד היה גובר על הגודל החדש
  if (sizeOf(now) !== size) for (const c of [...now.children]) if (/^sizeRel[HV]$/.test(c.localName)) c.remove()
  childOf(now, 'docPr')?.setAttribute('id', String(freeId()))
  return { run: serialize(source.children[0], root), before, after, rtl: kept.rtl }
}

/**
 * הפסקה של תמונה שעומדת לבדה: היישור והכיתוב משתנים רק כשנקבעו כאן
 * @param {string} xml הפסקה בקובץ, ואחריה הכיתוב כשהוא נקרא עם התמונה
 * @param {Patched} patched @param {string} root @returns {string | null}
 */
export function patchPictureParagraph(xml, patched, root) {
  const doc = parseIn(root, xml),
    paragraphs = [...doc.documentElement.children],
    p = paragraphs.find(el => is(el, 'p') && el.getElementsByTagName('w:drawing').length),
    run = p?.getElementsByTagName('w:drawing')[0]?.parentElement
  if (!p || !is(run, 'r') || p.getElementsByTagName('w:drawing').length > 1) return null
  const made = parseIn(root, patched.run).documentElement.children[0].getElementsByTagName('w:drawing')[0]
  const holder = (/** @type {Element} */ el) => el.getElementsByTagName('w:drawing')[0].parentElement?.parentElement,
    now = holder(patched.after),
    jc = (/** @type {Element | null | undefined} */ el) => childOf(childOf(el, 'pPr'), 'jc')?.getAttribute('w:val')
  const side = jc(now)
  if (side && side !== jc(holder(patched.before))) {
    const place = childOf(made.children[0], 'positionH')
    // ציור שעומד במקום משלו לא הולך אחרי הפסקה
    if (place) {
      place.setAttribute('relativeFrom', 'column')
      const align = place.ownerDocument.createElementNS(place.namespaceURI, 'wp:align')
      align.textContent = { start: 'right', end: 'left' }[side] || 'center'
      place.replaceChildren(align)
    } else setAlign(p, side, patched.rtl)
  }
  run?.getElementsByTagName('w:drawing')[0].replaceWith(doc.importNode(made, true))
  const captions = (/** @type {Element} */ el) =>
    [...el.children]
      .filter(c => c !== holder(el))
      .map(plain)
      .join()
  if (captions(patched.before) !== captions(patched.after)) {
    for (const other of paragraphs) if (other !== p) other.remove()
    for (const el of patched.after.children)
      if (el !== now) {
        const copy = doc.importNode(el, true)
        if (el.compareDocumentPosition(/** @type {Element} */ (now)) & Node.DOCUMENT_POSITION_FOLLOWING) p.before(copy)
        else p.after(copy)
      }
  }
  return [...doc.documentElement.children].map(el => serialize(el, root)).join('')
}

/** @param {Element} p @param {string} value start, end או center, כמו בפסקה מימין לשמאל
 * @param {boolean} [styled] הכיוון מימין לשמאל נקבע בסגנון */
function setAlign(p, value, styled) {
  const doc = p.ownerDocument,
    W = p.namespaceURI,
    props = childOf(p, 'pPr') || p.insertBefore(doc.createElementNS(W, 'w:pPr'), p.firstChild),
    bidi = childOf(props, 'bidi'),
    rtl = bidi ? !/^(0|false|off)$/.test(bidi.getAttribute('w:val') || '') : styled,
    flip = /** @type {Record<string, string>} */ ({ start: 'end', end: 'start' })
  let jc = childOf(props, 'jc')
  if (!jc) {
    jc = doc.createElementNS(W, 'w:jc')
    const after = 'textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange'.split(
      ' '
    )
    props.insertBefore(jc, [...props.children].find(c => after.includes(c.localName)) || null)
  }
  jc.setAttributeNS(W, 'w:val', rtl ? value : flip[value] || value)
}
