// הגדרות חיבור: מערכות הערות, סגנונות, עימוד ותבניות
import { clone } from '../util.js'
import { HEAD_LOOKS } from '../shared/ornaments/data/heads.js'
import { FOOT_NEW } from './hfedges.js'
import { PAGE_SIZES } from './papersizes.js'
import { TAB_GAP } from './tabplan.js'
import { enterLook, leaveLook } from './looks.js'
import { PRINTED_PAGES } from './readypages.js'
import { centerLastLines } from './lastlines.js'
import { mbLayoutLook, mbStyles, startMbLook } from './mblook.js'

export { PAGE_SIZES }
export const FORMAT_VERSION = 1

export const FONTS = [
  { id: 'Frank Ruhl Libre', name: 'פרנק־רוהל (מוטמע)' },
  { id: 'David Libre', name: 'דוד (מוטמע)' },
  { id: 'Noto Serif Hebrew', name: 'נוטו סריף – תומך טעמים (מוטמע)' },
  { id: 'Noto Rashi Hebrew', name: 'כתב רש״י (מוטמע)' },
  { id: 'Mekorot', name: 'מקורות – כתב רש״י (מוטמע)' },
  { id: 'Taamey Frank CLM', name: 'טעמי פרנק – ניקוד וטעמים (מוטמע)' },
  { id: 'David', name: 'David (Windows)' },
  { id: 'Narkisim', name: 'Narkisim (Windows)' },
  { id: 'FrankRuehl', name: 'FrankRuehl (Windows)' },
  { id: 'Times New Roman', name: 'Times New Roman' },
  { id: 'Miriam', name: 'Miriam (Windows)' },
  { id: 'Guttman Rashi', name: 'גוטמן רש״י (אם מותקן)' },
  { id: 'Arial', name: 'Arial' }
]

// תפקידי מערכות – משמשים לשיוך אוטומטי בתבניות עימוד
export const ROLES = {
  main: 'ביאור מרכזי',
  ext: 'הרחבה',
  source: 'ציונים ומקורות',
  foot: 'הערות שוליים',
  end: 'הערות סוף',
  side: 'כותרת צד',
  other: 'אחר',
  review: 'בירור פרטי'
}

// טורים לביאורי מערכת בפריסת הדפסה (1–3). להערות שוליים גם footCols (טורי הערות השוליים בקובץ Word).
// ברירת המחדל של החיבור – settings.noteCols: בחיבור חדש בפריסת הדפסה 2 (printlayout.js applyNewDocLayout); בחיבור
// קיים ובקובץ Word שנפתח – טור אחד, כמו שהיה.
// הערות סוף וכותרות צד לא נכנסות לבלוק שבתחתית העמוד, ולכן תמיד טור אחד
export function noteColsOf(meta, sys) {
  const s = typeof sys === 'string' ? meta.systems.find(x => x.id === sys) : sys
  if (!s || s.role === 'end' || s.role === 'side') return 1
  const v = s.pwCols || (s.role === 'foot' ? meta.settings?.footCols : 0) || meta.settings?.noteCols || 1
  return Math.min(3, Math.max(1, Math.round(+v) || 1))
}

