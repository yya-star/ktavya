// @ts-check
// ציור הכותרות בשלושה אזורים (doc/headerzones.js). אותם אלמנטים בעמודי הספר, בכל המנועים, ובדפי הכתיבה
import { hfFontStyle, tallZones, threeOf, zoneKey, zoneKinds, zoneLook, zonePic } from '../doc/headers.js'
import { bookFoot, bookHead } from '../doc/hfedges.js'
import { sectionPage } from '../doc/pagenumbers.js'
import { ownPage } from '../doc/sections.js'
import { MM } from '../util.js'

/** @typedef {import('../doc/headerzones.js').Part} Part @typedef {import('../doc/headerzones.js').Kind} Kind */
const make = (tag, cls, text = '') => {
  const e = document.createElement(tag)
  e.className = cls
  if (text) e.textContent = text
  return e
}

/** שלושת האזורים של שורה, כשהשדות כבר מולאו
 * @param {string[]} filled @param {any} P @param {Part} part @param {Kind} kind */
export function zoneSpans(filled, P, part, kind) {
  return filled.map((text, i) => {
    const key = zoneKey(part, kind, i),
      look = zoneLook(P.hfZones, key),
      pic = zonePic(P.hfZones, key),
      lines = text.split('\n'),
      cell = make('span', 'hfz hfz' + i, lines.length > 1 ? '' : text)
    if (lines.length > 1) cell.append(...lines.map(t => make('span', 'hfz-line', t || '\u00a0')))
    if (look) {
      if (look.b) cell.style.fontWeight = '700'
      if (look.i) cell.style.fontStyle = 'italic'
      if (look.size) cell.style.fontSize = look.size + 'pt'
      if (look.color) cell.style.color = look.color
    }
    if (pic) {
      const img = /** @type {HTMLImageElement} */ (make('img', 'hfz-pic'))
      Object.assign(img, { src: pic.src, alt: '' })
      // הרוחב והגובה קבועים מראש, כדי שהמדידה לא תחכה לתמונה
      Object.assign(img.style, { width: pic.w + 'mm', height: pic.h + 'mm' })
      cell.prepend(img)
      cell.classList.add('has-pic')
    }
    return cell
  })
}

/** העיצוב והתמונות של שורה, להשוואה עם מה שכבר מצויר @param {any} P @param {Part} part @param {Kind | null} kind */
export function zoneSig(P, part, kind) {
  if (!kind || !(P.hfZones?.looks || P.hfZones?.pics)) return ''
  return JSON.stringify(
    [0, 1, 2].map(i => {
      const pic = zonePic(P.hfZones, zoneKey(part, kind, i))
      return [zoneLook(P.hfZones, zoneKey(part, kind, i)), pic && [pic.w, pic.h, pic.src.length, pic.src.slice(-60)]]
    })
  )
}

/** הגובה במ״מ של השורה הגבוהה מבין כל הכותרות, או 0 כשאין. נמדד בתוך host, עם אותן מחלקות כמו בעמוד
 * @param {HTMLElement} host @param {any[]} pages הגדרות העמוד של החיבור ושל המקטעים @param {Part} part @param {string} cls
 * @param {number} width רוחב הטקסט בפיקסלים @param {number} [scale] הזום של host */
export function zonesHeight(host, pages, part, cls, width, scale = 1) {
  const rows = pages.flatMap(P =>
    P.hfZones
      ? zoneKinds(P).map(kind => {
          const row = make('div', cls),
            z = threeOf(P.hfZones, part, kind)
          Object.assign(row.style, hfFontStyle(P), { position: 'absolute', visibility: 'hidden', width: width + 'px' })
          row.append(
            ...zoneSpans(
              z.map(t => t.replace(/[^\n]+/g, 'א')),
              P,
              part,
              kind
            )
          )
          return row
        })
      : []
  )
  host.append(...rows)
  const heights = rows.map(row => row.getBoundingClientRect().height / scale / MM)
  for (const row of rows) row.remove()
  return Math.max(0, ...heights)
}

/** הגדרות העמוד של החיבור ושל כל מקטע שיש לו כותרות משלו @param {import('prosemirror-model').Node} doc @param {any} meta */
export const headPages = (doc, meta) => [
  meta.layout.page,
  ...doc.children.flatMap(n =>
    n.type.name === 'section_break' && n.attrs.hf ? [sectionPage(meta.layout.page, n.attrs)] : []
  )
]

const GAP = 1 // מ״מ בין הכותרת לטקסט
/** בעימוד הספר הכותרת עומדת בתוך השוליים. כשיש בה תמונה או כמה שורות והיא גבוהה מהם – השוליים גדלים, כמו ב־Word
 * @param {import('prosemirror-model').Node} doc @param {any} meta @param {HTMLElement} host */
export function withHeadRoom(doc, meta, host) {
  const pages = headPages(doc, meta),
    P = meta.layout.page
  if (!pages.some(tallZones) && !P.edgesOwn) return meta
  const page = make('div', 'page pv'),
    // כותרת רגילה: שורה אחת
    line = ((P.hfSize > 0 ? P.hfSize : 10) * 1.35 * 25.4) / 72 + 0.7,
    // מקטע עם שוליים משלו: לפי הצר שבהם
    margins = doc.children.filter(n => n.type.name === 'section_break' && ownPage(n.attrs)).map(n => n.attrs),
    width = (P.w - P.inner - P.outer - (P.gutter || 0)) * MM
  host.append(page)
  const top = P.hfZones ? zonesHeight(page, pages, 'top', 'phead hfzones rule', width) : line,
    bottom = P.hfZones ? zonesHeight(page, pages, 'bottom', 'pnum hfzones', width) : line,
    head = Math.max(0.5, bookHead(P)),
    foot = bookFoot(P)
  page.remove()
  const need = {
    top: P.header && top ? head + top + GAP : 0,
    bottom: P.pageNum && P.pageNum !== 'none' && bottom ? foot + bottom + GAP : 0
  }
  if (need.top <= P.top && need.bottom <= P.bottom && !margins.length) return meta
  const layout = { ...meta.layout },
    round = v => Math.round(v * 100) / 100
  layout.page = {
    ...{ ...P, edgesOwn: true, headerEdge: head, footerEdge: foot },
    ...{ top: round(Math.max(P.top, need.top)), bottom: round(Math.max(P.bottom, need.bottom)) },
    room: { top: round(need.top), bottom: round(need.bottom) }
  }
  return { ...meta, layout }
}
