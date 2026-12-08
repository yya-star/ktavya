// הגדרות חיבור: מערכות הערות, סגנונות, עימוד ותבניות
import { clone } from '../util.js'

export const FORMAT_VERSION = 1

export const FONTS = [
  { id: 'Frank Ruhl Libre', name: 'פרנק־רוהל (מוטמע)' },
  { id: 'David Libre', name: 'דוד (מוטמע)' },
  { id: 'Noto Serif Hebrew', name: 'נוטו סריף – תומך טעמים (מוטמע)' },
  { id: 'Noto Rashi Hebrew', name: 'כתב רש״י (מוטמע)' },
  { id: 'David', name: 'David (Windows)' },
  { id: 'Narkisim', name: 'Narkisim (Windows)' },
  { id: 'FrankRuehl', name: 'FrankRuehl (Windows)' },
  { id: 'Times New Roman', name: 'Times New Roman' },
  { id: 'Miriam', name: 'Miriam (Windows)' },
  { id: 'Guttman Rashi', name: 'גוטמן רש״י (אם מותקן)' },
  { id: 'Taamey Frank CLM', name: 'טעמי פרנק (אם מותקן)' },
  { id: 'Arial', name: 'Arial' },
]

// תפקידי מערכות – משמשים לשיוך אוטומטי בתבניות עימוד
export const ROLES = {
  main: 'ביאור מרכזי', ext: 'הרחבה', source: 'ציונים ומקורות', foot: 'הערות שוליים', end: 'הערות סוף', side: 'כותרת צד', other: 'אחר',review:'בירור פרטי',
}

export function defaultSystems() {
  return [
    { id: 's1', name: 'ביאור', role: 'main', key: 'Mod-1', markFmt: 'paren-heb', labelFmt: 'paren-heb', prefix: '', suffix: '', raise: false, markSize: 0.8, markFont: '', reset: 'none', edit: 'default', color: '#7a4b12', open: '{', close: '}', lead: 'words', leadN: 0 },
    { id: 's2', name: 'הרחבה', role: 'ext', key: 'Mod-2', markFmt: 'star', labelFmt: 'star', prefix: '', suffix: '', raise: true, markSize: 0.75, markFont: '', reset: 'none', edit: 'default', color: '#1d5e8c', open: '', close: '', lead: 'words', leadN: 0 },
    { id: 's3', name: 'ציונים ומקורות', role: 'source', key: 'Mod-3', markFmt: 'bracket-heb', labelFmt: 'bracket-heb', prefix: '', suffix: '', raise: false, markSize: 0.7, markFont: '', reset: 'none', edit: 'default', color: '#5b6b2a', open: '', close: '', lead: 'words', leadN: 0 },
    { id: 's4', name: 'הערות שוליים', role: 'foot', key: 'Mod-4', markFmt: 'num', labelFmt: 'num', prefix: '', suffix: '', raise: true, markSize: 0.7, markFont: '', reset: 'none', edit: 'popup', color: '#6a3d8f', open: '', close: '', lead: 'words', leadN: 0 },
    { id: 's5', name: 'הערות סוף', role: 'end', key: 'Mod-5', markFmt: 'num', labelFmt: 'num', prefix: '', suffix: '.', raise: true, markSize: 0.7, markFont: '', reset: 'none', edit: 'default', color: '#8f3d3d', open: '', close: '', lead: 'words', leadN: 0 },
    { id: 's6', name: 'כותרת צד', role: 'side', key: 'Mod-6', markFmt: 'none', labelFmt: 'none', prefix: '', suffix: '', raise: false, markSize: 0.7, markFont: '', reset: 'none', edit: 'popup', color: '#2d6b5e', open: '', close: '', lead: 'words', leadN: 0 },
  ]
}

