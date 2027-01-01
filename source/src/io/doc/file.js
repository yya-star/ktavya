// @ts-check
// שכבת הקובץ של מסמך Word 97–2003, לפי [MS-DOC]: ראש הקובץ (FIB), חלקי הטקסט (piece table) ודפי העיצוב (FKP)
import { compoundFile, DocError } from './cfb.js'
import { Bytes, lastAtMost, plc } from './bytes.js'
import { sprms, prm0 } from './sprm.js'

// מקומות ברשימת הטבלאות שבראש הקובץ (FibRgFcLcb97)
export const TABLES = {
  styles: 1,
  footRefs: 2,
  footTexts: 3,
  commentRefs: 4,
  commentTexts: 5,
  sections: 6,
  headers: 11,
  charPages: 12,
  paraPages: 13,
  fonts: 15,
  bookmarkNames: 21,
  bookmarkStarts: 22,
  bookmarkEnds: 23,
  settings: 31,
  pieces: 33,
  commentAuthors: 36,
  shapes: 40,
  headerShapes: 41,
  endRefs: 46,
  endTexts: 47,
  drawings: 50,
  authors: 51,
  boxTexts: 56,
  headerBoxTexts: 58,
  lists: 73,
  listUses: 74
}

const PAGE = 512
const cp1252 = new TextDecoder('windows-1252')

export class DocFile {
  /** @param {Uint8Array} bytes */
  constructor(bytes) {
    const stream = compoundFile(bytes),
      main = stream('WordDocument')
    if (stream('EncryptedPackage')) throw new DocError('הקובץ מוגן בסיסמה.', 'locked')
    if (!main) throw new DocError('אין בקובץ מסמך Word.')
    this.main = new Bytes(main)
    const id = this.main.u16(0),
      flags = this.main.u16(10)
    if (id !== 0xa5ec || this.main.u16(2) < 0xc1) {
      if ([0xa5dc, 0xa5db, 0xa59b, 0xa59c, 0xa697, 0xa698, 0xa699, 0xa5ec].includes(id))
        throw new DocError('הקובץ נשמר בגרסת Word שקדמה ל־Word 97.', 'ancient')
      throw new DocError('אין בקובץ מסמך Word.')
    }
    if (flags & 0x100) throw new DocError('הקובץ מוגן בסיסמה.', 'locked')
    this.table = new Bytes(stream(flags & 0x200 ? '1Table' : '0Table') || new Uint8Array(0))
    this.data = new Bytes(stream('Data') || new Uint8Array(0))
    // אורך כל חלק של הטקסט, לפי הסדר שבו הם עומדים ברצף אחד
    const chars = at => Math.max(0, this.main.i32(at))
    const sizes = {
      body: chars(0x4c),
      foot: chars(0x50),
      head: chars(0x54),
      comment: chars(0x5c),
      end: chars(0x60),
      box: chars(0x64),
      headBox: chars(0x68)
    }
    /** @type {Record<string, { start: number, end: number }>} */
    this.stories = {}
    let at = 0
    for (const [name, size] of Object.entries(sizes)) {
      this.stories[name] = { start: at, end: at + size }
      at += size
      if (name === 'head') at += chars(0x58)
    }
    this.readPieces()
    this.paraPages = this.pages(TABLES.paraPages)
    this.charPages = this.pages(TABLES.charPages)
    this.cache = new Map()
  }

  /** טבלה מראש הקובץ @param {number} index */
  part(index) {
    const at = 0x9a + index * 8
    if (index >= this.main.u16(0x98)) return new Bytes(new Uint8Array(0))
    return this.table.slice(this.main.u32(at), this.main.u32(at + 4))
  }

  readPieces() {
    const clx = this.part(TABLES.pieces),
      shared = []
    let p = 0
    for (; p + 3 <= clx.length && clx.u8(p) === 1; p += 3 + clx.u16(p + 1))
      shared.push(clx.slice(p + 3, clx.u16(p + 1)))
    /** @type {{ start: number, end: number, fc: number, wide: boolean, more: Bytes | null }[]} */
    this.pieces = []
    if (clx.u8(p) === 2) {
      const list = plc(clx.slice(p + 5, clx.u32(p + 1)), 8)
      for (let i = 0; i < list.count; i++) {
        const item = list.item(i),
          raw = item.u32(2),
          wide = !(raw & 0x40000000),
          prm = item.u16(6),
          fc = raw & 0x3fffffff
        const more = prm & 1 ? shared[prm >> 1] || null : prm0(prm)
        this.pieces.push({ start: list.cps[i], end: list.cps[i + 1], fc: wide ? fc : fc >> 1, wide, more })
      }
    }
    if (!this.pieces.length) {
      // בלי רשימת חלקים הטקסט רצוף, ורוחב התו לפי מספר הבתים שלו (הדגל שבראש הקובץ דולק גם כשכל תו בבית אחד)
      const fc = this.main.u32(0x18),
        bytes = Math.max(0, this.main.u32(0x1c) - fc),
        chars = Math.max(0, ...Object.values(this.stories).map(s => s.end))
      const wide = bytes >= chars * 2
      const length = bytes >> (wide ? 1 : 0)
      this.pieces.push({ start: 0, end: length, fc, wide, more: null })
    }
    this.starts = this.pieces.map(piece => piece.start)
    const texts = []
    let at = 0
    for (const { start, end, fc, wide } of this.pieces) {
      if (start > at) texts.push('\0'.repeat(Math.min(start - at, 1e7)))
      const part = this.main.slice(fc, (end - start) * (wide ? 2 : 1))
      const text = wide ? decode16(part.data) : cp1252.decode(part.data)
      texts.push(text.length < end - start ? text + '\0'.repeat(Math.min(end - start - text.length, 1e7)) : text)
      at = end
    }
    this.text = texts.join('')
  }