export function defaultSystems() {
  return [
    {
      id: 's1',
      // שמות כלליים בחיבור חדש (חיבור קיים שומר את השמות שלו בקובץ); הערות שוליים, הערות סוף וכותרות צד – בשמן
      name: 'הערות א׳',
      role: 'main',
      key: 'Mod-1',
      markFmt: 'paren-heb',
      labelFmt: 'paren-heb',
      prefix: '',
      suffix: '',
      raise: false,
      markSize: 0.8,
      markFont: '',
      reset: 'none',
      edit: 'default',
      color: '#7a4b12',
      open: '{',
      close: '}',
      lead: 'words',
      leadN: 0
    },
    {
      id: 's2',
      name: 'הערות ב׳',
      role: 'ext',
      key: 'Mod-2',
      markFmt: 'star',
      labelFmt: 'star',
      prefix: '',
      suffix: '',
      raise: true,
      markSize: 0.75,
      markFont: '',
      reset: 'none',
      edit: 'default',
      color: '#1d5e8c',
      open: '',
      close: '',
      lead: 'words',
      leadN: 0
    },
    {
      id: 's3',
      name: 'הערות ג׳',
      role: 'source',
      key: 'Mod-3',
      markFmt: 'bracket-heb',
      labelFmt: 'bracket-heb',
      prefix: '',
      suffix: '',
      raise: false,
      markSize: 0.7,
      markFont: '',
      reset: 'none',
      edit: 'default',
      color: '#5b6b2a',
      open: '',
      close: '',
      lead: 'words',
      leadN: 0
    },
    {
      id: 's4',
      name: 'הערות שוליים',
      role: 'foot',
      key: 'Mod-4',
      markFmt: 'num',
      labelFmt: 'num',
      prefix: '',
      suffix: '',
      raise: true,
      markSize: 0.7,
      markFont: '',
      reset: 'none',
      edit: 'default',
      color: '#6a3d8f',
      open: '',
      close: '',
      lead: 'words',
      leadN: 0
    },
    {
      id: 's5',
      name: 'הערות סוף',
      role: 'end',
      key: 'Mod-5',
      markFmt: 'num',
      labelFmt: 'num',
      prefix: '',
      suffix: '.',
      raise: true,
      markSize: 0.7,
      markFont: '',
      reset: 'none',
      edit: 'default',
      color: '#8f3d3d',
      open: '',
      close: '',
      lead: 'words',
      leadN: 0
    },
    {
      id: 's6',
      name: 'כותרת צד',
      role: 'side',
      key: 'Mod-6',
      markFmt: 'none',
      labelFmt: 'none',
      prefix: '',
      suffix: '',
      raise: false,
      markSize: 0.7,
      markFont: '',
      reset: 'none',
      edit: 'default',
      color: '#2d6b5e',
      open: '',
      close: '',
      lead: 'words',
      leadN: 0
    }
  ]
}

// סגנונות פסקה ותווים
export function defaultStyles() {
  return {
    para: {
      body: {
        name: 'גוף',
        font: 'Frank Ruhl Libre',
        size: 13,
        lh: 1.4,
        align: 'justify',
        lastCenter: false,
        indent2: false,
        lead: 0,
        spaceAfter: 2,
        next: 'body'
      },
      dibur: {
        name: 'פסקה עם דיבור המתחיל',
        font: 'Frank Ruhl Libre',
        size: 13,
        lh: 1.4,
        align: 'justify',
        lastCenter: false,
        indent2: false,
        lead: 1,
        spaceAfter: 2,
        next: 'dibur'
      },
      seif: {
        name: 'סעיף (הזחת שורה שנייה)',
        font: 'Frank Ruhl Libre',
        size: 13,
        lh: 1.4,
        align: 'justify',
        lastCenter: true,
        indent2: true,
        lead: 1,
        spaceAfter: 2,
        next: 'seif'
      },
      source: {
        name: 'מקור / ציטוט',
        font: 'Noto Rashi Hebrew',
        size: 11.5,
        lh: 1.35,
        align: 'justify',
        lastCenter: false,
        indent2: false,
        lead: 0,
        spaceAfter: 2,
        indent: 1.5,
        next: 'body'
      },
      summary: {
        name: 'סיכום ממורכז',
        font: 'Frank Ruhl Libre',
        size: 13,
        lh: 1.4,
        align: 'center',
        lastCenter: true,
        indent2: false,
        lead: 0,
        spaceAfter: 4,
        next: 'body'
      },
      note: {
        name: 'גוף הערה',
        font: 'Frank Ruhl Libre',
        size: 10.5,
        lh: 1.32,
        align: 'justify',
        lastCenter: false,
        indent2: false,
        lead: 0,
        spaceAfter: 0,
        next: 'note'
      }
    },
    heading: {
      1: { font: 'Frank Ruhl Libre', size: 22, deco: 'plain', num: 'none', align: 'center' },
      2: { font: 'Frank Ruhl Libre', size: 17, deco: 'lines', num: 'siman', align: 'center' },
      3: { font: 'Frank Ruhl Libre', size: 14.5, deco: 'plain', num: 'seif', align: 'right' },
      4: { font: 'Frank Ruhl Libre', size: 13, deco: 'underline', num: 'none', align: 'right' }
    },
    chars: {
      dibur: { name: 'דיבור המתחיל', bold: true, font: '', scale: 1.0 },
      source: { name: 'מקור', bold: false, font: '', scale: 0.82, paren: false },
      quote: { name: 'ציטוט', bold: false, font: 'Noto Rashi Hebrew', scale: 0.95 },
      spaced: { name: 'הדגשה במרווח', bold: false, font: '', scale: 1.0 },
      rashi: { name: 'כתב רש״י', bold: false, font: 'Noto Rashi Hebrew', scale: 0.95 },
      inline_note: { name: 'ביאור משולב', bold: false, font: 'Noto Rashi Hebrew', scale: 0.82 },
      lead: { name: 'מילה פותחת', bold: true, font: '', scale: 1.0 }
    },
    headingNumbering: { hier: false }
  }
}