// סגנונות פסקה ותווים
export function defaultStyles() {
  return {
    para: {
      body: { name: 'גוף', font: 'Frank Ruhl Libre', size: 13, lh: 1.4, align: 'justify', lastCenter: false, indent2: false, lead: 0, spaceAfter: 2, next: 'body' },
      dibur: { name: 'פסקה עם דיבור המתחיל', font: 'Frank Ruhl Libre', size: 13, lh: 1.4, align: 'justify', lastCenter: false, indent2: false, lead: 2, spaceAfter: 2, next: 'dibur' },
      seif: { name: 'סעיף (הזחת שורה שנייה)', font: 'Frank Ruhl Libre', size: 13, lh: 1.4, align: 'justify', lastCenter: true, indent2: true, lead: 1, spaceAfter: 2, next: 'seif' },
      source: { name: 'מקור / ציטוט', font: 'Noto Rashi Hebrew', size: 11.5, lh: 1.35, align: 'justify', lastCenter: false, indent2: false, lead: 0, spaceAfter: 2, indent: 1.5, next: 'body' },
      summary: { name: 'סיכום ממורכז', font: 'Frank Ruhl Libre', size: 13, lh: 1.4, align: 'center', lastCenter: true, indent2: false, lead: 0, spaceAfter: 4, next: 'body' },
      note: { name: 'גוף הערה', font: 'Frank Ruhl Libre', size: 10.5, lh: 1.32, align: 'justify', lastCenter: false, indent2: false, lead: 0, spaceAfter: 0, next: 'note' },
    },
    heading: {
      1: { font: 'Frank Ruhl Libre', size: 22, deco: 'frame', num: 'none', align: 'center' },
      2: { font: 'Frank Ruhl Libre', size: 17, deco: 'lines', num: 'siman', align: 'center' },
      3: { font: 'Frank Ruhl Libre', size: 14.5, deco: 'plain', num: 'seif', align: 'right' },
      4: { font: 'Frank Ruhl Libre', size: 13, deco: 'underline', num: 'none', align: 'right' },
    },
    chars: {
      dibur: { name: 'דיבור המתחיל', bold: true, font: '', scale: 1.0 },
      source: { name: 'מקור', bold: false, font: '', scale: 0.82, paren: false },
      quote: { name: 'ציטוט', bold: false, font: 'Noto Rashi Hebrew', scale: 0.95 },
      spaced: { name: 'הדגשה במרווח', bold: false, font: '', scale: 1.0 },
      rashi: { name: 'כתב רש״י', bold: false, font: 'Noto Rashi Hebrew', scale: 0.95 },
      inline_note: { name: 'ביאור משולב', bold: false, font: 'Noto Rashi Hebrew', scale: 0.82 },
      lead: { name: 'מילה פותחת', bold: true, font: '', scale: 1.0 },
    },
    headingNumbering: { hier: false },
  }
}

// 2.6: ריווח הספר – ערכות מוכנות לריווח השורות והפסקאות (גוף, ביאורים ומדורים).
// "ספר תורני" היא ברירת המחדל של חיבור חדש; "מרווח" = הערכים שהיו עד 2.5.
export const BOOK_SPACING = {
  tight: { name: 'צפוף (חיסכון בדפים)', body: 1.3, after: 0, source: 1.27, note: 1.25, sec: 1.25 },
  sefer: { name: 'ספר תורני', body: 1.4, after: 2, source: 1.35, note: 1.32, sec: 1.32 },
  airy: { name: 'מרווח לעיון (כמו עד 2.5)', body: 1.55, after: 4, source: 1.5, note: 1.45, sec: 1.45 },
}
export function bookSpacingOf(meta) {
  const P = meta.styles.para, b = P.body || {}
  const secs = meta.layout.sections.filter(s => s.position !== 'hidden')
  for (const [id, v] of Object.entries(BOOK_SPACING)) {
    if (Math.abs((b.lh || 0) - v.body) < 0.001 && (b.spaceAfter || 0) === v.after && secs.every(s => Math.abs((s.lh || 0) - v.sec) < 0.001)) return id
  }
  return ''
}
export function applyBookSpacing(meta, id) {
  const v = BOOK_SPACING[id]; if (!v) return
  const P = meta.styles.para
  for (const k of ['body', 'dibur', 'seif']) if (P[k]) { P[k].lh = v.body; P[k].spaceAfter = v.after }
  if (P.source) { P.source.lh = v.source; P.source.spaceAfter = v.after }
  if (P.summary) { P.summary.lh = v.body; P.summary.spaceAfter = v.after + 2 }
  if (P.note) P.note.lh = v.note
  // סגנונות שהמשתמש הוסיף: רק אם הם בריווח של אחת הערכות
  const known = Object.values(BOOK_SPACING).flatMap(x => [x.body, x.source])
  for (const [k, st] of Object.entries(P)) if (!['body', 'dibur', 'seif', 'source', 'summary', 'note'].includes(k) && known.some(x => Math.abs(x - st.lh) < 0.001)) st.lh = v.body
  for (const L of [meta.layout, ...Object.values(meta.layouts || {})]) for (const s of L.sections || []) s.lh = v.sec
}