  pieceAt(cp) {
    return this.pieces[Math.max(0, lastAtMost(this.starts, cp))]
  }

  pages(index) {
    const { cps, count, item } = plc(this.part(index), 4)
    return { cps, numbers: Array.from({ length: count }, (_, i) => item(i).u32(0) & 0x3fffff) }
  }

  /** הרשומה של המקום fc בדף העיצוב שלו @param {{ cps: number[], numbers: number[] }} pages @param {number} fc */
  entry(pages, fc, step) {
    const bin = Math.min(lastAtMost(pages.cps, fc), pages.numbers.length - 1)
    if (bin < 0) return null
    const number = pages.numbers[bin]
    let page = this.cache.get(number)
    if (!page) {
      const bytes = this.main.slice(number * PAGE, PAGE),
        runs = Math.min(bytes.u8(PAGE - 1), Math.floor((PAGE - 5) / (4 + step)))
      page = { bytes, runs, fcs: Array.from({ length: runs + 1 }, (_, i) => bytes.u32(i * 4)) }
      this.cache.set(number, page)
    }
    const i = lastAtMost(page.fcs, fc, page.runs)
    if (i < 0 || fc >= page.fcs[i + 1]) return null
    return { page: page.bytes, at: page.bytes.u8((page.runs + 1) * 4 + i * step) * 2, end: page.fcs[i + 1] }
  }

  /** עיצוב הפסקה שסימן הסוף שלה במקום cp: מספר הסגנון, ושינויי העיצוב לפי הסדר */
  paragraph(cp) {
    const piece = this.pieceAt(cp),
      fc = piece.fc + (cp - piece.start) * (piece.wide ? 2 : 1),
      found = this.entry(this.paraPages, fc, 13)
    let style = 0
    const list = []
    if (found?.at) {
      const { page, at } = found,
        size = page.u8(at),
        from = size ? at + 1 : at + 2,
        papx = page.slice(from, size ? size * 2 - 1 : page.u8(at + 1) * 2)
      style = papx.u16(0)
      for (const s of sprms(papx, 2)) {
        // עיצוב ארוך (טבלה רחבה) שמור בזרם הנתונים
        if (s.op === 0x6646 || s.op === 0x6645) {
          const far = s.arg.u32(0)
          list.push(...sprms(this.data.slice(far + 2, this.data.u16(far))))
        } else list.push(s)
      }
    }
    if (piece.more) list.push(...sprms(piece.more))
    return { style, list }
  }

  /** קטעי התווים שבין from ל־to, כל אחד עם שינויי העיצוב שלו @param {number} from @param {number} to */
  *runs(from, to) {
    for (let cp = from; cp < to;) {
      const piece = this.pieceAt(cp),
        unit = piece.wide ? 2 : 1,
        fc = piece.fc + (cp - piece.start) * unit,
        found = this.entry(this.charPages, fc, 1)
      let end = Math.min(to, piece.end > cp ? piece.end : to)
      const list = []
      if (found) {
        end = Math.max(cp + 1, Math.min(end, cp + Math.ceil((found.end - fc) / unit)))
        if (found.at) list.push(...sprms(found.page.slice(found.at + 1, found.page.u8(found.at))))
      }
      if (piece.more) list.push(...sprms(piece.more))
      yield { from: cp, to: end, list }
      cp = end
    }
  }
}

// TextDecoder מחליף זוג חלקי ב־U+FFFD; כאן כל יחידה נשארת במקומה, כי המיקומים במסמך נספרים ביחידות
function decode16(data) {
  const out = []
  for (let i = 0; i + 1 < data.length; i += 16384) {
    const codes = []
    for (let j = i; j < Math.min(i + 16384, data.length - 1); j += 2) codes.push(data[j] | (data[j + 1] << 8))
    out.push(String.fromCharCode(...codes))
  }
  return out.join('')
}