// ריווח הספר – ערכות מוכנות לריווח השורות והפסקאות (גוף, ביאורים ומדורים).
// "ספר תורני" היא ברירת המחדל של חיבור חדש; "מרווח" = ערכי הריווח הישנים, המרווחים יותר.
export const BOOK_SPACING = {
  tight: { name: 'צפוף (חיסכון בדפים)', body: 1.3, after: 0, source: 1.27, note: 1.25, sec: 1.25 },
  sefer: { name: 'ספר תורני', body: 1.4, after: 2, source: 1.35, note: 1.32, sec: 1.32 },
  airy: { name: 'מרווח לעיון (כמו עד 2.5)', body: 1.55, after: 4, source: 1.5, note: 1.45, sec: 1.45 }
}
export function bookSpacingOf(meta) {
  const P = meta.styles.para,
    b = P.body || {}
  const secs = meta.layout.sections.filter(s => s.position !== 'hidden')
  for (const [id, v] of Object.entries(BOOK_SPACING)) {
    if (
      Math.abs((b.lh || 0) - v.body) < 0.001 &&
      (b.spaceAfter || 0) === v.after &&
      secs.every(s => Math.abs((s.lh || 0) - v.sec) < 0.001)
    )
      return id
  }
  return ''
}
export function applyBookSpacing(meta, id) {
  const v = BOOK_SPACING[id]
  if (!v) return
  const P = meta.styles.para
  for (const k of ['body', 'dibur', 'seif'])
    if (P[k]) {
      P[k].lh = v.body
      P[k].spaceAfter = v.after
    }
  if (P.source) {
    P.source.lh = v.source
    P.source.spaceAfter = v.after
  }
  if (P.summary) {
    P.summary.lh = v.body
    P.summary.spaceAfter = v.after + 2
  }
  if (P.note) P.note.lh = v.note
  // סגנונות שהמשתמש הוסיף: רק אם הם בריווח של אחת הערכות
  const known = Object.values(BOOK_SPACING).flatMap(x => [x.body, x.source])
  for (const [k, st] of Object.entries(P))
    if (
      !['body', 'dibur', 'seif', 'source', 'summary', 'note'].includes(k) &&
      known.some(x => Math.abs(x - st.lh) < 0.001)
    )
      st.lh = v.body
  for (const L of [meta.layout, ...Object.values(meta.layouts || {})]) for (const s of L.sections || []) s.lh = v.sec
}

// עיצובי כותרות תורניים. הראשונים מצוירים ב־CSS, והאחרים הם ציורים (ornaments/data/heads.js)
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
  ...Object.fromEntries(HEAD_LOOKS.map(l => [l.id, l.name]))
}

// הגדרת מדור בעימוד
function sec(id, title, systems, position, opts = {}) {
  return {
    id,
    title,
    systems,
    position,
    columns: 1,
    widthFrac: 1,
    sideBySide: false,
    runIn: true,
    fontSize: 10.5,
    lh: 1.32,
    font: 'Frank Ruhl Libre',
    showTitle: true,
    rule: true,
    labelBold: true,
    lead: 'none',
    leadN: 2,
    contMark: true,
    ...opts
  }
}

export const TEMPLATES = {
  parallel: { name: 'טקסט מקביל', desc: 'גוף מול הביאור הראשון בכל פסקה' },
  regular: { name: 'עימוד רגיל', desc: 'גוף רציף והערות בתחתית העמוד' },
  mb: { name: 'משנה ברורה', desc: 'גוף סעיף ומדורים בתחתית בשני טורים' },
  sa: { name: 'שולחן ערוך', desc: 'פירושים בצדדים ומדורים בתחתית' },
  gemara: { name: 'דף גמרא', desc: 'גוף מרכזי, פירוש פנימי וחיצוני' }
}

