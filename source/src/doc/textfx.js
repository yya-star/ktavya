// @ts-check
// מסגרת, הצללה ואפקטים למילים בתוך השורה (Word: bdr, shd, outline, shadow): הסימנים בסכמה וההמרה ל־Word ובחזרה.
// המראה לא משנה את רוחב הטקסט: הקו הוא outline ולא border, והצל והמתאר הם של האותיות עצמן – כך שכל מנועי העימוד
// שוברים את השורות באותו מקום. doc/runfx.js מצרף את הקובץ הזה לשני כותבי ה־Word ולקורא.

/** @type {Array<[string, string]>} */
export const BORDER_KINDS = [
  ['single', 'קו רגיל'],
  ['double', 'קו כפול'],
  ['dotted', 'קו מנוקד'],
  ['dashed', 'קו מקווקו']
]
export const BORDER_WIDTHS = [0.5, 0.75, 1, 1.5, 2.25, 3]
export const DEFAULT_SHADE = '#e5e8ed'
const HEX = /^#[0-9a-f]{6}$/i
const okColor = c => (typeof c === 'string' && HEX.test(c) ? c.toLowerCase() : null)
const okKind = k => (BORDER_KINDS.some(([id]) => id === k) ? k : 'single')
const okWidth = v => {
  const pt = +v
  return pt > 0 ? Math.max(0.25, Math.min(6, Math.round(pt * 8) / 8)) : 0.5
}
// ב־Word העובי של קו כפול הוא של כל אחד משני הקווים, וב־CSS של שניהם עם הרווח ביניהם
function outlineOf(/** @type {any} */ { kind, pt, color }) {
  const line = okKind(kind),
    width = line === 'double' ? Math.max(2.25, okWidth(pt) * 3) : okWidth(pt)
  return `outline:${width}pt ${line === 'single' ? 'solid' : line} ${okColor(color) || 'currentColor'}`
}

export const TEXTFX_MARKS = {
  textborder: {
    attrs: { kind: { default: 'single' }, pt: { default: 0.5 }, color: { default: null } },
    parseDOM: [
      {
        tag: 'span[data-tbox]',
        getAttrs: d => ({
          kind: okKind(d.getAttribute('data-tbox')),
          pt: okWidth(d.getAttribute('data-tboxw')),
          color: okColor(d.getAttribute('data-tboxc'))
        })
      }
    ],
    toDOM(m) {
      const { kind, pt, color } = m.attrs
      return [
        'span',
        {
          'data-tbox': okKind(kind),
          'data-tboxw': String(okWidth(pt)),
          'data-tboxc': okColor(color),
          style: outlineOf(m.attrs)
        },
        0
      ]
    }
  },
  textshade: {
    attrs: { color: { default: DEFAULT_SHADE } },
    parseDOM: [
      { tag: 'span[data-tshade]', getAttrs: d => ({ color: okColor(d.getAttribute('data-tshade')) || DEFAULT_SHADE }) }
    ],
    toDOM(m) {
      const color = okColor(m.attrs.color) || DEFAULT_SHADE
      return ['span', { 'data-tshade': color, style: 'background-color:' + color }, 0]
    }
  },
  // אותיות חלולות: רק קו המתאר, בצבע של הטקסט
  textoutline: {
    parseDOM: [{ tag: 'span[data-toutline]' }],
    toDOM() {
      return [
        'span',
        { 'data-toutline': '1', style: '-webkit-text-stroke:.03em currentColor;-webkit-text-fill-color:transparent' },
        0
      ]
    }
  },
  // צל חד ולא מטושטש, כמו ב־Word: כך הוא נשאר חד גם בהדפסה וב־PDF
  textshadow: {
    parseDOM: [{ tag: 'span[data-tshadow]' }],
    toDOM() {
      return ['span', { 'data-tshadow': '1', style: 'text-shadow:.05em .05em 0 #a8a8a8' }, 0]
    }
  }
}

// ---- Word: כתיבה ----
const wordColor = c => (okColor(c) ? c.slice(1).toUpperCase() : 'auto')
/** ממלא את המפתחות outline, shadow, bdr ו־shd של ‎w:rPr
 * @param {readonly any[]} marks @param {Record<string, string>} r */
export function textFxProps(marks, r) {
  for (const { type, attrs } of marks) {
    if (type.name === 'textborder')
      r.bdr = `<w:bdr w:val="${okKind(attrs.kind)}" w:sz="${Math.round(okWidth(attrs.pt) * 8)}" w:space="0" w:color="${wordColor(attrs.color)}"/>`
    else if (type.name === 'textshade')
      r.shd ||= `<w:shd w:val="clear" w:color="auto" w:fill="${wordColor(attrs.color)}"/>`
    else if (type.name === 'textoutline') r.outline = '<w:outline/>'
    else if (type.name === 'textshadow') r.shadow = '<w:shadow/>'
  }
  return r
}

// ---- Word: קריאה ----
/** @type {Record<string, string>} */
const KIND_OF = {
  double: 'double',
  triple: 'double',
  doubleWave: 'double',
  dotted: 'dotted',
  dashed: 'dashed',
  dashSmallGap: 'dashed',
  dotDash: 'dashed',
  dotDotDash: 'dashed'
}
const rgb = hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))
const isHex = v => /^[0-9a-f]{6}$/i.test(v || '')

/** צבע הרקע שמתקבל מ־w:shd, כולל הצללה באחוזים (pct15); ‎null כשאין צבע (או לבן, שלא רואים)
 * @param {any} el @param {(el: any, name: string) => string | null} attr */
export function shadeColor(el, attr) {
  const val = attr(el, 'val') || 'clear'
  if (val === 'nil') return null
  const fill = isHex(attr(el, 'fill')) ? rgb(attr(el, 'fill')) : [255, 255, 255],
    ink = isHex(attr(el, 'color')) ? rgb(attr(el, 'color')) : [0, 0, 0]
  const part = val === 'solid' ? 1 : +(/^pct(\d+)$/.exec(val)?.[1] || 0) / 100
  const mixed = fill.map((v, i) => Math.round(v * (1 - part) + ink[i] * part))
  const color = '#' + mixed.map(v => v.toString(16).padStart(2, '0')).join('')
  return color === '#ffffff' ? null : color
}

/** @param {any} props ‎w:rPr @param {(el: any, name: string) => any} child
 * @param {(el: any, name: string) => string | null} attr @param {any} schema @param {(name: string) => boolean} on */
export function textFxFrom(props, child, attr, schema, on) {
  const out = [],
    M = schema.marks
  const bdr = child(props, 'bdr'),
    val = bdr && attr(bdr, 'val')
  if (bdr && !['nil', 'none'].includes(val)) {
    const color = attr(bdr, 'color')
    out.push(
      M.textborder.create({
        kind: KIND_OF[val] || 'single',
        pt: okWidth((+attr(bdr, 'sz') || 4) / 8),
        color: isHex(color) ? '#' + color.toLowerCase() : null
      })
    )
  }
  const shd = child(props, 'shd'),
    shade = shd && shadeColor(shd, attr)
  if (shade) out.push(M.textshade.create({ color: shade }))
  if (on('outline')) out.push(M.textoutline.create())
  if (on('shadow')) out.push(M.textshadow.create())
  return out
}
