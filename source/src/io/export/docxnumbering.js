// @ts-check
// רשימות ממוספרות ב־Word – numbering.xml (abstractNum לכל סוג, num לכל רשימה).
import { X } from './xmlesc.js'

export function wordNumbering() {
  const LISTFMT = {
    decimal: ['decimal', '%L.'],
    heb: ['hebrew1', '%L.'],
    'heb-paren': ['hebrew1', '%L)'],
    'heb-g': ['hebrew1', '%L׳'],
    alpha: ['lowerLetter', '%L.'],
    bullet: ['bullet', '•']
  }
  const absIds = new Map(),
    nums = [],
    lastNum = new Map()
  function listNum(kind, start, cont, depth) {
    if (!LISTFMT[kind]) kind = 'decimal'
    if (!absIds.has(kind)) absIds.set(kind, absIds.size + 1)
    const key = kind + ':' + depth
    if (cont && lastNum.has(key)) return lastNum.get(key)
    const id = nums.length + 1
    nums.push({ id, abs: absIds.get(kind), start, depth })
    lastNum.set(key, id)
    return id
  }
  function numberingXml() {
    const bullets = ['•', '◦', '▪', '–']
    let x = ''
    for (const [kind, abs] of absIds) {
      const [fmt, text] = LISTFMT[kind]
      x += `<w:abstractNum w:abstractNumId="${abs}"><w:multiLevelType w:val="hybridMultilevel"/>`
      for (let l = 0; l < 9; l++) {
        const t2 = fmt === 'bullet' ? bullets[l % 4] : text.replace('%L', '%' + (l + 1))
        x += `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${X(t2)}"/><w:lvlJc w:val="left"/><w:pPr><w:bidi/><w:ind w:start="${360 * (l + 1)}" w:hanging="360"/></w:pPr><w:rPr><w:rtl/></w:rPr></w:lvl>`
      }
      x += '</w:abstractNum>'
    }
    for (const n of nums)
      x += `<w:num w:numId="${n.id}"><w:abstractNumId w:val="${n.abs}"/><w:lvlOverride w:ilvl="${Math.min(n.depth, 8)}"><w:startOverride w:val="${n.start}"/></w:lvlOverride></w:num>`
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${x}</w:numbering>`
  }
  return {
    listNum,
    numberingXml,
    get any() {
      return absIds.size > 0
    }
  }
}