// העימודים התורניים הקיימים – קבוצה אחת עם מאפיינים משותפים: בלי קו מפריד מעל ההערות כברירת מחדל
// (doc/notelook.js toraniRuleStyle), וטורי המדורים בהגדרה של התבנית, לא לפי הטורים של העימוד הרגיל
export const TORANI_TEMPLATES = new Set(['mb', 'sa', 'gemara'])

// תבניות מוכנות שבנויות על תבנית קיימת: אותו מנוע, הגדרות אחרות. נרשמות ב־layout.preset
export const READY_TEMPLATES = {
  classic: { name: 'ספר קלאסי', desc: 'גוף רציף, והביאורים בתחתית העמוד בשני טורים', base: 'regular' },
  ...PRINTED_PAGES
}
// תבניות שלא מוצעות לבחירה. הן פועלות כמו קודם, ומופיעות בחיבור שמשתמש בהן (ui/dialogs/templatelist.js)
export const OLD_TEMPLATES = new Set(['regular', 'classic', 'sa', 'gemara'])
/** השם ברשימות של תבנית ישנה, כשיש לה אותו שם כמו לחדשה @type {Record<string, string>} */
export const OLD_NAMES = { sa: 'שולחן ערוך (הישן)', gemara: 'דף גמרא (הישן)' }

/** כל התבניות הקבועות, גם הישנות: [מפתח, { name, desc }] */
export const templateList = () => [
  ['parallel', TEMPLATES.parallel],
  ['regular', TEMPLATES.regular],
  ['classic', READY_TEMPLATES.classic],
  ['mb', TEMPLATES.mb],
  ['friedman', PRINTED_PAGES.friedman],
  ['nehardea', PRINTED_PAGES.nehardea],
  ...['sa', 'gemara'].map(k => [k, { ...TEMPLATES[k], name: OLD_NAMES[k] }])
]
const FULL = { gemara: 'nehardea', sa: 'friedman' }
/** התבנית של צורת דף: התבנית המלאה. חיבור שכבר עומד בישנה חוזר אליה, כדי שהעמודים שלו לא יזוזו
 * @param {string} shape @param {any} [meta] */
export const shapeTemplate = (shape, meta = null) =>
  FULL[shape] && !meta?.layouts?.[shape] && (!meta || layoutKey(meta.layout) !== shape) ? FULL[shape] : shape
/** פריסה חדשה של תבנית קבועה או מוכנה @param {string} key @param {any[]} systems */
export function readyLayout(key, systems) {
  const base = Object.hasOwn(READY_TEMPLATES, key) ? READY_TEMPLATES[key].base : key
  const L = templateLayout(base, systems)
  if (base !== key) {
    L.preset = key
    if (PRINTED_PAGES[key]) {
      PRINTED_PAGES[key].layout(L)
      L.ready = {}
    } else setBottomColumns({ layout: L }, 2, true)
  }
  return L
}

