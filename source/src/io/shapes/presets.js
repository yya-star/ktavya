// @ts-check
// ההתאמה בין הצורות של רושם לצורות המוכנות של Word (a:prstGeom), עם נקודות העיצוב שלהן (a:avLst).
// adj – לפי רוחב וגובה הצורה, באותן יחידות; tall – החלק מהגובה שהוא גוף הצורה (בבועה הזנב יוצא מחוץ למלבן שלה).

/** @typedef {{ prst: string, tall?: number, adj?: (w: number, h: number) => Record<string, number> }} Preset */

const HEAD = (along, across) => ({ adj1: 50000, adj2: share(Math.min(along * 0.5, across * 0.6), along, across) })
const share = (v, w, h) => Math.round((v / Math.max(1e-6, Math.min(w, h))) * 100000)

/** @type {Record<string, Preset>} */
export const PRESETS = {
  rect: { prst: 'rect' },
  round: { prst: 'roundRect', adj: () => ({ adj: 17000 }) },
  ellipse: { prst: 'ellipse' },
  triangle: { prst: 'triangle' },
  diamond: { prst: 'diamond' },
  pentagon: { prst: 'pentagon' },
  hexagon: { prst: 'hexagon', adj: (w, h) => ({ adj: share(w * 0.25, w, h), vf: 115470 }) },
  star: { prst: 'star5' },
  arrowR: { prst: 'rightArrow', adj: (w, h) => HEAD(w, h) },
  arrowL: { prst: 'leftArrow', adj: (w, h) => HEAD(w, h) },
  arrowU: { prst: 'upArrow', adj: (w, h) => HEAD(h, w) },
  arrowD: { prst: 'downArrow', adj: (w, h) => HEAD(h, w) },
  callout: { prst: 'wedgeRoundRectCallout', tall: 0.76, adj: () => ({ adj1: 30000, adj2: 81579, adj3: 14000 }) },
  brace: { prst: 'rightBrace', adj: (w, h) => ({ adj1: share(Math.min(w / 2, h / 6), w, h), adj2: 50000 }) },
  line: { prst: 'line' },
  arrow: { prst: 'line' },
  arrow2: { prst: 'line' }
}

// צורות של Word שנראות כמו צורה של רושם. leftBrace – אותו סוגר, הפוך
const SAME = {
  flowChartProcess: 'rect',
  flowChartAlternateProcess: 'round',
  flowChartTerminator: 'round',
  flowChartDecision: 'diamond',
  flowChartConnector: 'ellipse',
  wedgeRectCallout: 'callout',
  leftBrace: 'brace',
  straightConnector1: 'line',
  line: 'line'
}

/**
 * הצורה של רושם לצורה מוכנה של Word, או '' כשאין דומה לה. קווים חוזרים כ־line; ראשי החצים נקראים מהקו עצמו.
 * @param {string} prst @param {Record<string, number>} adj הנקודות שכתובות בקובץ
 */
export function typeOfPreset(prst, adj) {
  const type =
    SAME[/** @type {keyof typeof SAME} */ (prst)] || Object.keys(PRESETS).find(k => PRESETS[k].prst === prst) || ''
  if (type === 'triangle' && Math.abs((adj.adj ?? 50000) - 50000) > 2000) return ''
  // הזנב של הבועה ברושם יורד תמיד ימינה ולמטה
  if (type === 'callout' && !((adj.adj1 ?? -20833) > 0 && (adj.adj2 ?? 62500) > 50000)) return ''
  return type
}
