// @ts-check
// דחיסת פקס (CCITT) של עמודים סרוקים בשחור־לבן: קבוצה 3 בממד אחד ובשניים, וקבוצה 4

// הקודים לפי התקן T.4, כל אחד כאורך וערך: [אורך הרצף, הקוד בסיביות]
const WHITE =
  '00110101 000111 0111 1000 1011 1100 1110 1111 10011 10100 00111 01000 001000 000011 110100 110101 101010 101011 0100111 0001100 0001000 0010111 0000011 0000100 0101000 0101011 0010011 0100100 0011000 00000010 00000011 00011010 00011011 00010010 00010011 00010100 00010101 00010110 00010111 00101000 00101001 00101010 00101011 00101100 00101101 00000100 00000101 00001010 00001011 01010010 01010011 01010100 01010101 00100100 00100101 01011000 01011001 01011010 01011011 01001010 01001011 00110010 00110011 00110100'
const WHITE_LONG =
  '11011 10010 010111 0110111 00110110 00110111 01100100 01100101 01101000 01100111 011001100 011001101 011010010 011010011 011010100 011010101 011010110 011010111 011011000 011011001 011011010 011011011 010011000 010011001 010011010 011000 010011011'
const BLACK =
  '0000110111 010 11 10 011 0011 0010 00011 000101 000100 0000100 0000101 0000111 00000100 00000111 000011000 0000010111 0000011000 0000001000 00001100111 00001101000 00001101100 00000110111 00000101000 00000010111 00000011000 000011001010 000011001011 000011001100 000011001101 000001101000 000001101001 000001101010 000001101011 000011010010 000011010011 000011010100 000011010101 000011010110 000011010111 000001101100 000001101101 000011011010 000011011011 000001010100 000001010101 000001010110 000001010111 000001100100 000001100101 000001010010 000001010011 000000100100 000000110111 000000111000 000000100111 000000101000 000001011000 000001011001 000000101011 000000101100 000001011010 000001100110 000001100111'
const BLACK_LONG =
  '0000001111 000011001000 000011001001 000001011011 000000110011 000000110100 000000110101 0000001101100 0000001101101 0000001001010 0000001001011 0000001001100 0000001001101 0000001110010 0000001110011 0000001110100 0000001110101 0000001110110 0000001110111 0000001010010 0000001010011 0000001010100 0000001010101 0000001011010 0000001011011 0000001100100 0000001100101'
const LONGER =
  '00000001000 00000001100 00000001101 000000010010 000000010011 000000010100 000000010101 000000010110 000000010111 000000011100 000000011101 000000011110 000000011111'

/** @param {string} short @param {string} long */
function table(short, long) {
  /** @type {Map<number, number>} המפתח: הקוד עם 1 לפניו, כדי שאפסים בתחילתו ייספרו */
  const out = new Map(),
    add = (list, from, step) => list.split(' ').forEach((code, i) => out.set(parseInt('1' + code, 2), from + i * step))
  add(short, 0, 1)
  add(long, 64, 64)
  add(LONGER, 1792, 64)
  return out
}
const MODES = new Map(
  Object.entries({
    1: 0,
    '011': 1,
    '000011': 2,
    '0000011': 3,
    '010': -1,
    '000010': -2,
    '0000010': -3,
    '0001': 'pass',
    '001': 'across'
  }).map(([code, mode]) => [parseInt('1' + code, 2), mode])
)
/** @type {Map<number, number>[] | null} */
let runs = null

/**
 * @param {Uint8Array} src @param {number} w @param {number} h
 * @param {{ group4?: boolean, twoD?: boolean, aligned?: boolean }} how twoD – קבוצה 3 בשני ממדים; aligned – כל שורה מתחילה בבית חדש
 * @returns {Uint8Array} פיקסל בבית: 1 – שחור. שורה פגומה ומה שאחריה נשארים לבנים
 */
export function unfax(src, w, h, { group4 = false, twoD = false, aligned = false }) {
  runs ||= [table(WHITE, WHITE_LONG), table(BLACK, BLACK_LONG)]
  const out = new Uint8Array(w * h),
    end = src.length * 8
  let at = 0
  const bit = () => (at < end ? (src[at >> 3] >> (7 - (at++ & 7))) & 1 : (at++, 0))
  /** @param {Map<number, any>} codes */
  const read = codes => {
    for (let key = 1, n = 0; n < 14; n++) {
      key = (key << 1) | bit()
      const got = codes.get(key)
      if (got !== undefined) return got
    }
    return null
  }
  const run = black => {
    let sum = 0
    for (;;) {
      const n = read(/** @type {Map<number, number>[]} */ (runs)[black])
      if (n === null) return null
      sum += n
      if (n < 64) return sum
    }
  }
  /** סימן סוף שורה: לפחות 11 אפסים ואחריהם 1 */
  const endOfLine = () => {
    const from = at
    let zeros = 0
    while (at < end && !bit()) zeros++
    if (zeros >= 11) return true
    at = from
    return false
  }

  /** @type {number[]} המקומות שבהם הצבע מתחלף בשורה הקודמת */
  let before = [w]
  for (let y = 0; y < h && at < end; y++) {
    if (aligned) at = (at + 7) & ~7
    let plain = !group4
    if (!group4) {
      endOfLine()
      if (twoD) plain = !!bit()
    }
    /** @type {number[]} */
    const line = []
    let x = 0,
      black = 0,
      broken = false
    if (plain)
      while (x < w) {
        const n = run(black)
        if (n === null) {
          broken = true
          break
        }
        x += n
        line.push(Math.min(x, w))
        black ^= 1
      }
    else {
      let first = true
      while (x < w) {
        // b1: החילוף הראשון בשורה הקודמת שאחרי x ושהוא לצבע ההפוך מהנוכחי
        const i = before.findIndex((c, k) => (k & 1) === black && (c > x || (first && c === x && c === 0)))
        const b1 = i < 0 ? w : before[i],
          b2 = i < 0 ? w : (before[i + 1] ?? w),
          mode = read(MODES)
        if (mode === null) {
          broken = true
          break
        }
        if (mode === 'pass') x = b2
        else if (mode === 'across') {
          const one = run(black),
            two = run(black ^ 1)
          if (one === null || two === null) {
            broken = true
            break
          }
          line.push(Math.min(x + one, w), Math.min(x + one + two, w))
          x += one + two
        } else {
          x = Math.min(w, Math.max(0, b1 + mode))
          line.push(x)
          black ^= 1
        }
        first = false
      }
    }
    for (let k = 0; k < line.length; k += 2) out.fill(1, y * w + line[k], y * w + Math.max(line[k], line[k + 1] ?? w))
    if (broken && (group4 || twoD)) break
    before = line.length ? line : [w]
  }
  return out
}
