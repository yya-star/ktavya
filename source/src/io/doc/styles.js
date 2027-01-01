// @ts-check
// הגופנים, הסגנונות והרשימות של הקובץ הישן
import { Bytes, xml } from './bytes.js'
import { TABLES } from './file.js'
import { sprms } from './sprm.js'
import { charLook, charXml, paraLook, paraXml } from './look.js'

/** רשימת מחרוזות (STTB) @param {Bytes} part @returns {string[]} */
export function strings(part) {
  const wide = part.u16(0) === 0xffff
  let at = wide ? 2 : 0
  const count = part.u16(at),
    extra = part.u16(at + 2),
    out = []
  at += 4
  for (let i = 0; i < count && at < part.length; i++) {
    const n = wide ? part.u16(at) : part.u8(at)
    at += wide ? 2 : 1
    out.push(wide ? part.text(at, n) : new TextDecoder('windows-1252').decode(part.slice(at, n).data))
    at += n * (wide ? 2 : 1) + extra
  }
  return out
}

/** @param {Bytes} part @returns {string[]} */
function fontNames(part) {
  const out = []
  for (let i = 0, at = 4; i < part.u16(0) && at < part.length; i++) {
    const size = part.u8(at) + 1
    out.push(part.text(at + 40, Math.max(0, (size - 40) >> 1)).split('\0')[0])
    at += size
  }
  return out
}

const KINDS = ['', 'paragraph', 'character', 'table', 'numbering']

export class Styles {
  /** @param {import('./file.js').DocFile} file */
  constructor(file) {
    this.fonts = fontNames(file.part(TABLES.fonts))
    const part = file.part(TABLES.styles),
      head = part.u16(0),
      count = part.u16(2),
      fixed = part.u16(4)
    this.defaults = {
      ascii: part.u16(14),
      eastAsia: part.u16(16),
      hAnsi: part.u16(18),
      cs: head >= 20 ? part.u16(20) : part.u16(18)
    }
    /** @type {any[]} */
    this.list = []
    for (let i = 0, at = 2 + head; i < count && at + 2 <= part.length; i++) {
      const size = part.u16(at)
      at += 2
      if (size >= 8) this.list[i] = this.one(part.slice(at, size), fixed)
      at += size
    }
    this.names = {
      font: i => this.fonts[i] || '',
      style: i => this.idOf(i, 'character')
    }
  }

  one(std, fixed) {
    const kind = KINDS[std.u16(2) & 15] || '',
      base = std.u16(2) >> 4,
      next = std.u16(4) >> 4,
      length = std.u16(fixed),
      name = std
        .text(fixed + 2, length)
        .split(',')[0]
        .trim()
    let at = fixed + 4 + length * 2
    const parts = []
    for (let k = 0; k < (std.u16(4) & 15) && at < std.length; k++) {
      const size = std.u16(at)
      parts.push(std.slice(at + 2, size))
      at += 2 + size + (size & 1)
    }
    const para = kind === 'paragraph' ? sprms(parts[0] || new Bytes(new Uint8Array(0)), 2) : [],
      chars = kind === 'paragraph' ? parts[1] : kind === 'character' ? parts[0] : null
    return {
      kind,
      base: base === 0xfff ? -1 : base,
      next,
      name,
      sti: std.u16(0) & 0xfff,
      para,
      chars: chars ? sprms(chars) : []
    }
  }

  /** הסגנון והסגנונות שהוא מבוסס עליהם, מהבסיס והלאה */
  chain(i) {
    const out = []
    for (let s = i; s >= 0 && this.list[s] && !out.includes(this.list[s]); s = this.list[s].base)
      out.unshift(this.list[s])
    return out
  }
  /** הערך של מתג (מודגש, נטוי…) בסגנון הפסקה ובסגנון התווים יחד */
  toggle(name, para, char) {
    const of = i => this.chain(i).reduce((v, s) => charLook(s.chars, () => v)[name] ?? v, false)
    return of(para) !== (char ? of(char) : false)
  }
  /** עיצוב הפסקה של הסגנון, עם כל מה שהוא יורש */
  para(i) {
    const s = this.list[i]
    if (!s) return {}
    if (!s.full) {
      const list = this.chain(i).flatMap(x => x.para)
      s.full = paraLook(list)
    }
    return s.full
  }
  idOf(i, kind = 'paragraph') {
    const s = this.list[i]
    if (!s || s.kind !== kind || !s.name) return ''
    if (kind === 'character' && s.sti === 65) return ''
    return s.sti === 0 ? 'Normal' : s.sti >= 1 && s.sti <= 9 ? 'Heading' + s.sti : 'S' + i
  }

  /** styles.xml @param {(list: number | null) => boolean} hasList */
  xml(hasList) {
    const body = this.list
      .map((s, i) => {
        const id = s && this.idOf(i, s.kind)
        if (!id || (s.kind !== 'paragraph' && s.kind !== 'character')) return ''
        const para = s.kind === 'paragraph',
          base = this.idOf(s.base, s.kind),
          parent = s.base >= 0 ? this.para(s.base) : {},
          look = para ? paraLook(s.para, !!parent.bidi) : {},
          chars = charXml(
            charLook(s.chars, name => s.base >= 0 && this.toggle(name, s.base, 0)),
            this.names
          ),
          name = s.sti >= 1 && s.sti <= 9 ? 'heading ' + s.sti : s.name
        if (para && s.sti >= 1 && s.sti <= 9 && look.outline == null) look.outline = s.sti - 1
        return (
          `<w:style w:type="${s.kind}"${i === 0 ? ' w:default="1"' : ''} w:styleId="${id}"><w:name w:val="${xml(name)}"/>` +
          (base ? `<w:basedOn w:val="${base}"/>` : '') +
          (para && this.idOf(s.next) ? `<w:next w:val="${this.idOf(s.next)}"/>` : '') +
          '<w:qFormat/>' +
          (para ? `<w:pPr>${paraXml(look, '', hasList(look.list ?? null))}</w:pPr>` : '') +
          `<w:rPr>${chars}</w:rPr></w:style>`
        )
      })
      .join('')
    return (
      '<w:docDefaults><w:rPrDefault><w:rPr>' +
      charXml({ ...this.defaults, sz: 20, szCs: 20 }, this.names) +
      '</w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>' +
      body
    )
  }
}

