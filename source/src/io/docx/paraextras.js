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
