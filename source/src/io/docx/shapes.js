// @ts-check
// צורות, תיבות טקסט, כתב מעוצב ותרשימים של Word, שנקראים לפני גוף המסמך (הציור שלהם אסינכרוני).
// אובייקט שנכתב ברושם חוזר כמו שהיה, ומה ששונה בו ב־Word גובר. אובייקט שאין לו מקבילה ברושם נשאר לקריאה הרגילה (drawings.js).
import { cleanObject, MAX_TEXT } from '../../objects/model.js'
import { neededHeight } from '../../objects/drawshape.js'
import { FONT } from '../../objects/typeset.js'
import { renderObject } from '../../objects/render.js'
import { describe } from '../../editor/picturefx.js'
import { wordContext } from '../../word/wordimport.js'
import { closest } from '../../word/tableobject.js'
import { cleanCap, isNumbered } from '../../doc/captions.js'
import { WORD_FONTS } from '../wordfonts.js'
import { EMU_PER_MM, R_NS, W_NS } from '../ooxml.js'
import { W14_NS } from '../shapes/art.js'
import { colorReader } from '../shapes/colors.js'
import { readShape } from '../shapes/read.js'
import { chartXml } from '../shapes/chart.js'
import { readChart } from '../shapes/chartread.js'
import { A_NS, shapeXml } from '../shapes/write.js'
import { attr, child, word } from './parts.js'
import { placeOf } from './shapeplace.js'

const kid = (node, name) => node && [...node.children].find(n => n.localName === name)
const deep = (node, ...path) => path.reduce((n, name) => kid(n, name), node)
const first = (node, name) => node.getElementsByTagNameNS('*', name)[0]
const same = (a, b) =>
  typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.03 : JSON.stringify(a) === JSON.stringify(b)

/** ההגדרה השמורה, ומה שהשתנה ב־Word מאז: ההבדל בין הקובץ למה שרושם כתב
 * @param {any} saved @param {any} wrote @param {any} found */
function withEdits(saved, wrote, found) {
  const out = { ...saved }
  for (const [key, value] of Object.entries(found)) {
    if (same(value, wrote[key]) || value === undefined) continue
    // LibreOffice לא שומר שהמלבן הוא תיבת טקסט
    if (key === 'kind' && value === 'shape' && saved.kind === 'text') continue
    // גופן שהוחלף בייצוא לגופן של Word לא השתנה
    if (key === 'font' && value === WORD_FONTS[saved.font || FONT]) continue
    out[key] = value
  }
  return out
}

// הזווית של קו נמדדת מהמלבן שלו, ועיגול שלו בשמירה מזיז אותה מעט
const sameTurn = (a, b) => {
  const gap = Math.abs((a?.rot || 0) - (b.rot || 0))
  return !!a?.flipH === !!b.flipH && !!a?.flipV === !!b.flipV && Math.min(gap, 360 - gap) < 0.1
}

const parse = xml => new DOMParser().parseFromString(xml, 'application/xml').documentElement

/** האובייקט כפי שרושם כתב אותו לקובץ, בקריאה חזרה */
function writtenShape(saved, at, ctx) {
  const { xml } = shapeXml(saved, at)
  const root = parse(`<r xmlns:w="${W_NS}" xmlns:a="${A_NS}" xmlns:w14="${W14_NS}">${xml}</r>`)
  return readShape(root.children[0], ctx, { k: at.k, own: true })
}

/** התרשים כפי שרושם כתב אותו @param {any} saved @param {any} at @param {any} ctx */
const writtenChart = (saved, at, ctx) => ({
  shape: { ...readChart(parse(chartXml(saved, at.k)), ctx.colorOf, at.k), ...sizeOf(at, at.k) },
  turn: {}
})
const sizeOf = ({ cx, cy }, k) => ({ w: cx / EMU_PER_MM / k, h: cy / EMU_PER_MM / k })

/** קורא את חלקי התרשימים, לפי הקשרים של המסמך @param {any} read */
async function chartParts(read) {
  const rels = await read('word/_rels/document.xml.rels').catch(() => null),
    targets = new Map([...(rels?.children || [])].map(r => [r.getAttribute('Id'), r.getAttribute('Target') || '']))
  /** @param {Element} object c:chart @param {Element} node w:drawing @param {any} ctx @param {number} k */
  return async (object, node, ctx, k) => {
    const target = targets.get(object.getAttributeNS(R_NS, 'id')) || '',
      root = target && (await read(target.startsWith('/') ? target.slice(1) : 'word/' + target)),
      shape = root && readChart(root, ctx.colorOf, k),
      size = kid(node.children[0], 'extent'),
      emu = name => Number(size?.getAttribute(name) || 0)
    return shape ? { shape: { ...shape, ...sizeOf({ cx: emu('cx'), cy: emu('cy') }, k) }, turn: {} } : null
  }
}

/** תיבה של Word שגבוהה מדי או רחבה מדי, ותיבה שהטקסט שלה לא נכנס בגובה שלה ברושם */
function fitted(shape, roomMm, pageMm) {
  const s = cleanObject({ ...shape, w: Math.min(shape.w || 0, roomMm) || undefined })
  if (s.kind !== 'shape' && s.kind !== 'text') return s
  const need = neededHeight(s)
  if (Math.max(need, s.h) > pageMm) return null // לא נכנס בעמוד: הטקסט יעבור כטקסט רגיל
  return need > s.h ? { ...s, grow: true } : s
}

