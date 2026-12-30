// @ts-check
// מסגרת הפסקה כמו ב־Word – הזחה מהסוף (w:ind end), גבול (w:pBdr), רקע (w:shd) ותחנות טאב עם מוליך (w:tabs).
// מאפייני פסקה חדשים (null = לפי הסגנון / בלי): indentEnd (em), border (box|top|bottom|topbottom), borderColor, shade, tabs.
// tabs נשמר כמחרוזת "pos:align:leader[:x];…" – pos במ״מ מתחילת השורה, align = start|center|end|decimal, leader = none|dot|hyphen|line.
// תצוגה: כל טאב מקבל רוחב לפי התחנה שלו (doc/tabplan.js, layout/tabfit.js). תחנה אחת להתחלה בקובץ ישן – tab-size.
// (הטאב עטוף ב־span.tabch: בעורך – editor/tabstops.js, בעימוד – layout/engine/serialize.js). ייצוא/קריאה – io/export/docx.js, io/docx/read.js.
import { hexColor } from './colors.js'

import { late } from './lateattrs.js'
import { edgesCss, formatEdges, parseEdges } from './paraborders.js'

export const FRAME_ATTRS = {
  indentEnd: { default: null },
  border: { default: null },
  borderColor: { default: null },
  shade: { default: null },
  tabs: { default: null },
  ...late(['paragraph', 'heading'], { edges: { default: null } }) // גבול לכל צד לחוד (doc/paraborders.js), גובר על border
}
export const BORDERS = [
  ['', 'בלי'],
  ['box', 'מסגרת'],
  ['top', 'קו מעל'],
  ['bottom', 'קו מתחת'],
  ['topbottom', 'קו מעל ומתחת']
]
export const TAB_ALIGNS = [
  ['start', 'התחלה'],
  ['center', 'מרכז'],
  ['end', 'סוף'],
  ['decimal', 'עשרוני']
]
export const LEADERS = [
  ['none', 'בלי'],
  ['dot', '.....'],
  ['hyphen', '-----'],
  ['line', '____']
]

const FIXED = 'x' // תחנה שעומדת בדיוק במקום שנקבע. תחנת סוף בלי הסימן (מהחלון הישן) היא תמיד בסוף השורה
export function parseTabs(s) {
  if (!s) return []
  return String(s)
    .split(';')
    .map(x => {
      const [pos, align, leader, fixed] = x.split(':')
      return { pos: +pos, align: align || 'start', leader: leader || 'none', fixed: fixed === FIXED }
    })
    .filter(t => t.pos > 0)
    .sort((a, b) => a.pos - b.pos)
}
/** @param {Array<{ pos: number, align: string, leader: string, fixed?: boolean }>} list */
export const formatTabs = list =>
  list.length
    ? list.map(t => [Math.round(t.pos * 10) / 10, t.align, t.leader, ...(t.fixed ? [FIXED] : [])].join(':')).join(';')
    : null

// תחנת הסוף שבסוף השורה, עם המוליך שלה (אם יש) – לתצוגה
export function endTab(s) {
  const t = parseTabs(s)
    .filter(x => x.align === 'end' && !x.fixed)
    .at(-1)
  return t || null
}

/** הסגנון של פסקה או כותרת @param {any} node @param {any} meta */
export const styleFor = (node, meta) =>
  // כותרת במסמך Word היא פסקה בסגנון של הקובץ
  (meta?.word && meta.styles.para[node.attrs.style]) ||
  (node.type.name === 'heading'
    ? meta?.styles.heading[node.attrs.level]
    : node.type.name === 'paragraph'
      ? meta?.styles.para[node.attrs.style || meta.settings.defaultStyle || 'body'] || meta?.styles.para.body
      : null)