// בניית פריסה לפי תבנית ותפקידי המערכות
export function templateLayout(tpl, systems) {
  const byRole = r => systems.filter(s => s.role === r).map(s => s.id)
  const other = systems
    .filter(s => !['main', 'ext', 'source', 'foot', 'end', 'side', 'review'].includes(s.role))
    .map(s => s.id)
  const base = {
    template: tpl,
    page: {
      size: 'A4',
      w: 210,
      h: 297,
      top: 20,
      bottom: 20,
      inner: 22,
      outer: 18,
      mirror: true,
      header: true,
      headerText: 'auto',
      pageNum: 'bottom-center',
      pageNumFmt: 'heb',
      firstPage: 1,
      headerRule: true
    },
    body: { columns: 1, sideWidth: 0.26, sideGap: 5 },
    widows: 2,
    orphans: 2,
    notesGap: 3,
    ruleWidth: 0.33,
    sections: []
  }
  if (tpl === 'regular' || tpl === 'parallel') {
    base.sections = [
      sec('x1', 'הערות א׳', byRole('main'), 'bottom', { runIn: false, showTitle: false, lead: 'none' }),
      sec('x2', 'הערות ב׳', byRole('ext'), 'bottom', { runIn: false, showTitle: false }),
      sec('x3', 'הערות ג׳', byRole('source'), 'bottom', { runIn: true, showTitle: false, fontSize: 9.5 }),
      sec('x4', 'הערות', [...byRole('foot'), ...other], 'bottom', { runIn: false, showTitle: false, fontSize: 9.5 }),
      sec('x5', 'הערות', byRole('end'), 'end', { runIn: false }),
      sec('x6', 'כותרות צד', byRole('side'), 'margin', { fontSize: 9, showTitle: false })
    ]
  } else if (tpl === 'mb') {
    base.page.mirror = true
    base.sections = [
      sec('x1', 'משנה ברורה', byRole('main'), 'bottom', { columns: 2, runIn: true, lead: 'until', fontSize: 10.5 }),
      sec('x2', 'ביאור הלכה', byRole('ext'), 'bottom', { columns: 2, runIn: false, lead: 'until', fontSize: 10 }),
      sec('x3', 'שער הציון', byRole('source'), 'bottom', {
        columns: 2,
        runIn: true,
        fontSize: 9,
        font: 'Noto Rashi Hebrew'
      }),
      sec('x4', 'הערות', [...byRole('foot'), ...other], 'bottom', {
        columns: 1,
        runIn: true,
        fontSize: 9,
        showTitle: false
      }),
      sec('x5', 'הערות סוף', byRole('end'), 'end', { runIn: false }),
      sec('x6', 'כותרות צד', byRole('side'), 'margin', { fontSize: 9, showTitle: false })
    ]
  } else if (tpl === 'sa') {
    base.body.sideWidth = 0.27
    base.sections = [
      sec('x1', 'ביאור', byRole('main'), 'inner', {
        runIn: true,
        lead: 'until',
        fontSize: 9.5,
        font: 'Noto Rashi Hebrew',
        showTitle: true
      }),
      sec('x2', 'הרחבה', byRole('ext'), 'outer', {
        runIn: true,
        lead: 'until',
        fontSize: 9.5,
        font: 'Noto Rashi Hebrew',
        showTitle: true
      }),
      sec('x3', 'ציונים', byRole('source'), 'bottom', { columns: 2, runIn: true, fontSize: 9 }),
      sec('x4', 'הערות', [...byRole('foot'), ...other], 'bottom', {
        columns: 2,
        runIn: true,
        fontSize: 9,
        showTitle: false
      }),
      sec('x5', 'הערות סוף', byRole('end'), 'end', { runIn: false }),
      sec('x6', 'כותרות צד', byRole('side'), 'margin', { fontSize: 8.5, showTitle: false })
    ]
  } else if (tpl === 'gemara') {
    base.body.sideWidth = 0.28
    base.page.header = true
    base.sections = [
      sec('x1', 'פירוש פנימי', byRole('main'), 'inner', {
        runIn: true,
        lead: 'until',
        fontSize: 9.5,
        font: 'Noto Rashi Hebrew',
        showTitle: false
      }),
      sec('x2', 'פירוש חיצוני', byRole('ext'), 'outer', {
        runIn: true,
        lead: 'until',
        fontSize: 9.5,
        font: 'Noto Rashi Hebrew',
        showTitle: false
      }),
      sec('x3', 'ציונים', byRole('source'), 'bottom', { columns: 3, runIn: true, fontSize: 8.5, showTitle: false }),
      sec('x4', 'הערות', [...byRole('foot'), ...other], 'bottom', {
        columns: 2,
        runIn: true,
        fontSize: 9,
        showTitle: false
      }),
      sec('x5', 'הערות סוף', byRole('end'), 'end', { runIn: false }),
      sec('x6', 'כותרות צד', byRole('side'), 'margin', { fontSize: 8.5, showTitle: false })
    ]
  }
  base.sections.push(sec('review', 'בירורים פרטיים', byRole('review'), 'hidden'))
  return base
}

export function defaultSettings() {
  return {
    triggers: true, // תווי פתיחה וסגירה
    noteEdit: 'line', // צורת העריכה האחידה לכל הביאורים (line|paragraph|inline|popup|panel)
    backspaceMarker: 'note', // note – מחיקה ליד ציון מוחקת את הביאור (לא כותרת צד) | char – את התו שליד הציון
    graphemeDelete: true,
    shiftEnter: 'break', // break | paragraph
    reopenMarker: true,
    copyNotes: true,
    pasteMode: 'match', // match | keep | text
    defaultStyle: 'body',
    printMode: 'book',
    showNestedOnWritingPages: true
  }
}

// הגדרות של חיבור חדש בלבד: בחיבור בלי tabStop טאב בלי תחנות מוצג כמו קודם (doc/tabplan.js)
// noteGapSync – הרווח בין טורי ההערות כמו בגוף (doc/notecolgap.js); בחיבור בלי הערך הפתיחה מודיעה על השינוי
/** @returns {any} */
const newSettings = () => ({ ...defaultSettings(), tabStop: TAB_GAP, noteGapSync: true })

