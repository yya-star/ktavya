// @ts-check
// המקטעים של הקובץ הישן: גודל הדף, שוליים, טורים, ומספור העמודים וההערות
import { plc } from './bytes.js'
import { TABLES } from './file.js'
import { NUMBERS } from './styles.js'
import { sprms } from './sprm.js'

const RESTART = ['continuous', 'eachSect', 'eachPage']

/** @param {import('./file.js').DocFile} file @returns {{ end: number, list: import('./sprm.js').Sprm[] }[]} */
export function sections(file) {
  const { cps, count, item } = plc(file.part(TABLES.sections), 12)
  return Array.from({ length: count }, (_, i) => {
    const at = item(i).u32(2)
    return { end: cps[i + 1], list: at === 0xffffffff ? [] : sprms(file.main.slice(at + 2, file.main.u16(at))) }
  })
}

/** ההגדרות של המסמך כולו */
export function settings(file) {
  const part = file.part(TABLES.settings),
    notes = part.u16(2),
    ends = part.u16(52)
  return {
    evenHeads: !!(part.u8(0) & 1),
    tab: part.u16(10) || 720,
    foot: { place: (part.u8(0) >> 5) & 3, restart: notes & 3, start: notes >> 2, format: part.u16(492) },
    end: { place: part.u16(54) & 3, restart: ends & 3, start: ends >> 2, format: part.u16(494) }
  }
}

/** @param {import('./sprm.js').Sprm[]} list @param {any} doc settings() @param {string} heads הפניות לכותרות */
export function sectionXml(list, doc, heads) {
  /** @type {Record<number, import('./bytes.js').Bytes>} */
  const o = {}
  const widths = [],
    gaps = []
  for (const { op, arg } of list) {
    o[op] = arg
    if (op === 0xf203) widths[arg.u8(0)] = arg.u16(1)
    if (op === 0xf204) gaps[arg.u8(0)] = arg.u16(1)
  }
  const word = (op, otherwise) => (o[op] ? o[op].u16(0) : otherwise),
    signed = (op, otherwise) => (o[op] ? o[op].i16(0) : otherwise),
    on = (op, otherwise = false) => (o[op] ? !!o[op].u8(0) : otherwise)
  const note = (tag, base, restart, start, format, place) => {
    const parts =
      (place ? `<w:pos w:val="${place}"/>` : '') +
      `<w:numFmt w:val="${NUMBERS[word(format, base.format)] || 'decimal'}"/>` +
      `<w:numStart w:val="${word(start, base.start) || 1}"/><w:numRestart w:val="${RESTART[o[restart] ? o[restart].u8(0) : base.restart] || 'continuous'}"/>`
    return `<w:${tag}>${parts}</w:${tag}>`
  }
  const columns = word(0x500b, 0) + 1,
    even = on(0x3005, true),
    restarts = on(0x3011),
    first = o[0x7044] ? o[0x7044].u32(0) : word(0x501c, 1),
    format = NUMBERS[o[0x300e] ? o[0x300e].u8(0) : 0] || 'decimal',
    size = { w: word(0xb01f, 12240), h: word(0xb020, 15840) }
  return (
    '<w:sectPr>' +
    heads +
    note('footnotePr', doc.foot, 0x303c, 0x503f, 0x5040, doc.foot.place === 2 ? 'beneathText' : '') +
    note('endnotePr', doc.end, 0x303e, 0x5041, 0x5042, '') +
    `<w:type w:val="${['continuous', 'nextColumn', 'nextPage', 'evenPage', 'oddPage'][o[0x3009] ? o[0x3009].u8(0) : 2] || 'nextPage'}"/>` +
    `<w:pgSz w:w="${size.w}" w:h="${size.h}"${o[0x301d]?.u8(0) === 2 ? ' w:orient="landscape"' : ''}/>` +
    `<w:pgMar w:top="${signed(0x9023, 1440)}" w:right="${word(0xb022, 1800)}" w:bottom="${signed(0x9024, 1440)}" w:left="${word(0xb021, 1800)}"` +
    ` w:header="${word(0xb017, 720)}" w:footer="${word(0xb018, 720)}" w:gutter="${word(0xb025, 0)}"/>` +
    (restarts || format !== 'decimal'
      ? `<w:pgNumType w:fmt="${format}"${restarts ? ` w:start="${first}"` : ''}/>`
      : '') +
    `<w:cols w:num="${columns}" w:space="${word(0x900c, 720)}"${on(0x3019) ? ' w:sep="1"' : ''}` +
    (columns > 1 && !even
      ? ' w:equalWidth="0">' +
        Array.from({ length: columns }, (_, i) => `<w:col w:w="${widths[i] || 0}" w:space="${gaps[i] || 0}"/>`).join(
          ''
        ) +
        '</w:cols>'
      : '/>') +
    (o[0x301a] ? `<w:vAlign w:val="${['top', 'center', 'both', 'bottom'][o[0x301a].u8(0)] || 'top'}"/>` : '') +
    (on(0x300a) ? '<w:titlePg/>' : '') +
    (on(0x3228) ? '<w:bidi/>' : '') +
    (on(0x322a) ? '<w:rtlGutter/>' : '') +
    '</w:sectPr>'
  )
}
