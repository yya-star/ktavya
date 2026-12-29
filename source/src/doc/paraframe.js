// @ts-check
// מסגרת הפסקה כמו ב־Word – הזחה מהסוף (w:ind end), גבול (w:pBdr), רקע (w:shd) ותחנות טאב עם מוליך (w:tabs).
// מאפייני פסקה חדשים (null = לפי הסגנון / בלי): indentEnd (em), border (box|top|bottom|topbottom), borderColor, shade, tabs.
// tabs נשמר כמחרוזת "pos:align:leader;…" – pos במ״מ מתחילת השורה, align = start|center|end, leader = none|dot|hyphen|line.
// תצוגה: tab-size לפי התחנה הראשונה; תחנה אחרונה מיושרת לסוף עם מוליך – הטקסט שאחריה נדחף לסוף השורה עם נקודות
// (הטאב עטוף ב־span.tabch: בעורך – editor/tabstops.js, בעימוד – layout/engine/serialize.js). ייצוא/קריאה – io/export/docx.js, io/docx/read.js.

export const FRAME_ATTRS = {
  indentEnd: { default: null },
  border: { default: null },
  borderColor: { default: null },
  shade: { default: null },
  tabs: { default: null }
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
  ['end', 'סוף']
]
export const LEADERS = [
  ['none', 'בלי'],
  ['dot', '.....'],
  ['hyphen', '-----'],
  ['line', '____']
]

export function parseTabs(s) {
  if (!s) return []
  return String(s)
    .split(';')
    .map(x => {
      const [pos, align, leader] = x.split(':')
      return { pos: +pos, align: align || 'start', leader: leader || 'none' }
    })
    .filter(t => t.pos > 0)
    .sort((a, b) => a.pos - b.pos)
}
export const formatTabs = list =>
  list.length ? list.map(t => [Math.round(t.pos * 10) / 10, t.align, t.leader].join(':')).join(';') : null

// תחנת הסוף עם מוליך (אם יש) – לתצוגה
export function endTab(s) {
  const t = parseTabs(s)
    .filter(x => x.align === 'end')
    .at(-1)
  return t || null
}

/** הסגנון של פסקה או כותרת @param {any} node @param {any} meta */
const styleFor = (node, meta) =>
  node.type.name === 'heading'
    ? meta?.styles.heading[node.attrs.level]
    : node.type.name === 'paragraph'
      ? meta?.styles.para[node.attrs.style || meta.settings.defaultStyle || 'body'] || meta?.styles.para.body
      : null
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
  if (a.border) {
    const line = '.6pt solid ' + col
    if (a.border === 'box') s.push('border:' + line, 'padding:2pt 4pt')
    if (a.border === 'top' || a.border === 'topbottom') s.push('border-top:' + line, 'padding-top:2pt')
    if (a.border === 'bottom' || a.border === 'topbottom') s.push('border-bottom:' + line, 'padding-bottom:2pt')
  }
  if (a.shade) s.push('background:' + a.shade, ...(a.border ? [] : ['padding:1pt 3pt']))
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
}
export function parseFrame(dom) {
  const out = {},
    st = dom.style
  if (!dom.classList?.contains('blk')) return out // רק פסקאות של רושם (לא רקע של דף אינטרנט שהודבק)
  if (dom.getAttribute('data-tabs')) out.tabs = dom.getAttribute('data-tabs')
  if (dom.getAttribute('data-border')) {
    out.border = dom.getAttribute('data-border')
    const c = st.borderTopColor || st.borderBottomColor
    if (c) out.borderColor = toHex(c)
  }
  if (st && st.marginInlineEnd && st.marginInlineEnd.endsWith('em')) out.indentEnd = parseFloat(st.marginInlineEnd)
  if (st && st.backgroundColor) out.shade = toHex(st.backgroundColor)
  return out
}
function toHex(c) {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c)
  return m ? '#' + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join('') : c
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
