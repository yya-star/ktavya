// @ts-check
// מסגרת מעוטרת של העמודים ב־Word: ל־w:pgBorders אין עיטורים כאלה, ולכן היא ציור מאחורי הטקסט שמעוגן בכותרת העליונה,
// וחוזר בכל עמוד שהכותרת שלו מופיעה בו
import { hfEdges } from '../../doc/hfedges.js'
import { decorOf, isOrnament } from '../../doc/pagedecor.js'
import { borderRect } from '../../layout/decor/border.js'
import { ornamentShapes } from '../../ornaments/compose.js'
import { ornament } from '../../ornaments/registry.js'
import { MM } from '../../util.js'
import { intoHeaders } from './docxdecor.js'
import { artBehind } from './docxshapes.js'

/** המסגרת המעוטרת של החיבור, או null @param {any} meta */
export const ornateBorder = meta => {
  const { border } = decorOf(meta)
  return border && isOrnament(border.style) ? border : null
}

/** מוסיף את המסגרת לכותרות של סדרה אחת (docxheads.js)
 * @param {any} built הכותרות @param {any} meta עם הגדרות העמוד של הסדרה
 * @param {{ opening?: boolean, bare?: boolean }} set opening – המקטע הפותח; bare – דף שער, בלי כותרות
 * @param {number} index */
export function withBorderArt(built, meta, { opening = false, bare = false }, index) {
  const b = ornateBorder(meta),
    frame = ornament(b?.style)
  if (!b || !frame) return built
  // מסגרת רק בעמוד הראשון של החיבור, או בכולם חוץ ממנו: הראשון מקבל כותרת משלו עם אותו תוכן
  const apart = opening && b.on !== 'all',
    base = apart && !built.firstDiff ? withFirst(built) : built,
    drawn = type => b.on === 'all' || (apart && type === 'first' ? b.on === 'first' : b.on === 'notFirst')
  if (!['default', 'even', 'first'].some(drawn)) return base
  const P = meta.layout.page,
    edges = hfEdges(P),
    num = P.pageNum || '',
    shown = part => !bare && !!(P.hfZones || (part === 'top' && P.header) || num.startsWith(part)),
    box = {
      ...{ w: P.w, h: P.h, top: P.top, bottom: P.bottom },
      ...(P.mirror ? { right: P.outer, left: P.inner } : { right: P.inner, left: P.outer }),
      headTop: shown('top') ? Math.min(P.top, edges.head) : P.top,
      footBottom: shown('bottom') ? Math.min(P.bottom, edges.foot) : P.bottom
    },
    px = /** @type {any} */ (Object.fromEntries(Object.entries(box).map(([k, v]) => [k, v * MM]))),
    [x, y, w, h] = (({ x, y, w, h }) => [x, y, w, h])(borderRect(b, px)).map(v => v / MM),
    shapes = ornamentShapes(frame, { x: 0, y: 0, w, h }, b.width * (25.4 / 72)),
    // מהטקסט: ביחס לשוליים, שמתחלפים בעמודים זוגיים
    byText = b.from === 'text' && !bare
  if (!(w > 5 && h > 5)) return base
  return intoHeaders(base, (type, i) =>
    drawn(type)
      ? artBehind(
          { shapes, w, h, id: 60000 + (index * 3 + i) * 40, name: 'גבול ' + (index * 3 + i + 1), color: b.color },
          { x: byText ? x - box.left : x, y, fromH: byText ? 'margin' : 'page' }
        )
      : ''
  )
}

/** "עמוד ראשון שונה" עם אותן כותרות */
function withFirst(built) {
  const parts = built.headParts.flatMap(part =>
    part[3] === 'default' ? [part, [part[0].replace('1.xml', '3.xml'), part[1], part[2], 'first']] : [part]
  )
  return { ...built, firstDiff: true, headParts: parts, copied: true }
}
