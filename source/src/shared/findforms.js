// © רושם
// @ts-check
// "כל צורות המילה" ו"נשמע דומה". ב־Word שתיהן לאנגלית בלבד; כאן גם לעברית, לפי כללים ולא לפי מילון:
// אותיות השימוש שלפני המילה וסיומות הריבוי, הסמיכות והשייכות, וכתיב באותיות שנשמעות אותו דבר.

const FINAL = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const MARKS = /[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g
const HEB = /[א-ת]/
const plain = w =>
  w
    .replace(MARKS, '')
    .toLowerCase()
    .replace(/[ךםןףץ]/g, c => FINAL[c])

const SUFFIX =
  '(?:ימ|ינ|ות|י|ו|ה|כ|ת|תי|תו|תה|תמ|תנ|נו|הו|המ|הנ|כמ|כנ|יו|יה|יכ|ינו|יהמ|יהנ|יכמ|יכנ|ותי|ותיו|ותיה|ותיכ|ותינו|ותיהמ|ותיכמ|ותמ|תנו|תכמ|ית|יות)'

function hebrewForms(word) {
  // מילה שהסיומת שלה מתחלפת: תורה – תורות, ספרים – ספרי. בלי סיומת אחרת זו מילה אחרת (תור)
  const stems = []
  for (const end of ['ימ', 'ות', 'ה', 'ת'])
    if (word.endsWith(end) && word.length - end.length >= (end.length === 1 ? 3 : 2))
      stems.push(word.slice(0, -end.length))
  const changed = stems.length ? `|(?:${stems.join('|')})${SUFFIX}` : ''
  return new RegExp(`^[ומשהכלב]{0,4}(?:${word}${SUFFIX}?${changed})$`)
}

function englishStem(w) {
  let s = w.replace(/['’]s?$/, '')
  for (const end of ['ing', 'ies', 'ied', 'est', 'ed', 'es', 'er', 's']) {
    if (!s.endsWith(end) || s.length - end.length < 3) continue
    s = s.slice(0, -end.length) + (end === 'ies' || end === 'ied' ? 'y' : '')
    break
  }
  return s
    .replace(/([^aeiouls])\1$/, '$1')
    .replace(/e$/, '')
    .replace(/y$/, 'i')
}

const SOUND = { ע: 'א', ט: 'ת', ק: 'כ', ס: 'ש' }
const hebrewSound = w =>
  w
    .replace(/[עטקס]/g, c => SOUND[c])
    .replace(/וו/g, 'ו')
    .replace(/יי/g, 'י')

const DIGIT = {}
for (const [d, letters] of Object.entries({ 1: 'bfpv', 2: 'cgjkqsxz', 3: 'dt', 4: 'l', 5: 'mn', 6: 'r' }))
  for (const c of letters) DIGIT[c] = d
function soundex(w) {
  const s = w.replace(/[^a-z]/g, '')
  if (!s) return w
  let out = s[0],
    last = DIGIT[s[0]] || ''
  for (const c of s.slice(1)) {
    const d = DIGIT[c] || ''
    if (d && d !== last) out += d
    if (c !== 'h' && c !== 'w') last = d
  }
  return (out + '000').slice(0, 4)
}

/** בודק מילה מול מילת החיפוש @param {string} word @param {{ forms?: boolean, sounds?: boolean }} o */
function wordTest(word, o) {
  const w = plain(word)
  const tests = [x => x === w]
  if (o.forms) {
    if (HEB.test(w)) {
      const re = hebrewForms(w.replace(/[^א-ת]/g, ''))
      tests.push(x => re.test(x.replace(/["'״׳]/g, '')))
    } else {
      const stem = englishStem(w)
      tests.push(x => englishStem(x) === stem)
    }
  }
  if (o.sounds) {
    const key = HEB.test(w) ? hebrewSound : soundex
    const mine = key(w)
    tests.push(x => HEB.test(x) === HEB.test(w) && key(x) === mine)
  }
  return x => {
    const p = plain(x)
    return tests.some(t => t(p))
  }
}

const WORD = /[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}]|["'״׳’](?=\p{L}))*/gu

/** מוצא בטקסט רצף מילים שמתאים לשאילתה @returns {(text: string) => [number, number][]} */
export function wordFinder(q, o) {
  const tests = (q.match(WORD) || []).map(w => wordTest(w, o))
  return text => {
    if (!tests.length) return []
    const words = [...text.matchAll(WORD)].map(m => ({ a: m.index, b: m.index + m[0].length, w: m[0] }))
    /** @type {[number, number][]} */
    const out = []
    for (let i = 0; i + tests.length <= words.length; i++) {
      const part = words.slice(i, i + tests.length)
      const close = part.every((x, k) => !k || /^[ \t\u00a0\-־]+$/.test(text.slice(part[k - 1].b, x.a)))
      if (!close || !part.every((x, k) => tests[k](x.w))) continue
      out.push([part[0].a, part.at(-1).b])
      i += tests.length - 1
    }
    return out
  }
}
