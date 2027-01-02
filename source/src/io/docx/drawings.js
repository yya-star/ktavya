// @ts-check
// תמונות, תיבות טקסט ואובייקטים בקריאת Word (הוצא מ־read.js כדי שיישאר קטן; בלי שינוי בהתנהגות).
// c – ההקשר של readDocx: { WM, W, images, counts, warnings, textW, roomAt, objects, caps, own, xmlOf, inline, line, text }
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'
import { boxLayers } from '../../word/wordobjects.js'
import { closest } from '../../word/tableobject.js'
import { EMU_PER_MM } from '../ooxml.js'
import { INLINE_NAME } from '../export/docximages.js'
import { inlinePictureAttrs } from '../../doc/inlinepicture.js'
import { keptPicture } from '../../word/wordmode/pictureKeep.js'
import { PT_MM } from '../../doc/picturesize.js'
import { attr, child, imageSizes, word } from './parts.js'
import { alignOf } from '../../word/wordimport.js'
import { pictureLook, readCrop } from './pictureprops.js'
import { describe } from '../../editor/picturefx.js'
import { pictureOf } from './lostpicture.js'
import { cleanCap, isNumbered } from '../../doc/captions.js'
import { objectLabel, objectText } from '../../doc/objectmark.js'

const UNSEEN = 'חלק מהתמונות והאובייקטים (כמו צורות או תרשימים) מיוצגים באמצעות ציון בטקסט.'
const LOST = 'יש במסמך תמונה שאין אפשרות להציג. במקומה כתוב ציון'

// מצב Word – ציור או תיבת טקסט ליד טקסט נשמרים כמו שהם (word_object), כדי שעריכת הטקסט שלידם לא תפגע בהם.
// מחזיר null כשהאובייקט לא מהסוג הזה (והקריאה ממשיכה כרגיל)
export function wordObjectInline(node, c) {
  const { W, images, counts, warnings, lost, xmlOf } = c

  const box = node.getElementsByTagNameNS('*', 'txbxContent')[0]
  const pic = pictureOf(node)
  const rns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const src = pic && images.get(pic.getAttributeNS(rns, 'embed') || pic.getAttributeNS(rns, 'id'))
  // תא בטבלה מכיל רק פסקאות, ולכן תמונה בתוכו נשארת אובייקט בשורה
  const unseen = !pic && !box
  const note = unseen ? objectLabel(node) : pic && !src && !box ? lost(pic) : ''
  if (unseen) warnings.add(UNSEEN)
  else if (note) warnings.add(LOST + ', והתמונה עצמה נשארת בקובץ.')
  // תרשים ש־Word שמר לצידו תמונה, למי שלא מצייר אותו: התמונה מוצגת
  const choice = node.localName === 'AlternateContent' && [...node.children].find(n => n.localName === 'Choice'),
    standIn = !!choice && !pictureOf(choice)
  if (box || note || (src && (standIn || aroundText(node) || closest(node, 'tc')))) {
    const key = newId('obj'),
      extent = node.getElementsByTagNameNS('*', 'extent')[0]
    const paras = box
      ? [...box.getElementsByTagNameNS('*', 'p')].map(p =>
          [...p.getElementsByTagNameNS('*', 't')].map(t => t.textContent).join('')
        )
      : []
    const label = box
      ? paras.join('\n')
      : note || node.getElementsByTagNameNS('*', 'docPr')[0]?.getAttribute('descr') || 'תמונה'
    if (box) {
      const first = boxLayers(node)[0]
      if (first) W.boxTexts[key] = first.map(row => row.map(t => t.textContent))
    }
    const raw = xmlOf(node)
    const props = word(node.parentNode, 'r') && child(node.parentNode, 'rPr')
    W.objects[key] = word(node.parentNode, 'r') ? '<w:r>' + (props ? xmlOf(props) : '') + raw + '</w:r>' : raw
    // ציור שצף מעל הטקסט או מאחוריו לא תופס מקום בשורה
    const room = !unseen || !!node.getElementsByTagNameNS('*', 'inline')[0]
    if (src && !box) counts.images = (counts.images || 0) + 1
    return [
      schema.nodes.word_object.create({
        key,
        label,
        src: box || note ? '' : src,
        lost: !!note,
        w: room ? Number(extent?.getAttribute('cx') || 0) / EMU_PER_MM : 0,
        h: room ? Number(extent?.getAttribute('cy') || 0) / EMU_PER_MM : 0
      })
    ]
  }
  return null
}

