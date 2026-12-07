// הגדרות חיבור: מערכות הערות, סגנונות, עימוד ותבניות
import { clone } from './util.js'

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
      body: { name: 'גוף', font: 'Frank Ruhl Libre', size: 13, lh: 1.55, align: 'justify', lastCenter: false, indent2: false, lead: 0, spaceAfter: 4, next: 'body' },
      dibur: { name: 'פסקה עם דיבור המתחיל', font: 'Frank Ruhl Libre', size: 13, lh: 1.55, align: 'justify', lastCenter: false, indent2: false, lead: 2, spaceAfter: 4, next: 'dibur' },
      seif: { name: 'סעיף (הזחת שורה שנייה)', font: 'Frank Ruhl Libre', size: 13, lh: 1.55, align: 'justify', lastCenter: true, indent2: true, lead: 1, spaceAfter: 4, next: 'seif' },
      source: { name: 'מקור / ציטוט', font: 'Noto Rashi Hebrew', size: 11.5, lh: 1.5, align: 'justify', lastCenter: false, indent2: false, lead: 0, spaceAfter: 4, indent: 1.5, next: 'body' },
      summary: { name: 'סיכום ממורכז', font: 'Frank Ruhl Libre', size: 13, lh: 1.55, align: 'center', lastCenter: true, indent2: false, lead: 0, spaceAfter: 6, next: 'body' },
      note: { name: 'גוף הערה', font: 'Frank Ruhl Libre', size: 10.5, lh: 1.45, align: 'justify', lastCenter: false, indent2: false, lead: 0, spaceAfter: 0, next: 'note' },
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
  return { id, title, systems, position, columns: 1, widthFrac: 1, sideBySide: false, runIn: true, fontSize: 10.5, lh: 1.45, font: 'Frank Ruhl Libre', showTitle: true, rule: true, labelBold: true, lead: 'none', leadN: 2, contMark: true, ...opts }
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
  meta.layout = meta.layouts[tpl] ? clone(meta.layouts[tpl]) : templateLayout(tpl, meta.systems)
  if (!meta.layouts[tpl]) meta.layout.page = { ...meta.layout.page, size: prevPage.size, w: prevPage.w, h: prevPage.h }
  // מערכות חדשות שאינן משויכות – שייך לפי תפקיד
  ensureSystemsAssigned(meta)
}

export function ensureSystemsAssigned(meta) {
  const assigned = new Set(meta.layout.sections.flatMap(s => s.systems))
  for (const s of meta.systems) {
    if (assigned.has(s.id)) continue
    const fresh = templateLayout(meta.layout.template, [s])
    const target = fresh.sections.find(x => x.systems.includes(s.id))
    const existing = meta.layout.sections.find(x => target && x.id === target.id)
    if (existing) existing.systems.push(s.id)
    else meta.layout.sections.push({ ...(target || fresh.sections[3]), id: 'x' + Math.random().toString(36).slice(2, 6), systems: [s.id] })
  }
}

export const PAGE_SIZES = { A4: [210, 297], A5: [148, 210], B5: [176, 250], Letter: [216, 279], 'ספר 17×24': [170, 240] }
