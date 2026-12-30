// @ts-check
// פירוק קובץ RTF לרצף של פתיחה, סגירה, מילות בקרה ותווים. אותיות שנכתבו כבתים (‎\'xx) נקראות אחר כך, לפי הגופן שלהן

/** @typedef {{ kind: 'open' | 'close' } | { kind: 'word', name: string, value: number | null }
 *   | { kind: 'text', text: string } | { kind: 'bytes', bytes: Uint8Array }} RtfToken */

const SYMBOL = { '~': '\u00a0', _: '\u2011', '-': '\u00ad' }

/** @param {string} source הקובץ, בית אחד לכל תו @returns {Generator<RtfToken>} */
export function* rtfTokens(source) {
  /** @type {number[]} */
  let bytes = []
  // כמה תווים חלופיים באים אחרי ‎\u – לכל קבוצה משלה
  const skips = [1]
  let skip = 0
  const word = /([a-zA-Z]+)(-?\d+)? ?/y
  const flush = function* () {
    if (!bytes.length) return
    yield /** @type {RtfToken} */ ({ kind: 'bytes', bytes: new Uint8Array(bytes) })
    bytes = []
  }
  const byte = code => {
    if (skip) skip--
    else bytes.push(code)
  }
  for (let i = 0; i < source.length;) {
    const c = source[i]
    if (c === '{' || c === '}') {
      yield* flush()
      skip = 0
      if (c === '{') skips.push(skips[skips.length - 1])
      else if (skips.length > 1) skips.pop()
      yield { kind: c === '{' ? 'open' : 'close' }
      i++
    } else if (c === '\\') {
      const next = source[i + 1]
      if (next === "'") {
        byte(parseInt(source.slice(i + 2, i + 4), 16) || 32)
        i += 4
        continue
      }
      word.lastIndex = i + 1
      const m = word.exec(source)
      if (!m) {
        yield* flush()
        i += 2
        if ('\\{}'.includes(next)) yield { kind: 'text', text: next }
        else if (SYMBOL[next]) yield { kind: 'text', text: SYMBOL[next] }
        else if (next === '*') yield { kind: 'word', name: '*', value: null }
        else if (next === '\r' || next === '\n') yield { kind: 'word', name: 'par', value: null }
        continue
      }
      i = word.lastIndex
      const name = m[1],
        value = m[2] == null ? null : +m[2]
      if (name === 'u' && value != null) {
        yield* flush()
        yield { kind: 'text', text: String.fromCharCode(value < 0 ? value + 65536 : value) }
        skip = skips[skips.length - 1]
      } else if (name === 'uc') skips[skips.length - 1] = value ?? 1
      else if (name === 'bin') i += value || 0
      else {
        yield* flush()
        yield { kind: 'word', name, value }
      }
    } else {
      if (c !== '\r' && c !== '\n') byte(source.charCodeAt(i) & 255)
      i++
    }
  }
  yield* flush()
}
