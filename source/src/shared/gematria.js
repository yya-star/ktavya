// © רושם
// @ts-check
// מספר באותיות עבריות, קריאה וכתיבה. ספרייה משותפת: לא תלויה בעורך, במסמך או בדפדפן (docs/shared-libs.md)

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק']

/** @type {Record<string, number>} */
const VAL = {
  א: 1,
  ב: 2,
  ג: 3,
  ד: 4,
  ה: 5,
  ו: 6,
  ז: 7,
  ח: 8,
  ט: 9,
  י: 10,
  כ: 20,
  ך: 20,
  ל: 30,
  מ: 40,
  ם: 40,
  נ: 50,
  ן: 50,
  ס: 60,
  ע: 70,
  פ: 80,
  ף: 80,
  צ: 90,
  ץ: 90,
  ק: 100,
  ר: 200,
  ש: 300,
  ת: 400
}

/**
 * מספר באותיות, בלי גרשיים
 * @param {number} n
 * @param {(letters: string) => string} [fix] החלפה של צירוף בסוף המספר (למשל ערב במקום רעב)
 * @returns {string}
 */
export function writeGematria(n, fix) {
  n = Math.floor(n)
  if (n <= 0) return String(n)
  let out = ''
  if (n >= 1000) {
    out += writeGematria(Math.floor(n / 1000), fix) + '׳'
    n = n % 1000
    if (!n) return out
  }
  const r = n % 100
  let low = HUNDREDS[Math.floor(n / 100)]
  if (r === 15) low += 'טו'
  else if (r === 16) low += 'טז'
  else low += TENS[Math.floor(r / 10)] + ONES[r % 10]
  return out + (fix ? fix(low) : low)
}

/**
 * קריאה מקילה: סכום האותיות. כל תו אחר מדולג, ולכן גם מילה רגילה מקבלת ערך
 * @param {string} s
 */
export function parseGematria(s) {
  // אלפים מסומנים בגרש שאחריו באות נוספות: ה׳תשפ״ז
  const m = s.match(/^([א-ת])['׳](?=[א-ת])/)
  let total = 0
  if (m) {
    total = (VAL[m[1]] || 0) * 1000
    s = s.slice(2)
  }
  for (const ch of s) if (VAL[ch]) total += VAL[ch]
  return total
}

const bare = (/** @type {string} */ s) => s.replace(/["'״׳]/g, '')

/**
 * קריאה מחמירה: רק מספר בכתיב הרגיל (יא ולא אי, טו ולא יה). גרשיים מותרים. 0 – אינו מספר
 * @param {string} s
 * @param {(letters: string) => string} [fix] כמו ב־writeGematria: כשניתנה, זה הכתיב הרגיל
 */
export function readGematria(s, fix) {
  const n = parseGematria(s)
  return n > 0 && bare(writeGematria(n, fix)) === bare(s) ? n : 0
}
