// @ts-check
// מאפייני פסקה מ־Word שנוספו ברושם (קריאה): ריווח "לפחות", בלי רווח בין פסקאות באותו סגנון,
// שורה יתומה/אלמנה, הזחות מראה, רמת חלוקה ישירה. props = ‎w:pPr; directOutline – ערך outlineLvl של הפסקה (לא של הסגנון)
export function wordParaExtras(props, child, attr, directOutline) {
  const out = {}
  if (!props) return out
  const flag = name => {
    const v = child(props, name)
    return v ? !['0', 'false', 'off'].includes(attr(v, 'val')) : null
  }
  const sp = child(props, 'spacing'),
    line = +attr(sp, 'line')
  if (line && attr(sp, 'lineRule') === 'atLeast') out.lineMin = Math.round((line / 20) * 10) / 10
  for (const key of ['before', 'after']) {
    const raw = attr(sp, key)
    if (raw != null && /^\d+$/.test(raw)) out[key === 'before' ? 'spaceBefore' : 'spaceAfter'] = Number(raw) / 20
  }
  const ctx = flag('contextualSpacing')
  if (ctx != null) out.ctxSpace = ctx
  const wc = flag('widowControl')
  if (wc != null) out.widow = wc
  if (flag('mirrorIndents')) out.mirror = true
  if (flag('suppressLineNumbers')) out.noLineNum = true
  if (/^[0-8]$/.test(directOutline || '')) out.outline = Math.min(4, +directOutline + 1)
  return out
}

/** ריווח השורות של פסקה בקובץ שיצא מרושם. הוא נכתב תמיד, ולכן רק מה ששונה מהסגנון (usual) הוא של הפסקה עצמה
 * @param {any} spacing w:spacing @param {(el: any, name: string) => string | null} attr @param {number} usual */
export function ownLine(spacing, attr, usual) {
  const line = Number(attr(spacing, 'line')) || 0,
    rule = attr(spacing, 'lineRule') || 'auto'
  if (line && rule === 'exact') return { lineExact: line / 20 }
  const lh = line / 200
  return line && rule === 'auto' && Math.abs(lh - usual) > 0.005 ? { lineHeight: lh } : {}
}
