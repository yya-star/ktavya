// @ts-check
// גופני ערכה, צבעי ערכה וריווח פסקאות – שלושה תפריטים של לשונית "עיצוב" ב־Word. כל אחד משנה חלק אחד של המראה בכל
// החיבור, ואפשר לשלב ביניהם ועם ערכת סגנון (doc/stylesets.js)
import { normalStyle, setBodyLook } from './bodylook.js'
import { formatEdges, parseEdges } from './paraborders.js'
import { SINGLE_LINE } from './spacing.js'
import { lookText, readLook } from './tablelooks.js'

const LEVELS = ['1', '2', '3', '4']

// ---------- גופנים ----------
/** זוגות של גופן לכותרות וגופן לטקסט, רק מהגופנים שמוטמעים ברושם @type {[string, string, string][]} שם, כותרות, טקסט */
export const FONT_PAIRS = [
  ['פרנק־רוהל', 'Frank Ruhl Libre', 'Frank Ruhl Libre'],
  ['דוד', 'David Libre', 'David Libre'],
  ['נוטו סריף', 'Noto Serif Hebrew', 'Noto Serif Hebrew'],
  ['טעמי פרנק (לניקוד)', 'Taamey Frank CLM', 'Taamey Frank CLM'],
  ['כותרות דוד, טקסט פרנק', 'David Libre', 'Frank Ruhl Libre'],
  ['כותרות פרנק, טקסט דוד', 'Frank Ruhl Libre', 'David Libre'],
  ['כותרות נוטו, טקסט דוד', 'Noto Serif Hebrew', 'David Libre'],
  ['כותרות בכתב רש״י, טקסט פרנק', 'Noto Rashi Hebrew', 'Frank Ruhl Libre']
]
/** הגופנים עכשיו; heading ריק – לכותרות גופנים שונים @param {any} meta */
export function themeFonts(meta) {
  const fonts = new Set(LEVELS.map(l => meta.styles.heading[l]?.font))
  return { heading: fonts.size === 1 ? [...fonts][0] : '', body: normalStyle(meta).font }
}
/** @param {any} meta @param {string} heading @param {string} body */
export function setThemeFonts(meta, heading, body) {
  for (const l of LEVELS) meta.styles.heading[l].font = heading
  setBodyLook(meta, { font: body })
}

// ---------- צבעים ----------
/** heads – צבע לכל רמת כותרת · tint – רקע של כותרת מוצללת · band ו־soft – סגנונות הטבלה באותו צבע (tablelooks.js)
 * @typedef {{ id: string, name: string, heads: (string | null)[], line: string, tint: string, band: string, soft: string }} Palette */
/** @type {Palette[]} */
export const PALETTES = [
  {
    id: 'black',
    name: 'שחור',
    heads: [null, null, null, null],
    line: '#404040',
    tint: '#ededed',
    band: 'black',
    soft: 'gray'
  },
  {
    id: 'blue',
    name: 'כחול',
    heads: ['#1f4e79', '#2e75b6', '#1f4e79', '#2e75b6'],
    line: '#1f4e79',
    tint: '#deebf7',
    band: 'blue',
    soft: 'blue'
  },
  {
    id: 'green',
    name: 'ירוק',
    heads: ['#385723', '#548235', '#385723', '#548235'],
    line: '#385723',
    tint: '#e2f0d9',
    band: 'green',
    soft: 'gray'
  },
  {
    id: 'wine',
    name: 'בורדו',
    heads: ['#7b2036', '#a33a52', '#7b2036', '#a33a52'],
    line: '#7b2036',
    tint: '#f6e6ea',
    band: 'wine',
    soft: 'gray'
  },
  {
    id: 'brown',
    name: 'חום',
    heads: ['#6b4a21', '#8a6533', '#6b4a21', '#8a6533'],
    line: '#6b4a21',
    tint: '#f5ecdf',
    band: 'brown',
    soft: 'gold'
  },
  {
    id: 'gray',
    name: 'אפור',
    heads: ['#404040', '#595959', '#404040', '#595959'],
    line: '#595959',
    tint: '#ededed',
    band: 'black',
    soft: 'gray'
  }
]
const WHITE = '#ffffff'
/** @param {any} meta */
export const themePalette = meta =>
  PALETTES.find(p => LEVELS.every((l, i) => inkOf(meta.styles.heading[l]) === (p.heads[i] || '')))?.id || ''
// כותרת באותיות לבנות על רקע מלא: הצבע שלה הוא הרקע
const inkOf = h => ((isWhite(h) ? h.shade : h?.color) || '').toLowerCase().replace('#000000', '')
const isWhite = h => h?.color?.toLowerCase() === WHITE && !!h.shade

/** הכותרות, הקווים והרקעים שלהן, והטבלאות שיש להן סגנון צבעוני. הטקסט הרגיל לא משתנה
 * @param {any} meta @param {Palette} palette @param {import('prosemirror-state').Transaction} tr */
export function setPalette(meta, palette, tr) {
  LEVELS.forEach((l, i) => {
    const h = meta.styles.heading[l],
      ink = palette.heads[i]
    if (isWhite(h)) h.shade = ink || '#000000'
    else {
      if (ink) h.color = ink
      else delete h.color
      if (h.shade) h.shade = palette.tint
    }
    if (h.edges) {
      const edges = parseEdges(h.edges)
      for (const edge of Object.values(edges)) edge.color = palette.line
      h.edges = formatEdges(edges)
    }
    if (h.border) h.borderColor = palette.line
  })
  tr.doc.descendants((node, pos) => {
    if (node.type.name !== 'table') return !node.isTextblock
    const now = readLook(node.attrs.look),
      kind = now && /^(band|soft)-/.exec(now.look.id)?.[1]
    if (now && (kind === 'band' || kind === 'soft'))
      tr.setNodeMarkup(pos, null, { ...node.attrs, look: lookText(`${kind}-${palette[kind]}`, now.parts) })
    return false
  })
}

// ---------- ריווח פסקאות ----------
/** ששת הריווחים של Word: [מזהה, שם, רווח אחרי פסקה בנקודות, מכפיל השורה של Word] @type {[string, string, number, number][]} */
export const PARA_SPACINGS = [
  ['none', 'ללא רווח בין פסקאות', 0, 1],
  ['compact', 'דחוס', 4, 1],
  ['tight', 'צפוף', 6, 1.15],
  ['open', 'פתוח', 10, 1.15],
  ['relaxed', 'רגוע', 6, 1.5],
  ['double', 'כפול', 8, 2]
]
const lookOf = ([, , after, line]) => ({
  spaceBefore: 0,
  spaceAfter: after,
  lh: Math.round(line * SINGLE_LINE * 1000) / 1000
})
// גוף ההערות נשאר בריווח שלו
const TEXT = ['body', 'dibur', 'seif', 'source', 'summary']

/** @param {any} meta @param {string} id */
export function setParaSpacing(meta, id) {
  const spacing = PARA_SPACINGS.find(s => s[0] === id)
  if (!spacing) return
  const look = lookOf(spacing)
  setBodyLook(meta, look)
  for (const key of TEXT) if (meta.styles.para[key]) Object.assign(meta.styles.para[key], look)
}
/** @param {any} meta */
export const paraSpacingOf = meta => {
  const st = normalStyle(meta)
  return (
    PARA_SPACINGS.find(s => {
      const { spaceAfter, lh } = lookOf(s)
      return !st.spaceBefore && (st.spaceAfter || 0) === spaceAfter && Math.abs((st.lh || 0) - lh) < 0.005
    })?.[0] || ''
  )
}
