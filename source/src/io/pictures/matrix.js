// @ts-check
// מטריצה [a, b, c, d, e, f] כמו ב־canvas: x' = a·x + c·y + e, y' = b·x + d·y + f
/** @typedef {[number, number, number, number, number, number]} Matrix */

/** @type {Matrix} */
export const IDENTITY = [1, 0, 0, 1, 0, 0]
/** קודם first ואחריה then @param {Matrix} first @param {Matrix} then @returns {Matrix} */
export const multiply = ([a, b, c, d, e, f], [A, B, C, D, E, F]) => [
  a * A + b * C,
  a * B + b * D,
  c * A + d * C,
  c * B + d * D,
  e * A + f * C + E,
  e * B + f * D + F
]
/** @param {Matrix} m @param {number} x @param {number} y @returns {[number, number]} */
export const apply = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f]