const drawingName = node => node.getElementsByTagNameNS('*', 'docPr')[0]?.getAttribute('name') || ''
/** האם יש טקסט באותה פסקה, גם כזה שנמחק במעקב, מלבד מה שבתוך הציור עצמו @param {Element} node */
function aroundText(node) {
  const p = closest(node, 'p')
  return (
    !!p &&
    ['t', 'delText'].some(tag =>
      [...p.getElementsByTagNameNS('*', tag)].some(t => !node.contains(t) && t.textContent.trim())
    )
  )
}

/** היישור שנקבע בפסקה של תמונה בשורה @param {Element} node */
export function lineAlign(node) {
  const props = child(closest(node, 'p'), 'pPr'),
    jc = attr(child(props, 'jc'), 'val'),
    bidi = child(props, 'bidi'),
    align = jc && alignOf(jc, !!bidi && !['0', 'false', 'off'].includes(attr(bidi, 'val') || ''))
  return align === 'left' || align === 'right' ? { align } : {}
}

/** הפסקה של תמונה במסמך Word, עם מה שנקבע בסגנון ובברירות המחדל: הכיוון, והצד שהתמונה עומדת בו. בלי יישור, וגם ביישור
 * לשני הצדדים, תמונה לבדה עומדת בתחילת השורה @param {Element} node @param {any} WM */
function wordLine(node, WM) {
  const props = child(closest(node, 'p'), 'pPr'),
    { p } = WM.resolve(attr(child(props, 'pStyle'), 'val') || WM.defaultParaId),
    { jc, bidi } = WM.pProps(props, { ...p }),
    align = alignOf(jc, bidi === true)
  return { rtl: bidi === true, align: align === 'justify' ? alignOf('start', bidi === true) : align }
}

