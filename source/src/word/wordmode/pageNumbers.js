// @ts-check
// הסרת כותרת, והוספה והסרה של מספר העמוד, בכותרות של הקובץ עצמו. שאר מה שבכותרת נשאר כמו שהיה.
import { headsOf } from './sections.js'
import { blankHead, newHeadPath, reader } from './headParts.js'
import { targetsOf } from './headLinks.js'

/** @typedef {import('./headParts.js').Part} Part */
/** @typedef {import('./headParts.js').PageType} PageType */
/** @typedef {import('./sectionList.js').WordSection} WordSection */

const isOn = (/** @type {string | undefined} */ tag) => !!tag && !/w:val="(?:0|false|off)"/.test(tag)

/** הכותרות של מקטע אחד: הקובץ של כל סוג עמוד, גם כשהמקטע ירש אותו ממקטע שלפניו, ומה שכתוב בו עכשיו
 * @param {{ meta: any, wordPkg: any }} tab @param {WordSection[]} list @param {number} at @param {Part} part
 * @returns {Promise<{ type: PageType, path: string, xml: string }[]>} */
export async function sectionHeads({ meta, wordPkg }, list, at, part) {
  const io = await reader(wordPkg),
    targets = targetsOf(await io.text('word/_rels/document.xml.rels')),
    title = isOn(/<w:titlePg\b[^>]*>/.exec(list[at].xml)?.[0]),
    even = isOn(/<w:evenAndOddHeaders\b[^>]*>/.exec(await io.text('word/settings.xml'))?.[0]),
    out = []
  for (const type of /** @type {PageType[]} */ ([
    'default',
    ...((at ? title : (meta.word.firstHead ?? title)) ? ['first'] : []),
    ...(even ? ['even'] : [])
  ])) {
    let path = ''
    for (let i = at; i >= 0 && !path; i--) {
      const tag = headsOf(list[i].xml).get(part + ':' + type)
      path = (tag && targets.get(/\br:id="([^"]*)"/.exec(tag)?.[1] || '')) || ''
    }
    path ||= newHeadPath(part, type)
    out.push({ type, path, xml: meta.word.heads?.[path] || (await io.text(path)) || blankHead(part) })
  }
  return out
}

/** @param {string} xml @param {(root: Element) => void} change */
function edit(xml, change) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw Error('מבנה הכותרת אינו מוכר.')
  const before = new XMLSerializer().serializeToString(doc)
  change(doc.documentElement)
  const made = new XMLSerializer().serializeToString(doc)
  return made === before ? xml : made
}
const all = (/** @type {Element} */ el, /** @type {string} */ name) => [...el.getElementsByTagNameNS('*', name)]
/** @param {Element} root @param {string} name */
const make = (root, name) => root.ownerDocument.createElementNS(root.namespaceURI, 'w:' + name)

/** כותרת ריקה, בסגנון שהיה לה. סימן מים יושב גם הוא בכותרת, והוא נשאר @param {string} xml */
export const clearHead = xml =>
  edit(xml, root => {
    const paragraph = make(root, 'p'),
      look = all(root, 'pPr')[0],
      marks = all(root, 'r').filter(r => /WaterMark/i.test(new XMLSerializer().serializeToString(r)))
    if (look) paragraph.append(look.cloneNode(true))
    paragraph.append(...marks.map(r => r.cloneNode(true)))
    root.replaceChildren(paragraph)
  })

