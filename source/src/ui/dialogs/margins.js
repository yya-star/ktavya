// "שוליים ▾" ברצועה (כמו ב־Word): שוליים מוכנים, ותצוגה מקדימה של עמוד. "שוליים מותאמים…" – חלון הגדרת העמוד (pagesetup.js).
// הערכים במ״מ, ב־meta.layout.page (top, bottom, inner, outer, gutter, mirror) – כמו בהגדרות › עימוד.
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { services } from '../../ctx/services.js'
import { pageSizeLimit } from '../../word/wordmode/pageSize.js'
import { MARGIN_PRESETS } from './controls.js'

// "מראה" – כמו ב־Word: פנימי רחב יותר, ושוליים זוגיים/אי־זוגיים מתחלפים
/** @type {[string,{top:number,bottom:number,inner:number,outer:number,mirror:boolean}]} */
const MIRROR_PRESET = ['מראה (ספר דו־צדדי)', { top: 25.4, bottom: 25.4, inner: 31.8, outer: 25.4, mirror: true }]
export const MARGIN_MENU = [...MARGIN_PRESETS, MIRROR_PRESET]
const KEYS = ['top', 'bottom', 'inner', 'outer']

/** שם השוליים המוכנים שמתאימים לעמוד, או '' (מותאמים) */
export function marginPresetOf(P) {
  const hit = MARGIN_MENU.find(
    ([, m]) => KEYS.every(k => Math.abs((P[k] ?? 0) - m[k]) < 0.05) && !!m.mirror === !!P.mirror
  )
  return hit ? hit[0] : MARGIN_MENU.find(([, m]) => KEYS.every(k => Math.abs((P[k] ?? 0) - m[k]) < 0.05))?.[0] || ''
}

export function applyMarginPreset(name) {
  const m = MARGIN_MENU.find(([n]) => n === name)?.[1]
  if (!m || !docState.meta) return
  const { word } = docState.meta,
    limit = pageSizeLimit(word)
  if (limit) return services.toast(limit)
  Object.assign(docState.meta.layout.page, m)
  if (word) word.movedMargins = true
  editorHooks.metaChanged()
}

// תצוגה מקדימה: עמוד בקנה מידה, אזור הטקסט מסומן; במראה – שני עמודים זה מול זה
const SVG = 'http://www.w3.org/2000/svg'
const svgEl = (tag, attrs) => {
  const n = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v))
  return n
}
/** @param {any} P */
export function marginsPreview(P) {
  const w = P.w || 210,
    h = P.h || 297
  const s = 110 / h,
    pw = w * s
  const page = (x, right) => {
    // בעברית העמוד הימני הוא אי־זוגי: הצד הפנימי שלו משמאל (ליד השדרה)
    const inn = (P.inner || 0) + (P.gutter || 0),
      out = P.outer || 0
    const left = right ? inn : out,
      rightM = right ? out : inn
    return [
      svgEl('rect', { x, y: 0, width: pw, height: h * s, fill: '#fff', stroke: '#999' }),
      svgEl('rect', {
        x: x + left * s,
        y: (P.top || 0) * s,
        width: Math.max(1, (w - left - rightM) * s),
        height: Math.max(1, (h - (P.top || 0) - (P.bottom || 0)) * s),
        fill: '#dbe7f6',
        stroke: '#5b8bd0'
      })
    ]
  }
  const total = P.mirror ? pw * 2 + 4 : pw
  const svg = svgEl('svg', {
    viewBox: `-1 -1 ${total + 2} ${h * s + 2}`,
    width: total + 2,
    height: h * s + 2,
    'aria-hidden': 'true'
  })
  svg.append(...(P.mirror ? [...page(0, false), ...page(pw + 4, true)] : page(0, true)))
  return svg
}
