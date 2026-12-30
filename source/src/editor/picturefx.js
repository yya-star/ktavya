// @ts-check
// מראה התמונה: סיבוב, היפוך, מתיחה, מסגרת, פינות מעוגלות, צל, תיקוני צבע ושקיפות.
// כאן הערכים המותרים, החישוב של המקום שהתמונה תופסת (גם מסובבת) וה־HTML שלה – משותף לעורך, לכל מנועי העימוד,
// להדפסה ולייצוא. הכול בסגנון שבתוך התגית, כדי שהמראה יישמר גם בקובץ HTML ובהעתקה.
import { late } from '../doc/lateattrs.js'
import { okColor } from '../doc/colors.js'

/** ערכי ברירת המחדל; ערך כזה לא נכתב לקובץ (doc/lateattrs.js) */
export const PICTURE_DEFAULTS = {
  alt: '', // טקסט חלופי (לא הכיתוב)
  rot: 0, // מעלות, עם כיוון השעון
  flipH: false,
  flipV: false,
  stretch: 1, // הגובה ביחס לגובה הטבעי (1 = בלי עיוות)
  line: '', // סוג המסגרת
  lineW: 1, // עובי בנקודות
  lineC: '#000000',
  round: 0, // רדיוס הפינות, אחוז מהצלע הקצרה
  cut: '', // חיתוך לצורה: ellipse
  shadow: '',
  bright: 0, // בהירות וניגודיות: ‎-100..100
  contrast: 0,
  tone: '',
  fade: 0, // שקיפות באחוזים
  gap: null, // המרחק מהטקסט שמסביב, במ״מ (null = כרגיל)
  shape: null // צורה, תיבת טקסט, תרשים או כתב מעוצב (objects/model.js)
}
export const PICTURE_ATTRS = late(
  'image',
  Object.fromEntries(Object.entries(PICTURE_DEFAULTS).map(([k, v]) => [k, { default: v }]))
)

const LINES = ['solid', 'dashed', 'dotted', 'double']
const SHADOWS = ['br', 'bl', 'all']
const TONES = ['gray', 'bw', 'sepia']

const clamp = (v, min, max, or) => {
  const n = typeof v === 'number' ? v : parseFloat(v)
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : or
}
const tidy = n => Math.round(n * 1000) / 1000
export const turn = deg => tidy(((deg % 360) + 360) % 360)

/** מאפייני המראה של תמונה, אחרי בדיקה (הערכים נכנסים ל־CSS ול־XML)
 * @param {any} a */
export function cleanPicture(a) {
  return {
    alt: typeof a.alt === 'string' ? a.alt : '',
    rot: turn(clamp(a.rot, -3600, 3600, 0)),
    flipH: a.flipH === true,
    flipV: a.flipV === true,
    stretch: clamp(a.stretch, 0.05, 20, 1),
    line: LINES.includes(a.line) ? a.line : '',
    lineW: clamp(a.lineW, 0.25, 30, 1),
    lineC: okColor(a.lineC, '#000000'),
    round: clamp(a.round, 0, 50, 0),
    cut: a.cut === 'ellipse' ? a.cut : '',
    shadow: SHADOWS.includes(a.shadow) ? a.shadow : '',
    bright: clamp(a.bright, -100, 100, 0),
    contrast: clamp(a.contrast, -100, 100, 0),
    tone: TONES.includes(a.tone) ? a.tone : '',
    fade: clamp(a.fade, 0, 100, 0),
    gap: a.gap == null ? null : clamp(a.gap, 0, 50, null),
    shape: a.shape && typeof a.shape === 'object' && !Array.isArray(a.shape) ? a.shape : null
  }
}

/** מה שיש לומר על התמונה במילים: הכיתוב, הטקסט החלופי, או הטקסט של הצורה @param {any} a @returns {string} */
export const describe = a =>
  a.caption ||
  a.alt ||
  String(a.shape?.text || a.shape?.title || '')
    .replace(/\s+/g, ' ')
    .trim()

/** רק מה ששונה מברירת המחדל @param {any} a @returns {Record<string, any> | null} */
export function usedLook(a) {
  const used = Object.entries(cleanPicture(a)).filter(([k, v]) => v !== PICTURE_DEFAULTS[k])
  return used.length ? Object.fromEntries(used) : null
}

const VISUAL = Object.keys(PICTURE_DEFAULTS).filter(k => !['alt', 'lineW', 'lineC', 'gap', 'shape'].includes(k))
/** האם צריך את המבנה המורחב (בלי מאפיינים חדשים ה־HTML של התמונה נשאר כמו שהיה) @param {any} a */
export const hasLook = a => VISUAL.some(k => a[k] !== undefined && a[k] !== PICTURE_DEFAULTS[k])

/**
 * בהירות וניגודיות כמו ב־Word (a:lum): y = (x − ½)·slope + ½ + bright/2. שני פילטרים של CSS נותנים בדיוק את הקו הזה,
 * והסדר ביניהם נבחר כך שאף ערך ביניים לא נחתך.
 * @param {number} bright @param {number} contrast @returns {string}
 */
export function lumFilter(bright, contrast) {
  const b = bright / 200,
    c = Math.min(0.99, contrast / 100),
    slope = c > 0 ? 1 / (1 - c) : 1 + c
  if (!b && !c) return ''
  if (b >= 0) return `contrast(${tidy(slope / (1 + 2 * b))}) brightness(${tidy(1 + 2 * b)})`
  return `brightness(${tidy(slope / (slope - 2 * b))}) contrast(${tidy(slope - 2 * b)})`
}

