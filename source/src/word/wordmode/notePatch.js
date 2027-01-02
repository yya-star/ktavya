// @ts-check
// הערה שנערכה במצב Word: כמו בפסקה של הגוף, בקובץ משתנה רק מה שנערך. נשארים מאפייני הציון (סגנון וצבע),
// סגנון כל פסקה בהערה, הציון שבראשה, והמאפיינים שבתוך הטקסט.
import { markXml, ownMark, takeMark } from '../../io/docx/notemark.js'
import { patchContent } from './contentPatch.js'

const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
// בהערה העורך לא מציג סגנון תו, גופן וגודל, ולכן גם שינוי עיצוב משאיר אותם
const HIDDEN_IN_NOTE = ['rStyle', 'rFonts', 'sz', 'szCs']
/** גבול בין פסקאות ההערה, בזמן שהיא מטופלת כפסקה אחת. n – מספר הפסקה המקורית שמתחילה כאן */
export const paraMark = n => `<w:r><w:br w:type="ktPara"${n == null ? '' : ` w:id="${n}"`}/></w:r>`
const MARKS = /<w:r><w:br w:type="ktPara"(?: w:id="(\d+)")?\/><\/w:r>/

const is = (el, ...names) => el.namespaceURI === NS && names.includes(el.localName)
const kids = (el, ...names) => Array.from(el.children).filter(c => is(c, ...names))
const out = el => new XMLSerializer().serializeToString(el).replace(/ xmlns(:\w+)?="[^"]*"/g, '')

/**
 * מה שלפני הטקסט בפסקה הראשונה: הציון והרווח שאחריו, שאינם חלק מתוכן ההערה בעורך
 * @param {Element} p
 */
function takeHead(p) {
  const head = []
  for (const el of Array.from(p.children)) {
    if (is(el, 'pPr')) continue
    if (is(el, 'bookmarkStart', 'proofErr')) {
      head.push(el)
      el.remove()
      continue
    }
    if (!is(el, 'r')) break
    const before = /** @type {Element} */ (el.cloneNode(false))
    for (const c of kids(el, 'rPr')) before.append(c.cloneNode(true))
    let rest = false
    for (const c of Array.from(el.children)) {
      if (is(c, 'rPr')) continue
      const text = is(c, 't') ? c.textContent : null
      if (is(c, 'footnoteRef', 'endnoteRef', 'tab') || (text != null && !text.trim())) before.append(c)
      else {
        const space = text == null ? '' : /^\s*/.exec(text)[0]
        if (space) {
          const t = /** @type {Element} */ (c.cloneNode(false))
          t.textContent = space
          t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
          c.textContent = text.slice(space.length)
          before.append(t)
        }
        rest = true
        break
      }
    }
    if (kids(before, 'rPr').length < before.children.length) head.push(before)
    if (rest) break
    el.remove()
  }
  return head.map(out).join('')
}

