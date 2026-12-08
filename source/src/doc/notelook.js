// 2.15: מראה כותרות הצד והמפריד שמעל ההערות.
// ההגדרות שמורות ב־meta.settings (ולא בפריסה של התבנית) כדי שיישארו גם כשמחליפים תבנית עימוד.
// הציור בלבד: הסגנון "רגיל" ומיקום "חיצוני" זהים בדיוק למה שהיה לפני 2.15.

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
  ['none', 'בלי מפריד'],
]
const RULE_KEYS = new Set(RULE_STYLES.map(r => r[0]))

// סגנון המפריד במסמך. מסמכים ישנים שבחרו מפריד בתצוגת העמודים (pwSep) שומרים על בחירתם
export function ruleStyle(meta, sysId) {
  const local = sysId && meta?.systems?.find(s => s.id === sysId)?.separator
  if (RULE_KEYS.has(local)) return local
  const s = meta?.settings || {}
  const k = s.noteRule || s.pwSep || 'torah'
  return RULE_KEYS.has(k) ? k : 'torah'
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

export const SIDE_PLACES = [
  ['outer', 'בשוליים החיצוניים'],
  ['inner', 'בשוליים הפנימיים'],
  ['right', 'תמיד בימין'],
  ['left', 'תמיד בשמאל'],
]
export const SIDE_LOOKS = [
  ['plain', 'רגיל'],
  ['box', 'במסגרת'],
  ['round', 'תווית מעוגלת'],
  ['shade', 'רקע מוצלל'],
  ['tab', 'פס בצד החיצוני'],
  ['rule', 'קו לצד הטקסט'],
  ['under', 'קו תחתון'],
  ['lines', 'קו מעל ומתחת'],
  ['orn', 'בין יהלומים ◆'],
]
export const SIDE_ALIGN = [
  ['', 'מיושר לשני הצדדים'],
  ['center', 'במרכז'],
  ['text', 'צמוד לטקסט'],
  ['edge', 'צמוד לקצה הדף'],
]
export const SIDE_COLORS = [
  ['', 'שחור'],
  ['sys', 'צבע המערכת'],
  ['#7a3b16', 'חום'],
  ['#2d5b8a', 'כחול'],
  ['#8a1c1c', 'אדום כהה'],
  ['#555555', 'אפור'],
]

export const SIDE_DEFAULT = { side: 'outer', look: 'plain', align: '', bold: false, color: '', font: '', size: 0 }

export function sideConf(meta) {
  const sh = meta?.settings?.sideHead || {}
  const sec = meta?.layout?.sections?.find(s => s.position === 'margin')
  return {
    side: sh.side || sec?.side || 'outer',
    look: sh.look || 'plain',
    align: sh.align || '',
    bold: !!sh.bold,
    color: sh.color || '',
    font: sh.font || '',
    size: +sh.size || 0,
  }
}
export function setSideConf(meta, patch) {
  meta.settings = meta.settings || {}
  meta.settings.sideHead = { ...sideConf(meta), ...patch }
}

// באיזה צד של העמוד: spineRight = השדרה מימין (עמוד שהשוליים החיצוניים שלו משמאל)
export function sideIsLeft(side, spineRight) {
  return side === 'left' || (side === 'outer' && spineRight) || (side === 'inner' && !spineRight)
}

// מחלקות ותכונות על כותרת צד אחת (העטיפה מקבלת data-side="l|r" לפי הצד)
export function styleSide(el, conf, sysColor) {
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
export function decorateRule(element, system) {
  if (!system) return
  const limits = [['ruleWidth','--rule-width',5,100,'%'], ['ruleThickness','--rule-weight',0.25,6,'pt']]
  for (const [key,variable,min,max,unit] of limits) {
    const value=system[key]
    if (Number.isFinite(value) && value>=min && value<=max) element.style.setProperty(variable,value+unit)
  }
  if (/^#[0-9a-f]{6}$/i.test(system.ruleColor || '')) element.style.setProperty('--rule-color',system.ruleColor)
  if (Number.isFinite(system.ruleSpace) && system.ruleSpace>=0 && system.ruleSpace<=36)
    { element.style.paddingBottom=system.ruleSpace+'pt'; element.style.boxSizing='content-box' }
}