/** סוגי המספור @type {Record<number, string>} */
export const NUMBERS = {
  0: 'decimal',
  1: 'upperRoman',
  2: 'lowerRoman',
  3: 'upperLetter',
  4: 'lowerLetter',
  5: 'ordinal',
  6: 'cardinalText',
  7: 'ordinalText',
  9: 'chicago',
  22: 'decimalZero',
  23: 'bullet',
  45: 'hebrew1',
  46: 'arabicAlpha',
  47: 'hebrew2',
  48: 'arabicAbjad',
  255: 'none'
}

export class Lists {
  /** @param {import('./file.js').DocFile} file @param {Styles} styles */
  constructor(file, styles) {
    this.styles = styles
    const part = file.part(TABLES.lists),
      where = file.main.u32(0x9a + TABLES.lists * 8)
    /** @type {Map<number, any>} */
    this.kinds = new Map()
    let at = where + part.length
    for (let i = 0; i < part.u16(0) && part.has(2 + i * 28, 28); i++) {
      const p = 2 + i * 28,
        levels = []
      for (let l = 0; l < (part.u8(p + 26) & 1 ? 1 : 9); l++) {
        const level = this.level(file.table, at)
        levels.push(level)
        at = level.end
      }
      this.kinds.set(part.u32(p), {
        n: i,
        levels,
        styles: Array.from({ length: 9 }, (_, l) => part.u16(p + 8 + l * 2))
      })
    }
    const uses = file.part(TABLES.listUses),
      count = Math.min(uses.u32(0), Math.floor((uses.length - 4) / 16))
    /** @type {any[]} */
    this.uses = []
    let more = 4 + count * 16
    for (let i = 0; i < count; i++) {
      const p = 4 + i * 16,
        changes = []
      more += 4
      for (let k = 0; k < uses.u8(p + 12); k++) {
        const bits = uses.u32(more + 4),
          change = { level: bits & 15, start: bits & 16 ? uses.u32(more) : null, look: null }
        more += 8
        if (bits & 32) {
          change.look = this.level(uses, more)
          more = change.look.end
        }
        changes.push(change)
      }
      this.uses.push({ kind: this.kinds.get(uses.u32(p)), changes })
    }
  }

  level(t, at) {
    const chars = t.u8(at + 24),
      paras = t.u8(at + 25),
      text = at + 28 + paras + chars,
      length = t.u16(text)
    return {
      start: t.u32(at),
      format: t.u8(at + 4),
      jc: t.u8(at + 5) & 3,
      legal: !!(t.u8(at + 5) & 4),
      follow: t.u8(at + 15),
      para: sprms(t.slice(at + 28, paras)),
      chars: sprms(t.slice(at + 28 + paras, chars)),
      text: t.text(text + 2, Math.min(length, 255)),
      end: text + 2 + length * 2
    }
  }

  has = n => n != null && (n === 0 || !!this.uses[n - 1]?.kind)

  levelXml(level, l, style = '') {
    const text = level.text.replace(/[\0-\u0008]/g, c => '%' + (c.charCodeAt(0) + 1))
    return (
      `<w:lvl w:ilvl="${l}"><w:start w:val="${level.start}"/><w:numFmt w:val="${NUMBERS[level.format] || 'decimal'}"/>` +
      (style ? `<w:pStyle w:val="${style}"/>` : '') +
      (level.legal ? '<w:isLgl/>' : '') +
      `<w:suff w:val="${['tab', 'space', 'nothing'][level.follow] || 'tab'}"/>` +
      `<w:lvlText w:val="${xml(text)}"/><w:lvlJc w:val="${['left', 'center', 'right'][level.jc] || 'left'}"/>` +
      `<w:pPr>${paraXml(paraLook(level.para))}</w:pPr><w:rPr>${charXml(charLook(level.chars), this.styles.names)}</w:rPr></w:lvl>`
    )
  }

  /** numbering.xml */
  xml() {
    return (
      [...this.kinds.values()]
        .map(
          kind =>
            `<w:abstractNum w:abstractNumId="${kind.n}"><w:multiLevelType w:val="${kind.levels.length > 1 ? 'multilevel' : 'singleLevel'}"/>` +
            kind.levels
              .map((level, l) =>
                this.levelXml(level, l, kind.styles[l] === 0xfff ? '' : this.styles.idOf(kind.styles[l]))
              )
              .join('') +
            '</w:abstractNum>'
        )
        .join('') +
      this.uses
        .map((use, i) =>
          use.kind
            ? `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${use.kind.n}"/>` +
              use.changes
                .map(
                  c =>
                    `<w:lvlOverride w:ilvl="${c.level}">` +
                    (c.start == null ? '' : `<w:startOverride w:val="${c.start}"/>`) +
                    (c.look ? this.levelXml(c.look, c.level) : '') +
                    '</w:lvlOverride>'
                )
                .join('') +
              '</w:num>'
            : ''
        )
        .join('')
    )
  }
}
