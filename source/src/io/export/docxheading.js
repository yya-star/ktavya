// @ts-check
// כותרת מעוטרת ואות פתיחה במסגרת ב־Word. הפסקה נשארת כותרת אמיתית עם הטקסט שלה בלבד: מה שיש לו מקבילה (קו תחתון, פס
// צד, רקע, מסגרת כפולה) נכתב כגבול והצללה, וכל השאר – ציור מאחורי הטקסט שמעוגן לראש הפסקה (כולל הרווח שלפניה). המקום שהעיטור תופס
// נכתב כמקום ריק מעל השורה, כרווח וכהזחה, וריווח השורות מדויק, כדי שהטקסט יעמוד בתוך הציור. מה שנכתב ומה שהיה נשמרים ברמז, והקריאה
// (io/docx/headinglook.js) מחזירה את הכותרת כמו שהייתה
import { formatEdges } from '../../doc/paraborders.js'
import { HEADING_LH } from '../../doc/docstyles.js'
import { CAP_BOX, capInk, capUnit, headInk } from '../../ornaments/looks.js'
import { capLook } from '../../ornaments/data/caps.js'
import { headLook } from '../../ornaments/data/heads.js'
import { OLD_HEADS } from '../../ornaments/data/oldheads.js'
import { readPath } from '../../ornaments/path.js'
import { flexShapes } from '../../ornaments/flex.js'
import { inks } from '../../ornaments/svg.js'
import { frameXml } from './docxframe.js'
import { artBehind, artSpace } from './docxshapes.js'

const MM = 25.4 / 72 // מ״מ בנקודה
const SLACK = 1.03 // הטקסט ב־Word יכול לצאת רחב במעט מהמדידה כאן
/** צורות שנכתבות בגבולות של Word: אילו צדדים, מה רוחב המסגרת לעומת הטקסט (hug), והריווח מהקו בחלקי em */
const NATIVE = {
  frame: { sides: ['top', 'left', 'bottom', 'right'], line: 'double', hug: 1.1, gap: 0.25 },
  bracket: { sides: ['left', 'right'], line: 'double', hug: 0.9 },
  underline: { sides: ['bottom'], line: 'double', gap: 0.15 },
  side: { sides: ['right'], line: 'single', width: 3.75, start: true, ink: '#8a5a1c' }
}
const BAND = '#f3ede6'
/** הגבול וההצללה של כל מסגרת לאות (ornaments/data/caps.js)
 * @type {Record<string, { line?: string, bottom?: string, width?: number, shade?: 'main' | 'tint', sides?: string[] }>} */
const CAPS = {
  box: { line: 'double' },
  solid: { shade: 'main' },
  leaves: { line: 'single', shade: 'tint' },
  steps: { line: 'thickThinSmallGap', bottom: 'thinThickSmallGap', width: 2.25 },
  vine: { line: 'single', width: 0.5, shade: 'tint' },
  flourish: { line: 'single', width: 0.5 },
  rules: { line: 'thickThinSmallGap', bottom: 'thinThickSmallGap', width: 2.25, sides: ['top', 'bottom'] },
  beads: { line: 'triple', width: 0.5 }
}