/** השם של חיבור שעוד לא נתנו לו שם; בשמירה הראשונה הוא נלקח משם הקובץ (io/fileops/save.js) */
export const NEW_TITLE = 'חיבור חדש'
export function newDocMeta(title = NEW_TITLE) {
  const systems = defaultSystems()
  const layout = templateLayout('mb', systems)
  layout.page.footerEdge = FOOT_NEW // רק בחיבור חדש; בחיבור קיים בלי הערך המספר נשאר במקומו
  layout.look = 'wait' // המראה של משנה ברורה – כשהתבנית תיבחר (doc/mblook.js)
  layout.body.colGap = 8 // רווח בין טורים (מ״מ) בחיבור חדש; בחיבור בלי הערך – 4
  return {
    title,
    created: new Date().toISOString(),
    systems,
    styles: defaultStyles(),
    layout,
    layouts: {}, // פריסות שמורות לכל תבנית
    // editStd – צורת העריכה של כל סוג הערות כבר נבחרה כאן, והפתיחה לא מחזירה אותה לרגילה (io/storage.js)
    settings: { ...newSettings(), editStd: 1 },
    profiles: [{ id: 'full', name: 'ספר מלא', hide: [] }],
    profile: 'full'
  }
}

// תבניות מוכנות לחיבור חדש (בחלון "מסמך חדש")
export const BOOK_PRESETS = [
  { id: 'default', name: 'חיבור תורני חדש', desc: 'כתיבה רציפה עם ביאורים, והעמודים נבנים לבד בתבנית שתבחרו' },
  { id: 'regular', name: 'ספר רגיל', desc: 'גוף רציף, וכל הביאורים בתחתית העמוד בטור אחד' },
  { id: 'classic', name: 'ספר קלאסי', desc: 'גוף רציף, והביאורים בתחתית העמוד בשני טורים – כמו ברוב ספרי הקודש' },
  { id: 'mb', name: 'משנה ברורה', desc: 'סעיף למעלה ומדורים בשני טורים מתחתיו' },
  ...['friedman', 'nehardea', 'sa', 'gemara'].map(id => {
    const { name, desc } = PRINTED_PAGES[id] || TEMPLATES[id]
    return { id, name: OLD_NAMES[id] || name, desc }
  })
]
/** @param {any} meta @param {string} id @param {any} [doc] התוכן, כשהחיבור כבר פתוח */
export function applyBookPreset(meta, id, doc = null) {
  if (!id || id === 'default') return meta
  if (id === 'booklet' || id === 'columns') {
    switchTemplate(meta, 'regular')
    if (id === 'columns') meta.layout.body.columns = 2
    else Object.assign(meta.layout.page, { size: 'A5', w: 148, h: 210, inner: 16, outer: 16, top: 16, bottom: 16 })
    return meta
  }
  if (layoutKey(meta.layout) !== id) switchTemplate(meta, id)
  if (startMbLook(meta)) mbStyles(meta, doc)
  return meta
}
// מדורי התחתית בכמה טורים. soft: רק מדורים שהמשתמש לא שינה להם את מספר הטורים
export function setBottomColumns(meta, n, force = false) {
  for (const s of meta.layout.sections || []) {
    if (s.position !== 'bottom') continue
    if (!force && s.colsManual) continue
    s.columns = n
    if (n > 1) s.runIn = true
  }
}

// שינוי שם של מערכת חל על כותרת המדור שלה בכל העימודים (פריסת הדפסה, משנה ברורה, גמרא...).
// מדור של המערכת לבדה מקבל את השם; מדור משותף – רק אם הכותרת שלו הייתה השם הקודם. nameSet – גם בתבנית שתיבחר בהמשך
export function renameSystem(meta, sysId, name) {
  const s = meta.systems.find(x => x.id === sysId)
  if (!s) return
  const old = s.name
  s.name = name
  s.nameSet = true
  for (const L of [meta.layout, ...Object.values(meta.layouts || {})])
    for (const sec of L?.sections || [])
      if (sec.systems?.includes(sysId) && (sec.systems.length === 1 || sec.title === old)) {
        sec.title = name
        delete sec.titleSet
      }
}
/** השם שהמשתמש נתן לסוג ההערות קודם לשם שבתבנית, חוץ משם שהוקלד בתבנית עצמה (titleSet) @param {any} meta */
export function namedTitles(meta) {
  for (const sec of meta.layout.sections)
    if (sec.systems?.length === 1) {
      const s = meta.systems.find(x => x.id === sec.systems[0])
      if (s?.nameSet && !sec.titleSet) sec.title = s.name
    }
}

