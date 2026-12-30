// @ts-check
// טקסט בתוך ציור: חלוקה לשורות לפי רוחב, כיוון של כל שורה, והגופנים המוטמעים של רושם.
// תמונת SVG לא רואה את הגופנים של הדף, ולכן גופן מוטמע נכתב לתוך הציור עצמו (רק החלק של האותיות שבשימוש).

export const PT = 96 / 72
export const FONT = 'Frank Ruhl Libre'
const LEADING = 1.3
let canvas = null

export const esc = s =>
  String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] || c)
export const family = font => `'${(font || FONT).replaceAll("'", '')}','${FONT}',serif`

/** מדידה באותו גופן שבו מציירים; size בפיקסלים
 * @param {{ font?: string, bold?: boolean, italic?: boolean }} look @param {number} size */
export function ruler(look, size) {
  canvas ||= document.createElement('canvas').getContext('2d')
  canvas.font = `${look.italic ? 'italic ' : ''}${look.bold ? 700 : 400} ${size}px ${family(look.font)}`
  const g = canvas,
    box = g.measureText('אבגלקץ'),
    font = g.font
  return {
    ascent: box.fontBoundingBoxAscent,
    descent: box.fontBoundingBoxDescent,
    leading: Math.max(size * LEADING, box.fontBoundingBoxAscent + box.fontBoundingBoxDescent),
    /** @param {string} s */
    width(s) {
      g.font = font
      return g.measureText(s).width
    }
  }
}

/** שורות: ירידת שורה של המשתמש, ובתוכה גלישה לפי רוחב. מילה ארוכה מהרוחב נחתכת
 * @param {string} text @param {number} width @param {{ width: (s: string) => number }} rule */
export function wrapLines(text, width, rule) {
  const out = []
  for (const row of text.split('\n')) {
    let line = ''
    for (let word of row.split(' ')) {
      const next = line ? line + ' ' + word : word
      if (rule.width(next) <= width || !next) {
        line = next
        continue
      }
      if (line) out.push(line)
      while (rule.width(word) > width && word.length > 1) {
        let n = word.length - 1
        while (n > 1 && rule.width(word.slice(0, n)) > width) n--
        out.push(word.slice(0, n))
        word = word.slice(n)
      }
      line = word
    }
    out.push(line)
  }
  return out
}

/** הכיוון לפי האות הראשונה; שורה בלי אותיות – מימין לשמאל @param {string} s */
export const isRtl = s => !/^[^\p{L}]*[A-Za-z\u00c0-\u024f]/u.test(s)

/** שורת טקסט אחת. at – x של היישור; anchor – הצד הפיזי שנצמד אליו
 * @param {string} s @param {number} x @param {number} y קו הבסיס @param {'right' | 'center' | 'left'} side @param {string} [more] */
export function textLine(s, x, y, side, more = '') {
  const rtl = isRtl(s),
    anchor = side === 'center' ? 'middle' : (side === 'right') === rtl ? 'start' : 'end'
  return `<text x="${round(x)}" y="${round(y)}" text-anchor="${anchor}" direction="${rtl ? 'rtl' : 'ltr'}"${more}>${esc(s)}</text>`
}
export const round = n => Math.round(n * 100) / 100

// ---------- גופנים ----------
const faces = () => {
  const out = []
  for (const sheet of document.styleSheets) {
    let rules
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    for (const rule of rules) if (rule instanceof CSSFontFaceRule) out.push(rule)
  }
  return out
}
const nameOf = rule => rule.style.getPropertyValue('font-family').replace(/["']/g, '').toLowerCase()
function covers(rule, codes) {
  const range = rule.style.getPropertyValue('unicode-range')
  if (!range) return true
  return range.split(',').some(part => {
    const [a, b] = part.trim().replace(/^u\+/i, '').split('-')
    const from = parseInt(a, 16),
      to = b ? parseInt(b, 16) : from
    return codes.some(c => c >= from && c <= to)
  })
}

/** מחכה לגופנים ומחזיר את ההגדרות של המוטמעים שבהם, לכתיבה בתוך הציור
 * @param {{ font?: string, bold?: boolean }} look @param {string} text @returns {Promise<string>} */
export async function fontCss(look, text) {
  const codes = [...new Set([...text].map(c => c.codePointAt(0) || 0))].filter(c => c > 32)
  if (!codes.length) return ''
  const weight = look.bold ? '700' : '400',
    wanted = [look.font || FONT, FONT].map(x => x.toLowerCase())
  await Promise.all([...new Set(wanted)].map(f => document.fonts.load(`${weight} 20px "${f}"`, text).catch(() => [])))
  const all = faces().filter(r => wanted.includes(nameOf(r)) && covers(r, codes))
  const own = all.filter(r => nameOf(r) === wanted[0])
  return (own.length ? own : all)
    .filter(r => (r.style.getPropertyValue('font-weight') || '400') === weight)
    .map(r => r.cssText)
    .join('')
}
