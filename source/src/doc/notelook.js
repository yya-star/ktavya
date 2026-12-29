// @ts-check
// מראה כותרות הצד והמפריד שמעל ההערות.
// ההגדרות שמורות ב־meta.settings (ולא בפריסה של התבנית) כדי שיישארו גם כשמחליפים תבנית עימוד.
// הציור בלבד: הסגנון "רגיל" ומיקום "חיצוני" זהים בדיוק לציור הישן.
import { TORANI_TEMPLATES } from './model.js'

/** המרווח בין משנה ברורה לביאור הלכה (מ״מ) כשלא נקבע בעימוד: layout.body.pairGap, במנוע השורות */
export const PAIR_GAP = 5

/** המרווח (מ״מ) מתחת לביאור שנגמר, עד השורות הרחבות של זה שממשיך, ומעל המדור שמתחת לזוג: layout.body.pairBelow */
export const PAIR_BELOW = 4.5

/** המרווח (מ״מ) בין ביאורים שכל אחד מהם מתחיל בשורה חדשה, במנוע השורות: layout.body.noteGap */
export const NOTE_GAP = 1

export const RULE_STYLES = [
  ['torah', 'תורני – קו ויהלום באמצע'],
  ['center', 'קו קצר באמצע'],
  ['short', 'קו קצר בצד (כמו Word)'],
  ['full', 'קו לכל הרוחב'],
  ['double', 'קו כפול באמצע'],
  ['thickthin', 'קו עבה ודק לכל הרוחב'],
  ['orn', 'קישוט ❦'],
  ['stars', 'כוכבים ✻ ✻ ✻'],
  ['dots', 'נקודות · · ·'],
  ['none', 'בלי מפריד']
]
const RULE_KEYS = new Set(RULE_STYLES.map(r => r[0]))

/** המפריד וכותרות הצד לפי החיבור. תבנית אישית יכולה לקבוע אותם לעצמה (layout.marks), ואז היא קודמת לחיבור;
 *  תבנית שקובעת את כותרות הצד קובעת גם את העמודים הזוגיים והאי־זוגיים */
export function markSettings(meta) {
  const S = meta?.settings || {},
    M = meta?.layout?.marks
  if (!M) return S
  return { ...S, ...(M.sideHead ? { sideHeadOdd: undefined, sideHeadEven: undefined } : null), ...M }
}
/** איפה כותרות הצד רשומות: בתבנית, אם היא קובעת אותן, או בהגדרות החיבור */
export const sideSource = meta => (meta.layout?.marks?.sideHead ? meta.layout.marks : (meta.settings ||= {}))
export function setToraniRule(meta, v) {
  const M = meta.layout?.marks
  if (M && 'toraniRule' in M) M.toraniRule = v
  else if (v) meta.settings.toraniRule = v
  else delete meta.settings.toraniRule
}

// סגנון המפריד במסמך. מסמכים ישנים שבחרו מפריד בתצוגת העמודים (pwSep) שומרים על בחירתם
export function ruleStyle(meta, sysId) {
  const local = sysId && meta?.systems?.find(s => s.id === sysId)?.separator
  if (RULE_KEYS.has(local)) return local
  const s = meta?.settings || {}
  const k = s.noteRule || s.pwSep || 'torah'
  return RULE_KEYS.has(k) ? k : 'torah'
}
// המפריד בעימוד התורני בלבד (חלונית העימוד והדפסת הספר): settings.toraniRule. ריק = אוטומטי –
// בעימודים התורניים (משנה ברורה, שולחן ערוך, דף גמרא) בלי קו, כמו בספר אמיתי, גם אם בשאר העימודים יש קו;
// בשאר התבניות כמו המפריד הכללי
export const TORANI_RULES = [
  ['', 'אוטומטי (במשנה ברורה, בשולחן ערוך ובגמרא – בלי קו)'],
  ['none', 'בלי קו'],
  ...RULE_STYLES
]
export function toraniRuleStyle(meta) {
  const t = markSettings(meta).toraniRule
  if (t === 'none' || RULE_KEYS.has(t)) return t
  if (TORANI_TEMPLATES.has(meta?.layout?.template)) return 'none'
  return ruleStyle(meta)
}
export function setRuleStyle(meta, k, sysId) {
  if (sysId) {
    const system = meta.systems.find(s => s.id === sysId)
    if (system && RULE_KEYS.has(k)) system.separator = k
    else if (system) delete system.separator
    return
  }
  meta.settings = meta.settings || {}
  meta.settings.noteRule = k
  delete meta.settings.pwSep
}