/** פסקה שאין בה אלא מספר העמוד, אולי עם קישוט או המילה "עמוד": ‎- 3 -‎ @param {Element} p */
function onlyNumber(p) {
  const codes = [
    ...all(p, 'fldSimple').map(f => f.getAttributeNS(f.namespaceURI, 'instr') || ''),
    ...all(p, 'instrText').map(t => t.textContent || '')
  ].join(' ')
  if (!/(^|\s)PAGE(\s|$)/.test(codes) || /NUMPAGES|SECTIONPAGES|STYLEREF|DATE|TITLE/.test(codes)) return false
  if (all(p, 'drawing').length || all(p, 'pict').length) return false
  // התוצאה של השדה עצמו אינה טקסט של הכותרת
  const copy = /** @type {Element} */ (p.cloneNode(true))
  for (const f of all(copy, 'fldSimple')) f.remove()
  let inside = false
  for (const r of all(copy, 'r')) {
    const kind = all(r, 'fldChar')[0]?.getAttributeNS(r.namespaceURI, 'fldCharType')
    if (kind === 'begin') inside = true
    if (inside) r.remove()
    if (kind === 'end') inside = false
  }
  const rest = all(copy, 't')
    .map(t => t.textContent)
    .join('')
    .replace(/(^|[^\p{L}])(?:עמוד|דף|עמ['׳]|page)(?=[^\p{L}]|$)/giu, '$1')
  return !/[\p{L}\p{N}]/u.test(rest)
}
/** הפסקאות והטבלאות שבתוך אלמנט, גם כשהן עטופות בפקד תוכן @param {Element} el @returns {Element[]} */
const blocksIn = el =>
  [...el.children].flatMap(c => (/^(p|tbl)$/.test(c.localName) ? [c] : /Pr$/.test(c.localName) ? [] : blocksIn(c)))

const inner = (/** @type {Element} */ box) => [...box.children].find(c => c.localName === 'sdtContent')

/** מוחק את הפסקאות שאין בהן אלא מספר. Word דורש שתא, תיבת טקסט והכותרת עצמה ייגמרו בפסקה, ולכן פסקה שבלעדיה הם היו
 * נשארים ריקים או נגמרים בטבלה רק מתרוקנת @param {Element} root @returns {Set<Element>} הפסקאות שהתרוקנו */
function dropNumbers(root) {
  /** @type {Set<Element>} */
  const emptied = new Set()
  for (const p of all(root, 'p')) {
    if (!onlyNumber(p)) continue
    let holder = /** @type {Element} */ (p.parentElement)
    while (holder !== root && !/^(tc|txbxContent)$/.test(holder.localName))
      holder = /** @type {Element} */ (holder.parentElement)
    let around = /** @type {Element} */ (p.parentElement)
    const rest = blocksIn(holder).filter(b => b !== p)
    if (rest.at(-1)?.localName === 'p') p.remove()
    else {
      for (const c of [...p.children]) if (c.localName !== 'pPr') c.remove()
      emptied.add(p)
    }
    // העטיפה שבה Word מסמן מספר עמוד שנבחר מהגלריה, גם כפולה, כשלא נשאר בה אלא פסקה שהתרוקנה
    while (around.localName === 'sdtContent' && [...around.children].every(c => emptied.has(c))) {
      const box = /** @type {Element} */ (around.parentElement)
      around = /** @type {Element} */ (box.parentElement)
      box.replaceWith(.../** @type {Element} */ (inner(box)).children)
    }
  }
  return emptied
}
/** @param {string} xml */
export const withoutNumber = xml => edit(xml, root => void dropNumbers(root))

/** מספר העמוד במרכז, בפסקה משלו: בראש הכותרת העליונה או בסוף התחתונה @param {string} xml @param {Part} part */
export const withNumber = (xml, part) =>
  edit(xml, root => {
    const emptied = dropNumbers(root),
      last = root.lastElementChild
    // הפסקה של המספר הקודם מפנה את מקומה למספר החדש
    if (part === 'footer' && last && emptied.has(last)) last.remove()
    const paragraphs = all(root, 'p'),
      [only] = paragraphs
    // כותרת ריקה: המספר נכנס לפסקה שלה
    if (only && paragraphs.length === 1 && only.parentElement === root && !all(only, 'r').length) only.remove()
    const p = make(root, 'p'),
      look = make(root, 'pPr'),
      place = make(root, 'jc'),
      field = make(root, 'fldSimple'),
      run = make(root, 'r'),
      text = make(root, 't')
    place.setAttributeNS(root.namespaceURI, 'w:val', 'center')
    field.setAttributeNS(root.namespaceURI, 'w:instr', ' PAGE ')
    text.textContent = '1'
    look.append(make(root, 'bidi'), place)
    run.append(text)
    field.append(run)
    p.append(look, field)
    if (part === 'header') root.prepend(p)
    else root.append(p)
  })