/** @param {{ meta: any, measure: (text: string, font: string, size: number, bold?: boolean) => number }} tools */
export function lookWriter({ meta, measure }) {
  let count = 0
  /** השורות שהטקסט נשבר אליהן, לפי מילים @returns {{ lines: number, wide: number }} wide – הרחבה שבהן, במ״מ */
  function wrap(n, before, st, size, room) {
    let lines = 1,
      x = 0,
      wide = 0,
      word = 0,
      gap = 0
    const flush = () => {
      if (!word) return
      const over = x && x + gap + word > room
      if (over) lines++
      x = x && !over ? x + gap + word : word
      wide = Math.max(wide, x)
      word = gap = 0
    }
    const add = (text, pt, font, bold) => {
      for (const part of text.match(/\S+|\s+/g) || []) {
        const w = measure(part, font, pt, bold) * MM * SLACK
        if (/\S/.test(part)) word += w
        else {
          flush()
          gap += w
        }
      }
    }
    const strong = st.bold !== false
    add(before, size, st.font, strong)
    n.forEach(c => {
      const mark = name => c.marks.find(m => m.type.name === name)
      if (c.isText)
        add(c.text, mark('size')?.attrs.pt || size, mark('font')?.attrs.family || st.font, strong || !!mark('bold'))
      else if (c.type.name === 'hard_break') {
        flush()
        lines++
        x = 0
      }
    })
    flush()
    return { lines, wide }
  }

  /** @param {import('prosemirror-model').Node} n @param {{ pre: string, room: number, drop?: number }} at pre – המספר,
   * room – רוחב הטור במ״מ, drop – ירידה מראש העמוד בנקודות
   * @returns {{ node: any, art: string, before?: number, look?: any, first?: number, hint: any } | null} */
  function heading(n, { pre, room, drop = 0 }) {
    const st = meta.styles.heading[n.attrs.level] || {},
      deco = n.attrs.deco || st.deco,
      a = n.attrs,
      made = headLook(deco) || OLD_HEADS[deco],
      native = NATIVE[deco]
    if (!deco || st.word) return null
    const size = a.size || st.size || 14,
      base = (made && headLook(deco) ? st.size : size) || 14,
      em = base * MM,
      /** @type {Record<string, any>} */
      set = {}
    const hint = {
      deco: a.deco || null,
      was: {},
      put: {},
      ...(deco === 'spaced' ? { track: Math.round(size * 0.3 * 20) / 20 } : {})
    }
    /** @param {Record<string, any>} attrs */
    const write = attrs => {
      Object.assign(set, attrs)
      Object.assign(hint.put, attrs)
      for (const k of Object.keys(attrs)) hint.was[k] = a[k] ?? null
    }
    const done = (more = {}) => ({ node: n.type.create({ ...a, ...set }, n.content, n.marks), art: '', hint, ...more })
    const inEm = mm => mm / (size * MM)

    // כותרת פשוטה בחיבור שהסגנון שלו מעוטר: אין מה לצייר, ובקריאה היא נשארת פשוטה
    if (deco === 'plain') return a.deco && (st.deco || 'plain') !== 'plain' ? done() : null
    if (deco === 'spaced') return done({ look: { ...st, track: 300 } })
    if (deco === 'drop') return done({ first: size * 1.7 })
    if (deco === 'band') {
      write({ shade: BAND, border: null, borderColor: null })
      return done()
    }
    if (native) {
      const { sides, line, width = 0.75, gap = 0, hug = 0, start = false, ink } = native,
        color = (st.color && headInk(st)) || ink || '#444444',
        edge = side => ({
          style: line,
          width,
          color,
          space: Math.min(31, (side === 'left' || side === 'right' ? hug || 0.3 : gap) * size)
        })
      write({ edges: formatEdges(Object.fromEntries(sides.map(s => [s, edge(s)]))), border: null, borderColor: null })
      if (start) write({ align: 'right' })
      if (hug) {
        const pad = hug * em,
          { lines, wide } = wrap(n, pre, st, size, room - 2 * pad),
          side = lines > 1 ? pad : Math.max(pad, (room - wide) / 2 - 0.5)
        write({ indent: inEm(side), indentEnd: inEm(side), align: 'center' })
      }
      return done()
    }
    if (!made) return null

    const { parts, pad } = made,
      least = /** @type {any} */ (made).least || 0,
      share = /** @type {any} */ (made).share || 0,
      [top, side, bottom] = pad.map(v => (v * em) / 100),
      { lines, wide } = wrap(n, pre, st, size, room - 2 * side),
      line = a.lineExact || size * (a.lineHeight || st.lh || HEADING_LH),
      w = lines > 1 ? room : Math.min(room, Math.max(wide + 2 * side, (least * em) / 100, share * room)),
      h = lines * line * MM + top + bottom,
      shapes =
        deco === 'arch'
          ? [
              {
                path: readPath(`M0 ${em * 0.6}A${w / 2} ${em * 0.6} 0 0 1 ${w} ${em * 0.6}`),
                fill: false,
                w: 0.5,
                tone: /** @type {const} */ ('main'),
                round: false
              }
            ]
          : flexShapes(parts, { w, h }, em / 100),
      above = drop || (a.spaceBefore ?? st.spaceBefore ?? 0),
      below = a.spaceAfter ?? st.spaceAfter ?? 6
    write({
      ...{ lineExact: Math.round(line * 20) / 20, spaceBefore: above, spaceAfter: below + bottom / MM },
      ...{ indent: inEm(side), indentEnd: inEm(side), align: 'center' }
    })
    const id = 40000 + ++count * 40,
      name = 'כותרת ' + count,
      space = top > 0.3 ? artSpace({ w: room, h: top - 0.2, id: id + 38, name }, above * MM + 0.1) : ''
    const art = artBehind(
      { shapes, w, h, id, name, color: headInk(st) },
      { x: (room - w) / 2, y: above * MM, fromH: 'column', fromV: 'paragraph' }
    )
    return done({ art: art + space, before: above })
  }

  /** אות פתיחה במסגרת: תיבה של Word (w:framePr) עם גבול והצללה שקרובים למראה. ציור שמעוגן ליד תיבה כזאת זז ממנה
   * @param {string} letter @param {{ look: string, lines: number, size: number, font: string, lh: number, ltr: boolean }} at
   * @returns {{ props: string, size: number, color?: string } | null} */
  function cap(letter, { look: id, lines, size, font, lh, ltr }) {
    const look = capLook(id),
      native = CAPS[id]
    if (!look || !native) return null
    const h = (lines * lh - CAP_BOX.less) * size,
      pt = Math.round(CAP_BOX.letter * h * 2) / 2,
      side = (look.side * size * capUnit(lines)) / 100,
      ink = inks({ color: capInk(meta) }),
      { line = '', bottom = line, width = 0.75, shade, sides = ['top', 'left', 'bottom', 'right'] } = native,
      edge = name => ({ style: name === 'bottom' ? bottom : line, width, color: ink.main, space: 0 }),
      edges = line ? formatEdges(Object.fromEntries(sides.map(s => [s, edge(s)]))) : null
    return {
      // לא w:dropCap: LibreOffice קובע אז את גודל האות בעצמו, עד שהיא יוצאת מהמסגרת. בקריאה האות מזוהה לפי הסימנייה
      props:
        `<w:framePr w:w="${Math.round((measure(letter, font, pt, true) + 2 * side) * 20)}" w:h="${Math.round(lines * lh * size * 20) - 20}" w:hRule="exact" w:hSpace="${Math.round(0.3 * size * 20)}" ` +
        `w:wrap="around" w:vAnchor="text" w:hAnchor="text" w:xAlign="${ltr ? 'left' : 'right'}" w:y="1"/>` +
        frameXml({ edges, shade: shade && ink[shade] }, null) +
        `<w:bidi/><w:spacing w:before="0" w:after="0" w:line="${Math.round(h * 20)}" w:lineRule="exact"/><w:jc w:val="center"/>`,
      size: pt,
      ...(look.white ? { color: 'FFFFFF' } : {})
    }
  }
  return { heading, cap }
}