// ברירת המחדל – בימין (כרגיל בספרים בעברית)
export const SIDE_PLACES = [
  ['right', 'בימין (כרגיל בעברית)'],
  ['left', 'בשמאל'],
  ['outer', 'בשוליים החיצוניים'],
  ['inner', 'בשוליים הפנימיים']
]
/** אילו שולי עמוד (layout.page) הם השוליים של כותרות הצד – כדי לשנות את רוחבם מחלון כותרות הצד */
export function sideMarginKeys(side, mirror) {
  if (side === 'outer') return ['outer']
  if (side === 'inner') return ['inner']
  if (mirror) return ['inner', 'outer'] // בשוליים מראה ימין הוא פעם פנימי ופעם חיצוני
  return [side === 'left' ? 'outer' : 'inner'] // בלי מראה: ימין = inner, שמאל = outer (layout/engine/measure.js)
}
export const SIDE_LOOKS = [
  ['plain', 'רגיל'],
  ['box', 'במסגרת'],
  ['round', 'תווית מעוגלת'],
  ['shade', 'רקע מוצלל'],
  ['tab', 'פס בצד החיצוני'],
  ['rule', 'קו לצד הטקסט'],
  ['under', 'קו תחתון'],
  ['lines', 'קו מעל ומתחת'],
  ['orn', 'בין יהלומים ◆']
]
// גובה כותרת הצד בעימוד: מול השורה של הציון (ברירת מחדל) או בראש הפסקה
export const SIDE_HEIGHTS = [
  ['line', 'מול השורה של הציון'],
  ['top', 'בראש הפסקה']
]
export const SIDE_ALIGN = [
  ['', 'מיושר לשני הצדדים'],
  ['center', 'במרכז'],
  ['text', 'צמוד לטקסט'],
  ['edge', 'צמוד לקצה הדף']
]
export const SIDE_COLORS = [
  ['', 'שחור'],
  ['sys', 'צבע המערכת'],
  ['#7a3b16', 'חום'],
  ['#2d5b8a', 'כחול'],
  ['#8a1c1c', 'אדום כהה'],
  ['#555555', 'אפור']
]

// הערת צד: מערכת בתפקיד "כותרת צד" עם צד קבוע משלה (sys.side). היא ממוספרת ונכתבת כטקסט רגיל, ועיצוב כותרות הצד לא חל עליה
export const noteSide = sys => (sys?.role === 'side' && (sys.side === 'right' || sys.side === 'left') ? sys.side : null)
export const noteSystem = (meta, id) => meta.systems.find(s => s.id === id)
export const isSideHead = sys => sys?.role === 'side' && !noteSide(sys)
const SIDE_NOTE = { look: 'plain', align: '', bold: false, color: '', font: '', size: 9 }

export const SIDE_DEFAULT = { side: 'right', look: 'plain', align: '', bold: false, color: '', font: '', size: 0 }