/** @param {ReturnType<typeof cleanPicture>} p */
function toneFilter(p) {
  const lum = lumFilter(p.bright, p.contrast)
  const tone = { gray: 'grayscale(1)', sepia: 'sepia(1)', bw: 'grayscale(1)' }[p.tone] || ''
  return [tone, lum, p.tone === 'bw' ? 'contrast(1000)' : ''].filter(Boolean).join(' ')
}

/**
 * המקום שהתמונה תופסת. ratio – רוחב חלקי גובה של התמונה עצמה (אחרי חיתוך ומתיחה), בלי סיבוב.
 * wide/tall – הרוחב והגובה של המלבן שמסביב, ביחס לרוחב ולגובה של התמונה עצמה.
 * @param {number} rot @param {number} ratio
 */
export function turnedBox(rot, ratio) {
  const r = (rot * Math.PI) / 180,
    c = Math.abs(Math.cos(r)) < 1e-9 ? 0 : Math.abs(Math.cos(r)),
    s = Math.abs(Math.sin(r)) < 1e-9 ? 0 : Math.abs(Math.sin(r))
  return { wide: c + s / ratio, tall: s * ratio + c, spread: c + s, ratio: (c + s / ratio) / (s + c / ratio) }
}

const pct = v => +(v * 100).toFixed(4) + '%'

// הצל נופל תמיד באותו כיוון בעמוד, גם בתמונה מסובבת או הפוכה
function shadowCss(p) {
  if (!p.shadow) return ''
  if (p.shadow === 'all') return 'box-shadow:0 0 6pt 1pt rgba(0,0,0,.45)'
  const r = (-p.rot * Math.PI) / 180,
    dx = p.shadow === 'bl' ? -3 : 3,
    dy = 3,
    x = (dx * Math.cos(r) - dy * Math.sin(r)) * (p.flipH ? -1 : 1),
    y = (dx * Math.sin(r) + dy * Math.cos(r)) * (p.flipV ? -1 : 1)
  return `box-shadow:${tidy(x)}pt ${tidy(y)}pt 4pt rgba(0,0,0,.4)`
}

/**
 * התיבה של תמונה עם מראה: figure צר או רחב לפי המלבן שמסביב לתמונה המסובבת, והתמונה במרכזו.
 * @param {any} a מאפייני הצומת @param {number} width אחוז מרוחב הטקסט, או מ״מ @param {string} [unit]
 * @param {number} ratio רוחב חלקי גובה אחרי חיתוך @param {(attrs: any) => any} picture יוצר את תגית התמונה
 * @returns {{ width: string, inset: boolean, box: any[] }} inset – יש מקום לקו מסביב, ואסור שיתמזג עם השוליים של הפסקה
 */
export function pictureBox(a, width, ratio, picture, unit = '%') {
  const p = cleanPicture(a),
    own = ratio / p.stretch,
    t = turnedBox(p.rot, own),
    line = p.line ? p.lineW : 0,
    loss = tidy(line * (t.wide - t.spread)),
    share = +(width * t.wide).toFixed(4) + unit,
    rx = p.round / 100 / Math.max(1, own),
    ry = (p.round / 100) * Math.min(1, own),
    corner = p.cut ? 'border-radius:50%' : p.round ? `border-radius:${pct(rx)} / ${pct(ry)}` : ''
  const flip = p.flipH || p.flipV ? ` scale(${p.flipH ? -1 : 1},${p.flipV ? -1 : 1})` : ''
  const place = [
    'position:absolute',
    `width:${pct(1 / t.wide)}`,
    `height:${pct(1 / t.tall)}`,
    `left:${pct((1 - 1 / t.wide) / 2)}`,
    `top:${pct((1 - 1 / t.tall) / 2)}`,
    p.rot || flip ? `transform:${p.rot ? `rotate(${p.rot}deg)` : ''}${flip}`.trim() : ''
  ]
  const filter = toneFilter(p)
  const img = [filter && `filter:${filter}`, p.fade && `opacity:${tidy(1 - p.fade / 100)}`].filter(Boolean).join(';')
  const css = (...list) => list.filter(Boolean).join(';')
  const shadow = shadowCss(p)
  const parts = [
    ['div', { class: 'imgwin', style: css('position:absolute', 'inset:0', 'overflow:hidden', corner) }, picture(img)]
  ]
  if (line || shadow)
    parts.unshift([
      'div',
      {
        class: 'imgline',
        style: css(
          'position:absolute',
          `inset:${line ? -line / 2 + 'pt' : 0}`,
          'box-sizing:border-box',
          'z-index:1',
          'pointer-events:none',
          line && `border:${p.lineW}pt ${p.line} ${p.lineC}`,
          corner,
          shadow
        )
      }
    ])
  return {
    width: loss ? `calc(${share} - ${loss}pt)` : share,
    inset: line > 0,
    box: [
      'div',
      {
        class: 'imgbox fx',
        style: css(
          'position:relative',
          'width:auto',
          line && `margin:${tidy((line * t.spread) / 2)}pt`,
          `aspect-ratio:${t.ratio.toFixed(5)}`
        )
      },
      ['div', { class: 'imgpic', style: css(...place) }, ...parts]
    ]
  }
}
