// @ts-check
// איך נראה בדפי הכתיבה ציור או תמונה שנקבעו להם גלישה ומקום במסמך Word (word/wordmode/drawingPlace.js). המקום המדויק
// הוא של "עמודי Word"; כאן הטקסט זורם לצד הציור, מעליו ומתחתיו, או דרכו, כמו שנבחר.

/** מאפייני תמונה בשורה משלה, כשהגלישה שנקבעה ב־Word מתורגמת לעטיפה וליישור @param {any} a @returns {any} */
export function placedAttrs(a) {
  const { wrap, side } = a.place || {}
  if (!wrap) return a
  const around = wrap === 'square'
  return { ...a, wrap: around ? 'around' : 'none', anchor: 'para', align: around ? side || 'right' : a.align }
}

const points = (/** @type {any} */ n) => (Number(n) || 0) + 'pt'

/** המחלקה והסגנון של הציור בדף @param {any} place @param {boolean} [block] תמונה שעומדת בשורה משלה
 * @returns {{ cls: string, style: string }} */
export function placeLook(place, block = false) {
  const { wrap, side = 'right', x, y } = place || {}
  if (wrap === 'behind' || wrap === 'front')
    return {
      cls: ` pl-free pl-${wrap}${block ? ' pl-block' : ''}`,
      style: x == null ? `;${side}:0` : `;left:${points(x)};top:${points(y)}`
    }
  if (wrap === 'topBottom' && x != null)
    return { cls: ' pl-row', style: `;margin-left:${points(Math.max(0, x))};margin-right:auto` }
  if (wrap === 'topBottom') return { cls: ' pl-row', style: '' }
  // תמונה בשורה משלה שהטקסט עוטף מצוירת כמו תמונה עטופה בחיבור רושם
  return { cls: wrap === 'square' && !block ? ' pl-beside pl-' + side : '', style: '' }
}

/** תמונה שהטקסט של הפסקה שאחריה זורם לצידה @param {any} attrs */
export function isBeside(attrs) {
  const { wrap, anchor } = placedAttrs(attrs)
  return wrap === 'around' && anchor === 'para'
}