// עיצובי כותרות תורניים
export const HEADING_DECOS = {
  plain: 'פשוטה',
  frame: 'מסגרת כפולה',
  lines: 'בין קווים',
  ornament: 'עיטור ❦',
  diamonds: 'יהלומים ◆',
  bracket: 'סוגריים מעוטרים',
  band: 'רקע עדין',
  underline: 'קו תחתון כפול',
  spaced: 'רחבה במרווח',
  drop: 'אות פתיחה גדולה',
  scroll: 'מגילה',
  side: 'פס צד',
  stars: 'כוכבים ✦',
  arch: 'קשת',
}

// הגדרת מדור בעימוד
function sec(id, title, systems, position, opts = {}) {
  return { id, title, systems, position, columns: 1, widthFrac: 1, sideBySide: false, runIn: true, fontSize: 10.5, lh: 1.32, font: 'Frank Ruhl Libre', showTitle: true, rule: true, labelBold: true, lead: 'none', leadN: 2, contMark: true, ...opts }
}

export const TEMPLATES = {
  parallel: {name:'טקסט מקביל',desc:'גוף מול הביאור הראשון בכל פסקה'},
  regular: { name: 'עימוד רגיל', desc: 'גוף רציף והערות בתחתית העמוד' },
  mb: { name: 'משנה ברורה', desc: 'גוף סעיף ומדורים בתחתית בשני טורים' },
  sa: { name: 'שולחן ערוך', desc: 'פירושים בצדדים ומדורים בתחתית' },
  gemara: { name: 'דף גמרא', desc: 'גוף מרכזי, פירוש פנימי וחיצוני' },
}

// בניית פריסה לפי תבנית ותפקידי המערכות
export function templateLayout(tpl, systems) {
  const byRole = r => systems.filter(s => s.role === r).map(s => s.id)
  const other = systems.filter(s => !['main', 'ext', 'source', 'foot', 'end', 'side','review'].includes(s.role)).map(s => s.id)
  const base = {
    template: tpl,
    page: { size: 'A4', w: 210, h: 297, top: 20, bottom: 20, inner: 22, outer: 18, mirror: true, header: true, headerText: 'auto', pageNum: 'bottom-center', pageNumFmt: 'heb', firstPage: 1, headerRule: true },
    body: { columns: 1, sideWidth: 0.26, sideGap: 5 },
    widows: 2, orphans: 2, notesGap: 3, ruleWidth: 0.33,
    sections: [],
  }
  if (tpl === 'regular' || tpl === 'parallel') {
    base.sections = [
      sec('x1', 'ביאור', byRole('main'), 'bottom', { runIn: false, showTitle: false, lead: 'none' }),
      sec('x2', 'הרחבה', byRole('ext'), 'bottom', { runIn: false, showTitle: false }),
      sec('x3', 'מקורות', byRole('source'), 'bottom', { runIn: true, showTitle: false, fontSize: 9.5 }),
      sec('x4', 'הערות', [...byRole('foot'), ...other], 'bottom', { runIn: false, showTitle: false, fontSize: 9.5 }),
      sec('x5', 'הערות', byRole('end'), 'end', { runIn: false }),
      sec('x6', 'כותרות צד', byRole('side'), 'margin', { fontSize: 9, showTitle: false }),
    ]
  } else if (tpl === 'mb') {
    base.page.mirror = true
    base.sections = [
      sec('x1', 'משנה ברורה', byRole('main'), 'bottom', { columns: 2, runIn: true, lead: 'until', fontSize: 10.5 }),
      sec('x2', 'ביאור הלכה', byRole('ext'), 'bottom', { columns: 2, runIn: false, lead: 'until', fontSize: 10 }),
      sec('x3', 'שער הציון', byRole('source'), 'bottom', { columns: 2, runIn: true, fontSize: 9, font: 'Noto Rashi Hebrew' }),
      sec('x4', 'הערות', [...byRole('foot'), ...other], 'bottom', { columns: 1, runIn: true, fontSize: 9, showTitle: false }),
      sec('x5', 'הערות סוף', byRole('end'), 'end', { runIn: false }),
      sec('x6', 'כותרות צד', byRole('side'), 'margin', { fontSize: 9, showTitle: false }),
    ]
  } else if (tpl === 'sa') {
    base.body.sideWidth = 0.27
    base.sections = [
      sec('x1', 'ביאור', byRole('main'), 'inner', { runIn: true, lead: 'until', fontSize: 9.5, font: 'Noto Rashi Hebrew', showTitle: true }),
      sec('x2', 'הרחבה', byRole('ext'), 'outer', { runIn: true, lead: 'until', fontSize: 9.5, font: 'Noto Rashi Hebrew', showTitle: true }),
      sec('x3', 'ציונים', byRole('source'), 'bottom', { columns: 2, runIn: true, fontSize: 9 }),
      sec('x4', 'הערות', [...byRole('foot'), ...other], 'bottom', { columns: 2, runIn: true, fontSize: 9, showTitle: false }),
      sec('x5', 'הערות סוף', byRole('end'), 'end', { runIn: false }),
      sec('x6', 'כותרות צד', byRole('side'), 'margin', { fontSize: 8.5, showTitle: false }),
    ]
  } else if (tpl === 'gemara') {
    base.body.sideWidth = 0.28
    base.page.header = true
    base.sections = [
      sec('x1', 'פירוש פנימי', byRole('main'), 'inner', { runIn: true, lead: 'until', fontSize: 9.5, font: 'Noto Rashi Hebrew', showTitle: false }),
      sec('x2', 'פירוש חיצוני', byRole('ext'), 'outer', { runIn: true, lead: 'until', fontSize: 9.5, font: 'Noto Rashi Hebrew', showTitle: false }),
      sec('x3', 'ציונים', byRole('source'), 'bottom', { columns: 3, runIn: true, fontSize: 8.5, showTitle: false }),
      sec('x4', 'הערות', [...byRole('foot'), ...other], 'bottom', { columns: 2, runIn: true, fontSize: 9, showTitle: false }),
      sec('x5', 'הערות סוף', byRole('end'), 'end', { runIn: false }),
      sec('x6', 'כותרות צד', byRole('side'), 'margin', { fontSize: 8.5, showTitle: false }),
    ]
  }
  base.sections.push(sec('review','בירורים פרטיים',byRole('review'),'hidden'))
  return base
}