// המפתח של הפריסה ב־meta.layouts: סוג התבנית, או 'u:' ומזהה לתבנית עימוד אישית (doc/mylayout.js)
export const layoutKey = L => (L?.mine ? 'u:' + L.mine.id : L?.preset || L?.template)

/** מחזיר true כשחיבור חדש עובר לראשונה למשנה ברורה */
export function switchTemplate(meta, tpl) {
  meta.layouts = meta.layouts || {}
  leaveLook(meta)
  meta.layouts[layoutKey(meta.layout)] = clone(meta.layout)
  // מתבנית שקובעת את הדף והריווח חוזרים לדף ולריווח שהיו לפניה
  const from = meta.layout.ready?.from,
    prevPage = from?.page || meta.layout.page,
    prevGap = meta.layout.body?.colGap,
    prevCols = meta.layout.body?.columns || 1,
    prevRule = meta.layout.body?.colRule
  const prevLh = from ? from.lh : (meta.layout.sections.find(s => s.position !== 'hidden') || {}).lh
  const kept = meta.layouts[tpl],
    printed = PRINTED_PAGES[tpl]
  meta.layout = kept ? clone(kept) : readyLayout(tpl, meta.systems)
  // משנה ברורה קובעת את שלה (doc/mblook.js)
  if (!kept && tpl !== 'mb') centerLastLines(meta.layout)
  // הדף, הריווח והגודל הם חלק מהתבנית, ולא של החיבור
  if (printed) {
    if (kept) printed.renew?.(meta.layout)
    if (!kept) namedTitles(meta)
    ensureSystemsAssigned(meta)
    const { size, w, h, headerEdge, footerEdge } = prevPage
    meta.layout.ready.from = { page: { size, w, h, headerEdge, footerEdge }, lh: prevLh }
    enterLook(meta, kept?.ready.look?.set || printed.look)
    return false
  }
  if (!meta.layouts[tpl]) {
    const { size, w, h, headerEdge, footerEdge } = prevPage
    meta.layout.page = { ...meta.layout.page, size, w, h }
    // מרחקי הכותרת ומספר העמוד מקצה הדף ורווח הטורים – של החיבור, לא של התבנית
    if (headerEdge != null) meta.layout.page.headerEdge = headerEdge
    if (footerEdge != null) meta.layout.page.footerEdge = footerEdge
    if (prevGap != null && meta.layout.body.colGap == null) meta.layout.body.colGap = prevGap
    if (prevCols > 1) Object.assign(meta.layout.body, { columns: prevCols, colRule: !!prevRule })
  }
  // תבנית חדשה מקבלת את ריווח המדורים של החיבור (ולא את ברירת המחדל)
  if (!meta.layouts[tpl] && prevLh) for (const s of meta.layout.sections) s.lh = prevLh
  if (!meta.layouts[tpl]) {
    namedTitles(meta)
    mbLayoutLook(meta.layout)
  }
  // מערכות חדשות שאינן משויכות – שייך לפי תפקיד
  ensureSystemsAssigned(meta)
  return startMbLook(meta)
}

export function ensureSystemsAssigned(meta) {
  const assigned = new Set(meta.layout.sections.flatMap(s => s.systems))
  for (const s of meta.systems) {
    if (s.nestedOnly || assigned.has(s.id)) continue
    const fresh = templateLayout(meta.layout.template, [s])
    const target = fresh.sections.find(x => x.systems.includes(s.id))
    const existing = meta.layout.sections.find(x => target && x.id === target.id)
    if (existing) existing.systems.push(s.id)
    else
      meta.layout.sections.push({
        ...(target || fresh.sections[3]),
        id: 'x' + Math.random().toString(36).slice(2, 6),
        systems: [s.id]
      })
  }
}

// מידה שאינה ברשימה (למשל מקובץ Word) נשארת בחירה אפשרית
export function pageSizes(page) {
  return page?.size && !Object.hasOwn(PAGE_SIZES, page.size)
    ? { ...PAGE_SIZES, [page.size]: [page.w, page.h] }
    : PAGE_SIZES
}