const SWAP = { left: 'right', right: 'left' }
// opts.parity: 'odd' | 'even' – מוסיף את העיצוב המיוחד לעמודים אי־זוגיים/זוגיים, ובתצורת מראה מחליף צדדים בעמוד זוגי
// opts.look: עיצוב ידני של כותרת צד אחת; opts.sys: המערכת, כדי שהערת צד תהיה בצד שלה
export function sideConf(meta, opts = {}) {
  let c = baseSideConf(meta)
  const S = markSettings(meta)
  if (opts.parity) {
    const ov = opts.parity === 'odd' ? S.sideHeadOdd : S.sideHeadEven
    if (ov) c = { ...c, ...ov }
    if (S.sideHead?.mirror && opts.parity === 'even') c = { ...c, side: SWAP[c.side] || c.side }
  }
  const side = noteSide(opts.sys)
  if (side) c = { ...c, ...SIDE_NOTE }
  if (opts.look) c = { ...c, ...opts.look }
  if (side) c.side = side
  return c
}
export function hasSideVariants(meta) {
  const S = markSettings(meta)
  return !!(S.sideHeadOdd || S.sideHeadEven || S.sideHead?.mirror)
}
function baseSideConf(meta) {
  const sh = markSettings(meta).sideHead || {}
  const sec = meta?.layout?.sections?.find(s => s.position === 'margin')
  return {
    side: sh.side || sec?.side || 'right',
    look: sh.look || 'plain',
    align: sh.align || '',
    bold: !!sh.bold,
    color: sh.color || '',
    font: sh.font || '',
    size: +sh.size || 0,
    mirror: !!sh.mirror,
    at: sh.at === 'top' ? 'top' : 'line'
  }
}
export function setSideConf(meta, patch, scope = 'all') {
  const S = sideSource(meta)
  if (scope === 'odd' || scope === 'even') {
    const k = scope === 'odd' ? 'sideHeadOdd' : 'sideHeadEven'
    S[k] = { ...(S[k] || {}), ...patch }
    return
  }
  S.sideHead = { ...baseSideConf(meta), ...patch }
}
// מאפס עיצוב קודם לפני עיצוב מחדש (בדף שכבר עוצב לפי ברירת המחדל)
export function restyleSide(el, conf, sysColor) {
  for (const c of [...el.classList]) if (/^sha?-/.test(c)) el.classList.remove(c)
  for (const k of ['font-weight', 'color', 'font-family', 'font-size']) el.style.removeProperty(k)
  try {
    const b = JSON.parse(el.dataset.shBase || '{}')
    if (b.f) el.style.fontFamily = b.f
    if (b.s) el.style.fontSize = b.s
    if (b.c) el.style.color = b.c
    if (b.w) el.style.fontWeight = b.w
  } catch (e) {}
  return styleSide(el, conf, sysColor)
}

// באיזה צד של העמוד: spineRight = השדרה מימין (עמוד שהשוליים החיצוניים שלו משמאל)
export function sideIsLeft(side, spineRight) {
  return side === 'left' || (side === 'outer' && spineRight) || (side === 'inner' && !spineRight)
}

// מחלקות ותכונות על כותרת צד אחת (העטיפה מקבלת data-side="l|r" לפי הצד)
export function styleSide(el, conf, sysColor) {
  if (el.dataset && !el.dataset.shBase)
    el.dataset.shBase = JSON.stringify({
      f: el.style.fontFamily,
      s: el.style.fontSize,
      c: el.style.color,
      w: el.style.fontWeight
    })
  el.classList.add('sh', 'sh-' + conf.look)
  if (conf.align) el.classList.add('sha-' + conf.align)
  if (conf.bold) el.style.fontWeight = '700'
  const color = conf.color === 'sys' ? sysColor : conf.color
  if (color) el.style.color = color
  if (conf.font) el.style.fontFamily = `"${String(conf.font).replaceAll('"', '')}","Noto Serif Hebrew",serif`
  if (conf.size) el.style.setProperty('font-size', conf.size + 'pt', 'important')
  return el
}

// Apply explicit per-series overrides before the layout engine measures this rule.
// טקסט במפריד – שם המערכת ('name') או טקסט חופשי
export function sepLabelText(system) {
  const v = system?.sepLabel
  if (!v) return ''
  return v === 'name' ? system.name || '' : String(v)
}
export function decorateRule(element, system) {
  if (!system) return
  const label = sepLabelText(system)
  if (label) {
    element.classList.add('sep-label')
    element.replaceChildren(
      document.createElement('i'),
      Object.assign(document.createElement('span'), { className: 'sep-text', textContent: label }),
      document.createElement('i')
    )
  }
  const limits = [
    ['ruleWidth', '--rule-width', 5, 100, '%'],
    ['ruleThickness', '--rule-weight', 0.25, 6, 'pt']
  ]
  for (const [key, variable, min, max, unit] of limits) {
    const value = system[key]
    if (Number.isFinite(value) && value >= min && value <= max) element.style.setProperty(variable, value + unit)
  }
  if (/^#[0-9a-f]{6}$/i.test(system.ruleColor || '')) element.style.setProperty('--rule-color', system.ruleColor)
  if (Number.isFinite(system.ruleSpace) && system.ruleSpace >= 0 && system.ruleSpace <= 36) {
    element.style.paddingBottom = system.ruleSpace + 'pt'
    element.style.boxSizing = 'content-box'
  }
}