// תמונה (עם חיתוך, עטיפה, עיגון וכיתוב), תיבת טקסט (הטקסט שלה במקומה) או אובייקט אחר (ציון בטקסט)
export function drawingInline(node, marks, inNote, c) {
  const {
    WM,
    W,
    xmlOf,
    images,
    counts,
    warnings,
    lost,
    textW,
    roomAt,
    objects,
    shapes,
    caps,
    own,
    inline,
    line,
    text
  } = c

  const drawn = shapes?.get(node)
  if (drawn && !inNote) {
    counts.images = (counts.images || 0) + 1
    if (drawn.w) return [schema.nodes.inline_image.create(inlinePictureAttrs({ ...drawn.attrs, w: drawn.w }))]
    return [
      { split: 'image', node: schema.nodes.image.create({ id: newId(), ...drawn.attrs }), ahead: drawn.ahead, el: node }
    ]
  }
  const blip = pictureOf(node)
  const rid =
    blip &&
    (blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ||
      blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'))
  const src = rid && images.get(rid)
  if (src && !inNote) {
    const cx = +(node.getElementsByTagNameNS('*', 'extent')[0]?.getAttribute('cx') || 0)
    const width = cx ? Math.max(10, Math.min(100, Math.round((cx / textW) * 100))) : 60
    counts.images = (counts.images || 0) + 1
    // חיתוך, עטיפה, עיגון לראש/תחתית העמוד, כיתוב, ומראה התמונה (pictureprops.js)
    const anchor = node.getElementsByTagNameNS('*', 'anchor')[0]
    // בתא אין מקום לתמונה בשורה משלה, ובתוך משפט היא נשארת במקומה
    const inside =
      !!closest(node, 'tc') || (!anchor && (aroundText(node) || drawingName(node).startsWith(INLINE_NAME + ' ')))
    const ownLine = WM && closest(node, 'p') ? wordLine(node, WM) : null
    /** @type {Record<string, any>} */
    const a = { id: newId(), src, width, ...(anchor ? {} : ownLine ? { align: ownLine.align } : lineAlign(node)) }
    Object.assign(a, readCrop(node))
    if (anchor) {
      const vAl = anchor
        .getElementsByTagNameNS('*', 'positionV')[0]
        ?.getElementsByTagNameNS('*', 'align')[0]?.textContent
      const hAl = anchor
        .getElementsByTagNameNS('*', 'positionH')[0]
        ?.getElementsByTagNameNS('*', 'align')[0]?.textContent
      if (hAl === 'left' || hAl === 'right' || hAl === 'center') a.align = hAl
      if ((vAl === 'top' || vAl === 'bottom') && anchor.getElementsByTagNameNS('*', 'wrapTopAndBottom')[0])
        a.anchor = vAl
      else if (
        anchor.getElementsByTagNameNS('*', 'wrapSquare')[0] ||
        anchor.getElementsByTagNameNS('*', 'wrapTight')[0]
      ) {
        a.wrap = 'around'
        if (a.align === 'center') a.align = 'right'
      }
    }
    const sz = imageSizes.get(src)
    if (sz && sz[0]) {
      a.natW = sz[0]
      a.natH = sz[1]
    }
    if (word(node, 'drawing')) {
      const room = a.anchor === 'top' || a.anchor === 'bottom' ? textW : roomAt(node)
      Object.assign(a, pictureLook(node, a, room))
      const about = node.getElementsByTagNameNS('*', 'docPr')[0],
        title = about?.getAttribute('title')
      // קובץ של רושם: הכיתוב של תמונה עטופה נשמר ב־title. בקבצים ישנים הוא היה בטקסט החלופי
      if (own && a.wrap && (title || a.alt)) {
        a.caption = title || a.alt
        if (a.alt === a.caption) delete a.alt
        const cap = cleanCap(caps?.[about?.getAttribute('name') || ''])
        if (cap && isNumbered({ caption: a.caption, cap })) a.cap = cap
      }
      const object = objects.get(about?.getAttribute('name'))
      // תמונה אחרת באותו שם (הוחלפה ב־Word) נשארת כמו שהיא
      if (object && (!sz || Math.abs((sz[0] * object.natH) / (sz[1] * object.natW) - 1) < 0.03)) {
        Object.assign(a, object)
        if (a.alt === describe({ shape: object.shape })) delete a.alt
      }
    }
    /** @param {any} made */
    const keep = made => {
      const run = node.parentElement
      if (!WM || !word(node, 'drawing') || !word(run, 'r')) return made
      const key = newId('pic'),
        props = child(run, 'rPr')
      W.pictures[key] = keptPicture(made, '<w:r>' + (props ? xmlOf(props) : '') + xmlOf(node) + '</w:r>', ownLine?.rtl)
      return made.type.create({ ...made.attrs, drawn: key })
    }
    if (inside) {
      const line = a.line ? a.lineW * PT_MM : 0
      return [
        keep(
          schema.nodes.inline_image.create(
            inlinePictureAttrs({ ...a, w: cx ? Math.round((cx / EMU_PER_MM + line) * 1000) / 1000 : 40 })
          )
        )
      ]
    }
    return [{ split: 'image', node: keep(schema.nodes.image.create(a)), el: node }]
  }
  // תיבת טקסט – הטקסט שלה נכנס במקומה (קודם: ציון "[תמונה או אובייקט]", ולעתים פעמיים)
  const box = node.getElementsByTagNameNS('*', 'txbxContent')[0]
  if (box) {
    warnings.add('הטקסט של תיבות טקסט יובא במקומן כטקסט רגיל.')
    const paras = Array.from(box.getElementsByTagNameNS(box.namespaceURI, 'p'))
    return paras.flatMap((p, i) => [...(i ? [line()] : []), ...inline(p, marks, inNote)])
  }
  if (blip && !src && !inNote) {
    warnings.add(LOST + '.')
    return [text(lost(blip))]
  }
  warnings.add(inNote ? 'תמונות בתוך הערות שוליים מיוצגות באמצעות ציון בטקסט.' : UNSEEN)
  return [text(objectText(node, !!pictureOf(node)))]
}