/** תחנות הטאב של פסקה: שלה, ואם אין – של הסגנון @param {any} node @param {any} meta @returns {string | null} */
export const tabsOf = (node, meta) => node.attrs.tabs ?? styleFor(node, meta)?.tabs ?? null
/** השפה שבסגנון הפסקה @param {any} node @param {any} meta @returns {string} */
export const langOf = (node, meta) => styleFor(node, meta)?.lang || ''

/** השפה של סגנון: לבדיקת האיות וליצוא ל־Word */
export const STYLE_LANGS = [
  ['', 'כמו החיבור'],
  ['he', 'עברית'],
  ['yi', 'יידיש'],
  ['en', 'אנגלית'],
  ['none', 'בלי בדיקת איות (למשל ארמית)']
]

// CSS לפסקה (מערך הצהרות) ומאפייני data
export function frameCss(a) {
  const s = []
  if (a.indentEnd != null) s.push('margin-inline-end:' + a.indentEnd + 'em')
  const col = a.borderColor || '#444'
  if (a.edges) s.push(...edgesCss(a.edges))
  else if (a.border) {
    const line = '.6pt solid ' + col
    if (a.border === 'box') s.push('border:' + line, 'padding:2pt 4pt')
    if (a.border === 'top' || a.border === 'topbottom') s.push('border-top:' + line, 'padding-top:2pt')
    if (a.border === 'bottom' || a.border === 'topbottom') s.push('border-bottom:' + line, 'padding-bottom:2pt')
  }
  if (a.shade) s.push('background:' + a.shade, ...(a.border || a.edges ? [] : ['padding:1pt 3pt']))
  const tabs = parseTabs(a.tabs),
    first = tabs.find(t => t.align === 'start')
  if (first) s.push('tab-size:' + first.pos + 'mm')
  return s
}
export function frameData(a, attrs) {
  const e = endTab(a.tabs)
  if (a.tabs) attrs['data-tabs'] = a.tabs
  if (e) attrs['data-tabend'] = e.leader
  if (a.border) attrs['data-border'] = a.border
  if (a.edges) attrs['data-edges'] = a.edges
}
export function parseFrame(dom) {
  const out = {},
    st = dom.style
  if (!dom.classList?.contains('blk')) return out // רק פסקאות של רושם (לא רקע של דף אינטרנט שהודבק)
  if (dom.getAttribute('data-tabs')) out.tabs = dom.getAttribute('data-tabs')
  const edges = dom.getAttribute('data-edges')
  if (edges) out.edges = edges === 'none' ? edges : formatEdges(parseEdges(edges))
  if (dom.getAttribute('data-border')) {
    out.border = dom.getAttribute('data-border')
    const c = st.borderTopColor || st.borderBottomColor
    if (c) out.borderColor = hexColor(c) || c
  }
  if (st && st.marginInlineEnd && st.marginInlineEnd.endsWith('em')) out.indentEnd = parseFloat(st.marginInlineEnd)
  if (st && st.backgroundColor) out.shade = hexColor(st.backgroundColor) || st.backgroundColor
  return out
}

// עוטף כל תו טאב בפסקה עם תחנת סוף ב־span.tabch (בעימוד; בעורך – קישוט)
export function wrapTabs(dom) {
  const walk = document.createTreeWalker(dom, NodeFilter.SHOW_TEXT),
    /** @type {Text[]} */ texts = []
  while (walk.nextNode()) {
    const t = /** @type {Text} */ (walk.currentNode)
    if (t.data.includes('\t')) texts.push(t)
  }
  for (const t of texts) {
    const parts = t.data.split('\t'),
      frag = document.createDocumentFragment()
    parts.forEach((p, i) => {
      if (i) {
        const s = document.createElement('span')
        s.className = 'tabch'
        s.textContent = '\t'
        frag.append(s)
      }
      if (p) frag.append(p)
    })
    t.replaceWith(frag)
  }
  const all = dom.querySelectorAll('.tabch')
  if (all.length) all[all.length - 1].classList.add('last')
}
