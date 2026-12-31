// @ts-check
// תמונות ב־Word – בשורה, עטופות (floatRun נכנס לפסקה הבאה), מעוגנות לראש/תחתית העמוד, חיתוך.
import { X } from './xmlesc.js'
import { docPr, pictureXml } from './docxpicture.js'
import { describe } from '../../editor/picturefx.js'
import { pngOf } from './pictureraster.js'
import { trackBlockRuns } from './docxtrack.js'
import { drawnObjects } from './docxshapes.js'

const WP = 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'
/** השם בקובץ של תמונה בתוך השורה, כדי שגם כשהיא לבדה בפסקה היא תחזור כמו שהייתה */
export const INLINE_NAME = 'תמונה בשורה'

function imgSize(bytes, type) {
  try {
    if (type === 'png')
      return [
        ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0,
        ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0
      ]
    if (type === 'gif') return [bytes[6] | (bytes[7] << 8), bytes[8] | (bytes[9] << 8)]
    if (type === 'jpeg') {
      let i = 2
      while (i < bytes.length) {
        if (bytes[i] !== 0xff) {
          i++
          continue
        }
        const m = bytes[i + 1],
          len = (bytes[i + 2] << 8) | bytes[i + 3]
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
          return [(bytes[i + 7] << 8) | bytes[i + 8], (bytes[i + 5] << 8) | bytes[i + 6]]
        i += 2 + len
      }
    }
  } catch (e) {}
  return [4, 3]
}
// pg = meta.layout.page; textRun – מ־docx.js (לכיתוב ולתמונה חסרה)
/** @param {any} pg @param {any} textRun @param {any} existing @param {(n: any) => string} captionOf פסקת הכיתוב
 * @param {(font: string) => string} [fontOf] הגופן של טקסט בתוך צורה */