/** תג פתיחה עם ההגדרות של הקידומות מכל החלקים @param {(string | undefined)[]} roots */
function rootOf(roots) {
  const names = new Map()
  for (const root of roots) for (const m of (root || '').matchAll(/\s(xmlns(?::\w+)?)="[^"]*"/g)) names.set(m[1], m[0])
  return `<w:document${[...names.values()].join('')}>`
}

/** סגנון של פסקה או של ריצה: התגית הראשונה במאפיינים @param {Element} el @param {string} id */
function setStyle(el, id) {
  const para = is(el, 'p'),
    name = para ? 'pStyle' : 'rStyle'
  let props = kids(el, para ? 'pPr' : 'rPr')[0]
  if (!props) {
    if (!id) return
    props = el.ownerDocument.createElementNS(NS, para ? 'w:pPr' : 'w:rPr')
    el.prepend(props)
  }
  for (const old of kids(props, name)) old.remove()
  if (!id) return
  const style = el.ownerDocument.createElementNS(NS, 'w:' + name)
  style.setAttributeNS(NS, 'w:val', id)
  props.prepend(style)
}
const paraStyle = p =>
  kids(p, 'pPr')
    .flatMap(x => kids(x, 'pStyle'))[0]
    ?.getAttributeNS(NS, 'val') || ''

/** הערה שעברה לסוג אחר: הציון, הציון שבראש ההערה, והפסקאות שהיו בסגנון של הסוג הקודם. צבע ועיצוב ישירים נשארים
 * @param {Element} run @param {Element[]} paragraphs @param {string} kind @param {{ text: string, mark: string }} to */
function changeStyles(run, paragraphs, kind, to) {
  setStyle(run, to.mark)
  const from = paragraphs.length ? paraStyle(paragraphs[0]) : ''
  for (const p of paragraphs) {
    if (paraStyle(p) === from) setStyle(p, to.text)
    for (const mark of p.getElementsByTagNameNS(NS, kind + 'Ref')) setStyle(mark.parentElement, to.mark)
  }
}

/**
 * @param {{ node: any, kind: string, id: number, record: any[], source?: string | null, items: Map<string, string>, roots: string[],
 *   render: (node: any) => string, seenShade?: boolean, hidden?: string[], restyle?: { text: string, mark: string } | null,
 *   track?: import('./trackPatch.js').TrackPatch | null }} o
 *   source – ההערה עצמה, כשהיא עברה מסוג אחר (noteMove.js)
 *   record – W.notes: [חתימה, ריצת הציון, התוכן בפתיחה]; items – ההערות שבקובץ; roots – תגי הפתיחה של
 *   document.xml ושל חלק ההערות, בשביל הגדרות הקידומות; restyle – הסגנונות של הסוג שההערה עברה אליו
 * @returns {{ ref: string, refPr: string, pPr: string, head: string, note: string | null } | null}
 *   null כשאין מקור; note הוא null כשהמבנה לא מוכר ויש לכתוב את תוכן ההערה מחדש
 */
export function patchNote({
  node,
  kind,
  id,
  record,
  source: given,
  items,
  roots,
  render,
  seenShade,
  hidden = [],
  restyle,
  track
}) {
  const root = rootOf(roots)
  const parse = xml => {
    const made = new DOMParser().parseFromString(root + xml + '</w:document>', 'application/xml')
    return made.getElementsByTagName('parsererror').length ? null : made.documentElement
  }
  const run = parse(record[1])?.firstElementChild
  const reference = run && kids(run, kind + 'Reference')[0]
  if (!reference) return null
  const old = given || items.get(reference.getAttributeNS(NS, 'id'))
  const source = old && parse(old)?.firstElementChild
  if (!source) return null
  reference.setAttributeNS(NS, 'w:id', String(id))
  const paragraphs = kids(source, 'p')
  if (restyle) changeStyles(run, paragraphs, kind, restyle)
  const was = ownMark(reference),
    now = node.attrs.mark || null,
    same = (was?.mark || null) === now
  if (now) reference.setAttributeNS(NS, 'w:customMarkFollows', '1')
  else if (was) reference.removeAttributeNS(NS, 'customMarkFollows')
  const sign = now ? (same && was ? was.parts.map(out).join('') : markXml(now)) : '',
    first = was && paragraphs[0] && takeMark(paragraphs[0], was.mark, kind)
  const refPr = kids(run, 'rPr').map(out).join('')
  const props = paragraphs.map(p => kids(p, 'pPr').map(out).join(''))
  const made = {
    ref: `<w:r>${refPr}${out(reference)}${sign}</w:r>`,
    refPr: '',
    pPr: props[0] || '',
    head: '',
    note: /** @type {string | null} */ (null)
  }
  if (!paragraphs.length) return made
  const mark = Array.from(paragraphs[0].getElementsByTagNameNS(NS, kind + 'Ref'))[0]
  made.refPr = mark ? kids(mark.parentElement, 'rPr').map(out).join('') : ''
  made.head = takeHead(paragraphs[0])
  if (now) made.head = made.head.replace(`<w:${kind}Ref/>`, () => (same && first ? out(first) : markXml(now)))
  // טבלה או פקד בתוך ההערה – לא מטופלים כאן
  if (!record[2] || paragraphs.length !== source.children.length) return made
  const content = paragraphs
    .map(
      (p, i) =>
        (i ? paraMark(i) : '') +
        Array.from(p.children)
          .filter(el => !is(el, 'pPr'))
          .map(out)
          .join('')
    )
    .join('')
  const patched = patchContent(
    [[null, `<w:p>${content}</w:p>`, null, null, record[2]]],
    [node],
    root,
    { runs: render },
    seenShade,
    [...HIDDEN_IN_NOTE, ...hidden],
    !!track
  )
  if (!patched) return made
  const signed = track ? track.paragraph(`<w:p>${patched[0]}</w:p>`, node, root) : `<w:p>${patched[0]}</w:p>`
  if (!signed) return made
  const parts = signed.replace(/^<w:p>|<\/w:p>$|^<w:p\/>$/g, '').split(MARKS),
    line = (xml, i) => (track ? track.noteLine(xml, node, i, root) : xml)
  let pPr = made.pPr,
    body = line(`<w:p>${pPr}${made.head}${parts[0]}</w:p>`, 0)
  for (let i = 1; i < parts.length; i += 2) {
    if (parts[i] != null) pPr = props[+parts[i]]
    body += line(`<w:p>${pPr}${parts[i + 1]}</w:p>`, (i + 1) / 2)
  }
  if (!parse(body)) return made
  const tag = /^<[^>]*>/.exec(old)[0].replace(/\bw:id="-?\d+"/, `w:id="${id}"`)
  made.note = `${tag}${body}</w:${kind}>`
  return made
}

/** הרשומה של הערה שטקסט שלה עבר לגוף, כמו של פסקה: כך השדות שבה עוברים איתו (moved.js). קישור ותמונה שייכים לחלק של
 * ההערות ולא לגוף, והערה שיש בה כמה פסקאות, טבלה או פקד אינה מטופלת כאן
 * @param {string | undefined} item ההערה בקובץ @param {any} content התוכן שלה בפתיחה @param {string[]} roots
 * @returns {any[] | null} */
export function noteAsParagraph(item, content, roots) {
  if (!item || !content || /\sr:\w+="/.test(item)) return null
  const made = new DOMParser().parseFromString(rootOf(roots) + item + '</w:document>', 'application/xml'),
    source = made.documentElement.firstElementChild,
    [p, ...more] = source ? [...source.children] : []
  if (!p || more.length || !is(p, 'p') || made.getElementsByTagName('parsererror').length) return null
  takeHead(p)
  // מה שהעורך לא הראה בהערה אינו עובר איתה: הטקסט מוצג בגוף לפי הפסקה שהוא נכנס אליה
  for (const props of [...p.getElementsByTagNameNS(NS, 'rPr')])
    for (const el of kids(props, ...HIDDEN_IN_NOTE)) el.remove()
  const inner = [...p.children].filter(el => !is(el, 'pPr')).map(out)
  return [null, `<w:p>${inner.join('')}</w:p>`, null, null, content]
}