export function defaultSettings() {
  return {
    triggers: true,               // תווי פתיחה וסגירה
    noteEdit: 'line',             // מ־2.3: צורת העריכה האחידה לכל הביאורים (line|paragraph|inline|popup|panel)
    backspaceMarker: 'char',      // char | note
    graphemeDelete: true,
    shiftEnter: 'break',          // break | paragraph
    reopenMarker:true,
    copyNotes: true,
    pasteMode: 'match',           // match | keep
    defaultStyle: 'body',
  }
}

export function newDocMeta(title = 'חיבור חדש') {
  const systems = defaultSystems()
  return {
    title,
    created: new Date().toISOString(),
    systems,
    styles: defaultStyles(),
    layout: templateLayout('mb', systems),
    layouts: {},          // פריסות שמורות לכל תבנית
    settings: defaultSettings(),
    profiles: [{ id: 'full', name: 'ספר מלא', hide: [] }],
    profile: 'full',
  }
}

export function switchTemplate(meta, tpl) {
  meta.layouts = meta.layouts || {}
  meta.layouts[meta.layout.template] = clone(meta.layout)
  const prevPage = meta.layout.page
  const prevLh = (meta.layout.sections.find(s => s.position !== 'hidden') || {}).lh
  meta.layout = meta.layouts[tpl] ? clone(meta.layouts[tpl]) : templateLayout(tpl, meta.systems)
  if (!meta.layouts[tpl]) meta.layout.page = { ...meta.layout.page, size: prevPage.size, w: prevPage.w, h: prevPage.h }
  // 2.6: תבנית חדשה מקבלת את ריווח המדורים של החיבור (ולא את ברירת המחדל)
  if (!meta.layouts[tpl] && prevLh) for (const s of meta.layout.sections) s.lh = prevLh
  // מערכות חדשות שאינן משויכות – שייך לפי תפקיד
  ensureSystemsAssigned(meta)
}

export function ensureSystemsAssigned(meta) {
  const assigned = new Set(meta.layout.sections.flatMap(s => s.systems))
  for (const s of meta.systems) {
    if (s.nestedOnly || assigned.has(s.id)) continue
    const fresh = templateLayout(meta.layout.template, [s])
    const target = fresh.sections.find(x => x.systems.includes(s.id))
    const existing = meta.layout.sections.find(x => target && x.id === target.id)
    if (existing) existing.systems.push(s.id)
    else meta.layout.sections.push({ ...(target || fresh.sections[3]), id: 'x' + Math.random().toString(36).slice(2, 6), systems: [s.id] })
  }
}

export const PAGE_SIZES = { A4: [210, 297], A5: [148, 210], B5: [176, 250], Letter: [216, 279], 'ספר 17×24': [170, 240] }
// מידה שאינה ברשימה (למשל מקובץ Word) נשארת בחירה אפשרית
export function pageSizes(page) {
  return page?.size && !Object.hasOwn(PAGE_SIZES, page.size) ? { ...PAGE_SIZES, [page.size]: [page.w, page.h] } : PAGE_SIZES
}