export function wordImages(pg, textRun, existing, captionOf, fontOf = undefined) {
  const media = []
  /** @type {Record<string, any>} צורות, תרשימים ותיבות טקסט, לפי שם התמונה בקובץ – לעריכה חוזרת ברושם */
  const objects = {},
    /** @type {Record<string, any>} מספור הכיתוב של תמונה עטופה: ב־Word הכיתוב שלה הוא רק הטקסט החלופי */
    caps = {},
    shapes = drawnObjects(fontOf)
  let count = 0
  // הטורים במקום שנכתב עכשיו (docx.js)
  let run = {}
  // תמונה בעטיפת טקסט נכנסת לתחילת הפסקה שאחריה
  let floatRun = ''
  function takeFloat() {
    const f = floatRun
    floatRun = ''
    return f
  }
  // הקובץ של התמונה והציור שלה, משותף לכל הצורות שבהן תמונה עומדת. null – סוג ש־Word לא מכיר
  function drawn(a, title) {
    const m = /^data:image\/(png|jpe?g|gif);base64,(.*)$/i.exec(pngOf(a.src) || '')
    if (!m && existing) throw Error('לא ניתן לשמור את סוג התמונה הזה ב־Word. המירו אותה ל־PNG או ל־JPEG.')
    if (!m) return null
    const type = m[1].toLowerCase().replace('jpg', 'jpeg'),
      bin = atob(m[2]),
      bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    const index = ++count
    const ext = type === 'jpeg' ? 'jpg' : type
    const {
      id: k,
      name,
      rid
    } = existing?.allocate(bytes, type) ?? { id: index, name: 'image' + index + '.' + ext, rid: 'rIdImg' + index }
    // צורה שיש לה מקבילה ב־Word נכתבת כאובייקט, והתמונה היא חלופה לתוכנות ישנות (לתרשים אין צורך בחלופה)
    const own = existing ? null : shapes.write(a, pictureXml(a, a.natW / a.natH, pg, run))
    if (!existing && !own?.alone) media.push({ name, bytes, rid, ext, type })
    let [pw, ph] = imgSize(bytes, type)
    // חיתוך: srcRect באלפיות אחוז, והיחס לפי החלק שנשאר
    const cl = +a.cropL || 0,
      cr = +a.cropR || 0,
      ct = +a.cropT || 0,
      cb = +a.cropB || 0
    const crop =
      cl || cr || ct || cb
        ? `<a:srcRect l="${Math.round(cl * 1000)}" t="${Math.round(ct * 1000)}" r="${Math.round(cr * 1000)}" b="${Math.round(cb * 1000)}"/>`
        : ''
    pw = ((pw || 4) * (100 - cl - cr)) / 100
    ph = ((ph || 3) * (100 - ct - cb)) / 100
    const look = pictureXml(a, pw / ph, pg, run)
    const pic = `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${k}" name="${X(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rid}"${look.blip ? `>${look.blip}</a:blip>` : '/>'}${crop}<a:stretch><a:fillRect/></a:stretch></pic:blipFill>${look.spPr}</pic:pic></a:graphicData></a:graphic>`
    const label = title + ' ' + k
    if (a.shape && !existing) objects[label] = own ? { ...a.shape, at: own.at } : a.shape
    /** @param {(size: { cx: number, cy: number, extent: string, spread: boolean }, graphic: string) => string} frame wp:inline או wp:anchor */
    const drawing = frame => {
      const picture = `<w:drawing>${frame(look, pic)}</w:drawing>`
      return `<w:r>${own ? shapes.slot(`<w:drawing>${frame(own, own.graphic)}</w:drawing>`, own.alone ? '' : picture) : picture}</w:r>`
    }
    return { k, look, own, label, drawing, alt: a.alt || (a.shape ? describe(a) : '') }
  }
  const inlineRun = ({ k, label, alt, drawing }) =>
    drawing(
      (z, graphic) =>
        `<wp:inline ${WP}><wp:extent cx="${z.cx}" cy="${z.cy}"/>${z.spread ? z.extent : ''}${docPr(k, label, { alt })}${graphic}</wp:inline>`
    )

  /** תמונה שעומדת בתוך שורה או תא (inline_image) @param {any} n */
  function inline(n) {
    const made = drawn(n.attrs, INLINE_NAME)
    return made ? inlineRun(made) : textRun('[תמונה]', [], {})
  }
  /** @param {any} n @param {{ cols?: number, gap?: number | null }} [at] */
  function image(n, at) {
    if (at) run = at
    const a = n.attrs,
      made = drawn(a, 'תמונה')
    if (!made) return `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr>${textRun('[תמונה]', [], {})}</w:p>`
    const { k, look, own, label, alt, drawing } = made
    const jc = { right: 'start', left: 'end', center: 'center' }[a.align] || 'center'
    const capP = a.caption ? captionOf(n) : '',
      withCaption = xml => (a.cap?.above ? capP + xml : xml + capP)
    // עיגון לראש או לתחתית העמוד: תמונה צפה ביחס לשוליים, הטקסט מעליה ומתחתיה
    if (a.anchor === 'top' || a.anchor === 'bottom') {
      const h = { right: 'right', left: 'left', center: 'center' }[a.align] || 'center'
      return withCaption(
        `<w:p><w:pPr><w:bidi/><w:spacing w:after="0"/></w:pPr>${drawing((z, graphic) => `<wp:anchor ${WP} distT="0" distB="114300" distL="0" distR="0" simplePos="0" relativeHeight="${k}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:align>${h}</wp:align></wp:positionH><wp:positionV relativeFrom="margin"><wp:align>${a.anchor}</wp:align></wp:positionV><wp:extent cx="${z.cx}" cy="${z.cy}"/>${z.extent}<wp:wrapTopAndBottom/>${docPr(k, label, { alt: alt || (existing ? '' : a.caption) })}${graphic}</wp:anchor>`)}</w:p>`
      )
    }
    if (a.wrap === 'around') {
      const h = a.align === 'left' ? 'left' : 'right'
      const float = drawing(
        (z, graphic) =>
          `<wp:anchor ${WP} distT="0" distB="${look.dist.bottom}" distL="${look.dist.side}" distR="${look.dist.side}" simplePos="0" relativeHeight="${k}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="column"><wp:align>${h}</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${z.cx}" cy="${z.cy}"/>${z.extent}<wp:wrapSquare wrapText="bothSides"/>${docPr(k, label, { alt: alt || (existing ? '' : a.caption), title: existing ? '' : a.caption })}${graphic}</wp:anchor>`
      )
      floatRun += trackBlockRuns(n, float)
      if (existing) return withCaption('<w:p><w:pPr><w:bidi/></w:pPr>' + takeFloat() + '</w:p>')
      if (a.cap) caps[label] = a.cap
      return ''
    }
    // בפסקה מימין לשמאל LibreOffice מזיז את הטקסט שבתוך צורה, ולכן פסקה של צורה כתובה משמאל לימין
    const line = own
      ? `<w:bidi w:val="0"/><w:jc w:val="${{ start: 'end', end: 'start' }[jc] || jc}"/>`
      : `<w:bidi/><w:jc w:val="${jc}"/>`
    return withCaption(`<w:p><w:pPr><w:keepNext/>${line}</w:pPr>${inlineRun(made)}</w:p>`)
  }
  return { image, inline, takeFloat, media, objects, caps, shapes }
}