/**
 * @param {any} read zipParts
 * @param {{ main: any, styles: any, numbering: any, ktMeta: any, textW: number, roomAt: (node: Element) => number, sect: any }} c
 * @returns {Promise<Map<Element, { attrs: any, ahead: boolean, w: number }>>} לפי תגית הציור, שהתוכן שלה הוצא מהמסמך.
 * w – הרוחב במ״מ של אובייקט שעומד בתוך שורה או תא, או 0
 */
export async function readDrawings(read, { main, styles, numbering, ktMeta, textW, roomAt, sect }) {
  const out = new Map(),
    keptOf = node => ktMeta?.objects?.[deep(node.children[0], 'docPr')?.getAttribute('name') || ''],
    // בתא נקרא רק אובייקט של רושם. ציור שבתוך ציור שייך לו
    found = [...(main?.getElementsByTagNameNS('*', 'drawing') || [])].filter(
      n =>
        word(n, 'drawing') &&
        !closest(n, 'txbxContent') &&
        !closest(n, 'Fallback') &&
        (!closest(n, 'tc') || keptOf(n)?.at)
    )
  const wanted = found.flatMap(node => {
    const data = deep(node.children[0], 'graphic', 'graphicData'),
      object = kid(data, 'wsp') || kid(data, 'chart')
    return object ? [{ node, object }] : []
  })
  if (!wanted.length) return out
  const ctx = {
    styles: await wordContext(read, styles, numbering),
    colorOf: colorReader(await read('word/theme/theme1.xml').catch(() => null))
  }
  const chartOf = await chartParts(read)
  const size = child(sect, 'pgSz'),
    margins = child(sect, 'pgMar'),
    tall = ((+attr(size, 'h') || 16838) - (+attr(margins, 'top') || 1440) - (+attr(margins, 'bottom') || 1440)) * 635

  for (const { node, object } of wanted)
    try {
      // טקסט ארוך ממה שצורה ברושם מכילה עובר כטקסט רגיל, ולא נחתך
      if ((first(object, 'txbxContent')?.textContent.length || 0) > MAX_TEXT) continue
      const about = deep(node.children[0], 'docPr'),
        name = about?.getAttribute('name') || '',
        kept = keptOf(node),
        at = kept?.at || null, // נכתב כאובייקט ולא כתמונה
        k = at?.k || 1,
        isChart = object.localName === 'chart',
        got = isChart ? await chartOf(object, node, ctx, k) : readShape(object, ctx, { k, own: !!at })
      if (!got && !at) continue
      // רקע שמאחורי הטקסט: ברושם אין חפיפה, וכשורה משלו הוא היה דוחף את הטקסט
      const behind = /^(1|true)$/.test(first(node, 'anchor')?.getAttribute('behindDoc') || '')
      if (behind && !at && !isChart && !first(object, 'txbxContent')?.textContent.trim()) continue
      const place = placeOf(node, textW, sect, !!at),
        room = place.anchor ? textW : roomAt(node)
      /** @type {any} */
      let shape = got?.shape,
        turn = got?.turn,
        width = 0,
        line = 0
      if (at) {
        const saved = cleanObject(kept),
          wrote = isChart ? writtenChart(saved, at, ctx) : writtenShape(saved, at, ctx)
        // תרשים שהפך ב־Word לסוג שאין ברושם נשאר כמו שנשמר
        shape = withEdits(saved, wrote?.shape || {}, shape || {})
        if (!turn || sameTurn(wrote?.turn, turn)) turn = { rot: at.rot, flipH: at.flipH, flipV: at.flipV }
        if (same(cleanObject(shape).w, saved.w)) [width, line] = [at.width, at.w]
      } else shape = fitted(shape, (room / EMU_PER_MM) * 0.99, (tall / EMU_PER_MM) * 0.9)
      if (!shape) continue
      const made = await renderObject(shape)
      if (at && !same(made.shape.w, cleanObject(kept).w)) width = line = 0
      width ||= Math.min(100, Math.max(5, Math.round(((made.shape.w * k * EMU_PER_MM) / room) * 1e5) / 1e3))
      const inside = at?.w || closest(node, 'tc')
      /** @type {any} */
      const attrs = { ...made, width, ...place }
      for (const [key, v] of Object.entries(turn)) if (v) attrs[key] = v
      const alt = about?.getAttribute('descr'),
        title = about?.getAttribute('title')
      // בלי טקסט חלופי משלו נכתב הטקסט של הצורה. הוא נשאר בקובץ גם כשהטקסט שונה ב־Word
      if (alt && ![made.shape, at && kept].some(shape => shape && alt === describe({ shape }))) attrs.alt = alt
      if (at && alt === title) delete attrs.alt
      // הכיתוב של אובייקט שהטקסט עוטף אותו נשמר בכותרת שלו (docximages.js)
      if (at && attrs.wrap && title) {
        attrs.caption = title
        const cap = cleanCap(ktMeta.caps?.[name])
        if (cap && isNumbered({ caption: title, cap })) attrs.cap = cap
      }
      out.set(emptied(node), {
        attrs,
        ahead: !!first(node, 'anchor'),
        w: inside ? line || Math.round(made.shape.w * k * 1000) / 1000 : 0
      })
    } catch (error) {
      console.warn('docx: צורה לא נקראה', error)
    }
  return out
}

/** במקום הציור (וחלופת התמונה שלו) נשארת תגית ריקה, כדי שהטקסט שבתוכו לא ייחשב כטקסט של הפסקה @param {Element} node */
function emptied(node) {
  const whole = closest(node, 'AlternateContent') || node,
    mark = node.ownerDocument.createElementNS(node.namespaceURI, node.nodeName)
  whole.replaceWith(mark)
  return mark
}
