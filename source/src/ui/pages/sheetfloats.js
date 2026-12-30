// @ts-check
// תמונה שהטקסט עוטף, בגיליון שבנוי מדפי הכתיבה: כל בלוק עומד שם לבדו במקומו, ולכן הטקסט לא מרגיש בתמונה שלידו.
// כאן נכנס לתחילת כל בלוק מקום ריק צף במידות של התמונה, והשורות נשברות בדיוק כמו על המסך.

const FLOATS = 'figure.img.wrap'

/**
 * @param {Array<{ e: HTMLElement, src: { node: HTMLElement, rect: DOMRect } }>} elements העותק והמקור של כל בלוק
 * @param {number} ratio הגודל על המסך ביחס לגודל האמיתי
 */
export function keepFloats(elements, ratio) {
  const px = v => parseFloat(v) || 0
  // התיבה של כל תמונה עטופה עם המרווח שסביבה, במידות אמיתיות
  const floats = elements
    .filter(({ src }) => src.node.matches(FLOATS))
    .map(({ src: { node, rect } }) => {
      const cs = getComputedStyle(node)
      return {
        side: cs.float,
        top: rect.top / ratio - px(cs.marginTop),
        bottom: rect.bottom / ratio + px(cs.marginBottom),
        left: rect.left / ratio - px(cs.marginLeft),
        right: rect.right / ratio + px(cs.marginRight)
      }
    })
  if (!floats.length) return
  for (const { e, src } of elements) {
    if (src.node.matches('figure, table, .pw-w')) continue
    const cs = getComputedStyle(src.node),
      top = src.rect.top / ratio + px(cs.borderTopWidth) + px(cs.paddingTop),
      left = src.rect.left / ratio + px(cs.borderLeftWidth) + px(cs.paddingLeft),
      right = src.rect.right / ratio - px(cs.borderRightWidth) - px(cs.paddingRight)
    for (const f of floats) {
      const width = f.side === 'left' ? f.right - left : right - f.left,
        height = f.bottom - top
      if (width <= 0 || height <= 0 || f.top >= src.rect.bottom / ratio) continue
      const space = document.createElement('span'),
        above = Math.max(0, f.top - top)
      Object.assign(space.style, {
        float: f.side,
        clear: f.side,
        width: width + 'px',
        height: height + 'px',
        shapeOutside: above ? `inset(${above}px 0 0 0)` : ''
      })
      e.prepend(space)
    }
  }
}
