// @ts-check
// חלק header או footer של Word → שלושת האזורים של רושם (doc/headerzones.js): מה שלפני הטאב הראשון, בין הטאבים ואחריהם.
// פסקה בלי טאבים – לפי היישור שלה; שורה של טבלה – תא לכל אזור; תיבת טקסט – באזור ריק של השורה שלה, ואם אין, בשורה נוספת.
// שדות מוכרים חוזרים להיות שדות, והשאר – הטקסט שלהם
import { ZONE_LINES, zoneToken } from '../../doc/headers.js'
import { attr, child, isOn, pictureData, word } from './parts.js'
import { EMU_PER_MM, R_NS } from '../ooxml.js'
import { fromWordColor } from '../../doc/colors.js'

/** @typedef {{ text: string, look: any, pics: { rid: string, w: number, h: number }[] }} Cell */
/** @returns {Cell} */
const cell = () => ({ text: '', look: null, pics: [] })

/** השדה של רושם להוראה של Word, או '' @param {string} instr */
function fieldToken(instr) {
  const [name = '', arg = ''] = instr.trim().split(/\s+/),
    type = name.toUpperCase()
  if (type === 'STYLEREF') {
    const level =
      /^"?(?:heading|כותרת)?\s*([12])"?$/i.exec(arg)?.[1] || (/^"?[12]/.exec(arg)?.[0] ?? '').replace('"', '')
    if (level === '1') return zoneToken(/MERGEFORMAT/i.test(instr) ? 'chapter' : 'h1')
    return level === '2' ? zoneToken('h2') : ''
  }
  if (/^(DATE|CREATEDATE|SAVEDATE|PRINTDATE)$/.test(type)) return zoneToken(/\\h(\s|$)/i.test(instr) ? 'hdate' : 'date')
  /** @type {Record<string, string>} */
  const kinds = {
    ...{ PAGE: 'page', NUMPAGES: 'pages', TITLE: 'title', AUTHOR: 'author', FILENAME: 'file', TIME: 'time' }
  }
  return zoneToken(kinds[type] || '')
}

/** התמונות של ריצה @param {Element} run */
function picturesOf(run) {
  return [...run.getElementsByTagName('*')].flatMap(e => {
    if (e.localName !== 'inline' && e.localName !== 'anchor') return []
    const kids = [...e.getElementsByTagName('*')],
      rid = kids.find(k => k.localName === 'blip')?.getAttributeNS(R_NS, 'embed'),
      extent = [...e.children].find(k => k.localName === 'extent'),
      name = [...e.children].find(k => k.localName === 'docPr')?.getAttribute('name') || ''
    if (!rid || /watermark|סימן מים/i.test(name)) return []
    const [w, h] = ['cx', 'cy'].map(k => Math.round((+(extent?.getAttribute(k) || 0) / EMU_PER_MM) * 10) / 10)
    return w && h ? [{ rid, w, h }] : []
  })
}
/** @param {Element | undefined} props w:rPr */
function lookOf(props) {
  const size = +(attr(child(props, 'szCs'), 'val') || attr(child(props, 'sz'), 'val') || 0) / 2,
    color = attr(child(props, 'color'), 'val') || ''
  return {
    ...(isOn(child(props, 'bCs')) || isOn(child(props, 'b')) ? { b: true } : {}),
    ...(isOn(child(props, 'iCs')) || isOn(child(props, 'i')) ? { i: true } : {}),
    ...(size ? { size } : {}),
    ...(fromWordColor(color) ? { color: fromWordColor(color) } : {})
  }
}

/** הקטעים של פסקה, מופרדים בטאבים @param {Element} p @returns {Cell[]} */
function segments(p) {
  const out = [cell()]
  /** @type {{ instr: string, result: boolean, token: string }[]} */
  const fields = []
  const add = (text, run) => {
    const now = /** @type {Cell} */ (out.at(-1))
    now.text += text
    if (text.trim() && !now.look) now.look = lookOf(child(run, 'rPr'))
  }
  const visitRun = run => {
    for (const c of run.children) {
      const open = fields.at(-1)
      if (word(c, 'fldChar')) {
        const type = attr(c, 'fldCharType')
        if (type === 'begin') fields.push({ instr: '', result: false, token: '' })
        else if (type === 'separate' && open) {
          open.token = fieldToken(open.instr)
          open.result = true
          if (open.token) add(open.token, run)
        } else if (type === 'end') {
          const done = fields.pop()
          if (done && !done.result && fieldToken(done.instr)) add(fieldToken(done.instr), run)
        }
      } else if (word(c, 'instrText') && open) open.instr += c.textContent
      // תוצאה של שדה מוכר מוחלפת בשדה עצמו
      else if (fields.some(f => !f.result || f.token)) continue
      else if (word(c, 't')) add(c.textContent || '', run)
      else if (word(c, 'tab') || word(c, 'ptab')) out.push(cell())
      else if (word(c, 'br')) add('\n', run)
      else if (c.localName === 'drawing' || c.localName === 'AlternateContent')
        /** @type {Cell} */ (out.at(-1)).pics.push(...picturesOf(c.localName === 'drawing' ? c : c.children[0] || c))
    }
  }
  const visit = node => {
    for (const c of node.children) {
      if (word(c, 'r')) visitRun(c)
      else if (word(c, 'fldSimple')) {
        const token = fieldToken(attr(c, 'instr') || '')
        if (token) add(token, child(c, 'r'))
        else visit(c)
      } else if (!word(c, 'del') && !word(c, 'pPr')) visit(c)
    }
  }
  visit(p)
  return out
}

/** הפסקאות של תיבות הטקסט שבפסקה. לכל תיבה יש ב־Word גם עותק לגרסאות ישנות, והוא לא נקרא
 * @param {Element} node @returns {Element[]} */
const boxParagraphs = node =>
  [...node.children].flatMap(c =>
    c.localName === 'Fallback'
      ? []
      : word(c, 'txbxContent')
        ? [...c.getElementsByTagName('*')].filter(e => word(e, 'p'))
        : boxParagraphs(c)
  )
const filled = c => !!(c.text.trim() || c.pics.length)
/** @param {Element} p @returns {{ cells: Cell[], rule: boolean }[]} השורה של הפסקה, ושורות לתיבות שלא נכנסו בה */
function withBoxes(p) {
  const line = paragraphZones(p),
    more = []
  for (const box of boxParagraphs(p).map(paragraphZones))
    if (box.cells.every((c, i) => !filled(c) || !filled(line.cells[i])))
      line.cells = line.cells.map((c, i) => (filled(box.cells[i]) ? box.cells[i] : c))
    else more.push(box)
  return [line, ...more]
}

/** @param {Element} p @returns {{ cells: Cell[], rule: boolean }} */
function paragraphZones(p) {
  const props = child(p, 'pPr'),
    bidi = isOn(child(props, 'bidi')),
    jc = attr(child(props, 'jc'), 'val') || 'start',
    parts = segments(p),
    cells = [cell(), cell(), cell()],
    // המקום של הקטע הראשון, בסדר הקריאה: תחילת השורה, האמצע או הסוף
    first = jc === 'center' ? 1 : /^(end|right)$/.test(jc) ? 2 : 0
  // בלי טאבים עד הסוף: כותרת שנגמרת אחרי הטאב הראשון היא במרכז
  parts.forEach((part, i) => {
    const at = Math.min(2, first + i),
      to = cells[bidi ? at : 2 - at]
    if (to.text.trim() && part.text.trim()) to.text += ' '
    to.text += part.text
    to.look ||= part.look
    to.pics.push(...part.pics)
  })
  return { cells, rule: !!child(child(props, 'pBdr'), 'bottom') && isOn(child(child(props, 'pBdr'), 'bottom')) }
}

/** @param {Element} row w:tr, הסדר לפי כיוון הטבלה @param {boolean} rtl */
function rowZones(row, rtl) {
  const boxes = [...row.children].filter(c => word(c, 'tc')),
    last = boxes.length - 1,
    // יותר משלושה תאים: הראשון והאחרון בצדדים, וכל השאר במרכז
    place = i => (!last ? 1 : i === 0 ? 0 : i === last ? 2 : 1),
    cells = [cell(), cell(), cell()]
  boxes.forEach((box, i) => {
    const to = cells[rtl ? place(i) : 2 - place(i)]
    let beside = i > 1 && i < last
    for (const p of [...box.children].filter(c => word(c, 'p')))
      for (const part of [...segments(p), ...boxParagraphs(p).flatMap(segments)]) {
        if (to.text && part.text.trim()) to.text += beside ? ' ' : '\n'
        if (part.text.trim()) beside = false
        to.text += part.text
        to.look ||= part.look
        to.pics.push(...part.pics)
      }
  })
  return { cells, rule: false }
}

/** קורא חלק שלם. bytes – קובץ תמונה לפי הקשר שלו בחלק
 * @param {Element} root w:hdr או w:ftr @param {(rid: string) => Promise<{ bytes: Uint8Array, path: string } | null>} bytes
 * @param {() => void} [missing] נקראת כשתמונה, או חלק ממנה, לא תוצג
 * @param {() => void} [cut] נקראת כשיש בחלק שורות או תמונות שאין להן מקום
 * @returns {Promise<{ zones: string[], looks: any[], pics: any[], rule: boolean }>} */
export async function readZones(root, bytes, missing, cut) {
  /** @type {{ cells: Cell[], rule: boolean }[]} */
  const lines = []
  const walk = node => {
    for (const c of node.children) {
      if (word(c, 'p')) lines.push(...withBoxes(c))
      else if (word(c, 'tbl')) {
        const rtl = isOn(child(child(c, 'tblPr'), 'bidiVisual'))
        for (const row of [...c.children].filter(r => word(r, 'tr'))) lines.push(rowZones(row, rtl))
      } else if (word(c, 'sdt') || word(c, 'sdtContent')) walk(c)
    }
  }
  walk(root)
  const used = lines.filter(l => l.cells.some(filled)),
    full = used.slice(0, ZONE_LINES)
  if (used.length > ZONE_LINES) cut?.()
  const at = i => full.map(l => l.cells[i])
  const pics = await Promise.all(
    [0, 1, 2].map(async i => {
      const [pic, another] = at(i).flatMap(c => c.pics),
        file = pic && (await bytes(pic.rid)),
        src = file && (await pictureData(file.bytes, file.path, missing))
      if (file && !src) missing?.()
      if (another) cut?.()
      return src && /^data:image\/(png|jpe?g|gif);/.test(src) ? { src, w: pic.w, h: pic.h } : null
    })
  )
  return {
    zones: [0, 1, 2].map(i =>
      at(i)
        .map(c => c.text.replace(/[ \t]+/g, ' ').trim())
        .join('\n')
        .replace(/\n+$/, '')
    ),
    looks: [0, 1, 2].map(i => at(i).find(c => c.look)?.look || {}),
    pics,
    rule: full.some(l => l.rule)
  }
}
