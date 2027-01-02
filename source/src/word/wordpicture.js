// @ts-check
// תמונה שהגיעה ממסמך Word בתוך שורה או תא נשמרת כמו שהיא (word_object). כאן המאפיינים שלה, כדי שאפשר יהיה לערוך אותה
// כמו כל תמונה: עם השינוי הראשון היא הופכת ל־inline_image. תמונה צפה נשארת כמו במקור, כי בשורה היא הייתה מאבדת את מקומה.
import { docState } from '../ctx/doc.js'
import { inlinePictureAttrs } from '../doc/inlinepicture.js'
import { PT_MM } from '../doc/picturesize.js'
import { ImageFigure } from '../editor/figure.js'
import { pictureLook, readCrop } from '../io/docx/pictureprops.js'
import { EMU_PER_MM } from '../io/ooxml.js'

// ה־XML השמור הוא קטע בלי ההצהרות של המסמך; לקריאה מספיק שלכל קידומת תהיה הצהרה כלשהי
function parse(raw) {
  const names = [...new Set([...raw.matchAll(/[<\s/]([\w.-]+):[\w.-]+/g)].map(m => m[1]))].filter(n => !/^xml/.test(n))
  const xml = new DOMParser().parseFromString(
    `<x ${names.map(n => `xmlns:${n}="urn:${n}"`).join(' ')}>${raw}</x>`,
    'application/xml'
  )
  return xml.getElementsByTagName('parsererror').length ? null : xml.documentElement
}

/** המידות הטבעיות (ImageFigure.sizes) נחוצות לחישוב המתיחה; כשעוד לא נקראו היא לא תופיע
 * @param {any} node @param {{ floating?: boolean, objects?: Record<string, string> }} [how] floating – גם תמונה צפה */
export function wordPicture(node, { floating = false, objects = docState.tab?.wordPkg?.objects } = {}) {
  if (node?.type.name !== 'word_object' || !node.attrs.src) return null
  const root = parse(objects?.[node.attrs.key] || ''),
    drawings = root ? [...root.getElementsByTagNameNS('*', 'drawing')] : []
  if (drawings.length !== 1 || drawings[0].getElementsByTagNameNS('*', 'blip').length !== 1) return null
  const [drawing] = drawings
  if (!floating && !drawing.getElementsByTagNameNS('*', 'inline').length) return null
  const { src, w } = node.attrs,
    [natW = null, natH = null] = ImageFigure.sizes.get(src) || [],
    a = { src, natW, natH, ...readCrop(drawing) },
    look = pictureLook(drawing, a, EMU_PER_MM * 100)
  return inlinePictureAttrs({ ...a, ...look, w: w + (look.line ? look.lineW * PT_MM : 0) })
}

/** המאפיינים שהיו לתמונה כזו לפני השינוי הראשון, לפי מה ששמור בקובץ (wordmode/pictureKeep.js)
 * @param {string} raw @param {{ natW?: number | null, natH?: number | null }} size המידות הטבעיות של הצומת שנערך */
export function pictureInFile(raw, { natW = null, natH = null }) {
  const root = parse(raw),
    drawing = root?.getElementsByTagNameNS('*', 'drawing')[0]
  if (!drawing) return {}
  const a = { natW, natH, ...readCrop(drawing) },
    look = pictureLook(drawing, a, EMU_PER_MM * 100),
    width = Number(drawing.getElementsByTagNameNS('*', 'extent')[0]?.getAttribute('cx')) / EMU_PER_MM
  return inlinePictureAttrs({ ...a, ...look, w: width + (look.line ? look.lineW * PT_MM : 0) })
}
