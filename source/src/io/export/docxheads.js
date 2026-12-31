// @ts-check
// הכותרות של כל המקטעים ב־Word. לכל צירוף שונה – הכותרות של החיבור, כותרות של מקטע, וכל אחת מהן בלי מספר העמוד – סדרה
// משלה של חלקי header ו־footer. בכל מקטע כתובות ההפניות לסדרה שלו (w:headerReference), ו"עמוד ראשון שונה" (w:titlePg)
import { placeNumber } from '../../doc/headerlooks.js'
import { sectionPage } from '../../doc/pagenumbers.js'
import { withBorderArt } from './docxborderart.js'
import { emptyHeader, imageRel, withWatermark } from './docxdecor.js'
import { wordHeadersFooters } from './docxhf.js'
import { clone } from '../../util.js'

const emptyPart = kind => (kind === 'header' ? emptyHeader() : emptyHeader().replace(/w:hdr/g, 'w:ftr'))

/** opening – המקטע הפותח, כשהעמוד הראשון שלו שונה בגלל המסגרת; bare – דף שער: בלי כותרות ומספר עמוד
 * @typedef {{ hf: any, hide: boolean, opening: boolean, bare: boolean, w: number | null, inner: number | null,
 *   outer: number | null, h?: number | null, top?: number | null, bottom?: number | null }} HeadSet */
/** הסדרה של כל מקטע, לפי הסדר שבו נקראים המקטעים: next(attrs) מחזיר מספר סדרה. מקטע ברוחב אחר מקבל סדרה משלו, כי
 * הטאבים של שלושת האזורים הם לפי הרוחב
 * @param {{ on: string } | null} [border] מסגרת מעוטרת, שמצוירת בכותרת: היא תלויה גם בגובה של הדף */
export function headerSets(border = null) {
  /** @type {HeadSet[]} */
  const sets = [
    {
      ...{ hf: null, hide: false, opening: !!border && border.on !== 'all', bare: false },
      ...{ w: null, inner: null, outer: null }
    }
  ]
  let hf = null
  const same = (a, b) => Object.keys({ ...a, ...b }).every(k => (a[k] ?? null) === (b[k] ?? null))
  /** @param {HeadSet} set */
  const numberOf = set => {
    const known = sets.findIndex(s => same(s, set))
    return known >= 0 ? known : sets.push(set) - 1
  }
  return {
    sets,
    /** @param {any} attrs מאפייני מעבר מקטע שפותח עמוד */
    next(attrs) {
      hf = attrs.hf || hf
      const { w = null, inner = null, outer = null, h = null, top = null, bottom = null } = attrs
      return numberOf({
        ...{ hf, hide: !!attrs.pnHide, opening: false, bare: false, w, inner, outer },
        ...(border ? { h, top, bottom } : {})
      })
    },
    /** אותה סדרה עם שינוי @param {number} index @param {Partial<HeadSet>} change */
    like: (index, change) => numberOf({ ...sets[index], ...change })
  }
}
/** בלי כותרות ובלי מספר @param {any} page */
const strip = page => {
  for (const k of ['hfZones', 'hdrOdd', 'hdrEven', 'hdrDiffOddEven', 'hdrFirst']) delete page[k]
  Object.assign(page, { header: false, pageNum: 'none' })
}

/** יש במסמך כותרת 1 שאפשר להביא לכותרת העמוד @param {any} doc */
export function hasChapter(doc) {
  let found = false
  doc.descendants(n => {
    if (n.type.name === 'heading' && n.attrs.level === 1 && n.textContent.trim()) found = true
    return !found
  })
  return found
}

/** @param {any} meta @param {any} textRun @param {HeadSet[]} sets @param {boolean} chapters יש במסמך כותרת 1 */
export function wordHeads(meta, textRun, sets, chapters) {
  const store = pictureStore()
  /** @type {any[][]} */
  const headParts = [],
    /** @type {Record<string, string>} */
    rels = {},
    /** @type {any[]} */
    pictures = []
  let marks = 0
  const pages = sets.map(({ hf, hide, opening, bare, ...size }) => {
    const page = clone(sectionPage(meta.layout.page, hf ? { hf } : null))
    for (const [k, v] of Object.entries(size)) if (v != null) page[k] = v
    if (hide) placeNumber(page, page.hfZones ? '' : 'none')
    if (bare) strip(page)
    return page
  })
  const built = pages.map((page, i) => {
    const one = { ...meta, layout: { ...meta.layout, page } }
    store.begin()
    const got = withWatermark(
      withBorderArt(wordHeadersFooters(one, textRun, store.add, chapters), one, sets[i], i),
      meta,
      marks
    )
    marks += got.headParts.filter(p => p[1] === 'header').length
    return { ...got, own: store.rels() }
  })
  // ההבדל בין זוגי לאי־זוגי הוא של המסמך כולו: סדרה שאין בה הבדל כותבת את אותה כותרת גם לעמוד הזוגי
  const even = built.some(b => b.even)
  // סוג שחסר בסדרה נלקח ב־Word מהמקטע הקודם. לכן מה שיש בסדרה אחרת נכתב גם כאן, ריק
  const all = new Map(built.flatMap(b => b.headParts.map(([file, kind, , type]) => [file, [kind, type]])))
  const out = built.map((b, i) => {
    const mine = b.headParts.slice()
    for (const [file, [kind, type]] of all)
      if ((type !== 'even' || b.even) && (type !== 'first' || b.firstDiff) && !mine.some(p => p[0] === file))
        mine.push([file, kind, emptyPart(kind), type])
    if (even && !b.even)
      for (const [file, kind, xml, type] of mine.slice())
        if (type === 'default') mine.push([file.replace('1.xml', '2.xml'), kind, xml, 'even'])
    const refs = mine.map(([file, kind, xml, type]) => {
      const from = file.replace('2.xml', type === 'even' && !b.even ? '1.xml' : '2.xml'),
        name = file.replace(/\d+/, n => String(+n + 3 * i))
      headParts.push([name, kind, xml, type])
      const links = (b.rels?.[from] || '') + (xml.includes('r:embed=') ? b.own : '')
      if (links) rels[name] = links
      return `<w:${kind}Reference w:type="${type}" r:id="rIdHF${headParts.length}"/>`
    })
    if (b.picture && !pictures.length) pictures.push(b.picture)
    return { refs: refs.join(''), first: b.firstDiff }
  })
  pictures.push(...store.pictures)
  return {
    headParts,
    even,
    rels,
    pictures,
    /** ההפניות של סדרה, ואם העמוד הראשון שלה שונה */
    sets: out
  }
}

// התמונות שבכותרות: כל תמונה נשמרת פעם אחת, ובכל חלק יש קשר לתמונות של הסדרה שלו
function pictureStore() {
  /** @type {{ src: string, name: string, ext: string, bytes: Uint8Array }[]} */
  const pictures = []
  let used = new Set()
  const ridOf = i => 'rIdHead' + (i + 1)
  return {
    pictures,
    begin: () => (used = new Set()),
    /** @param {string} src */
    add(src) {
      let i = pictures.findIndex(p => p.src === src)
      if (i < 0) {
        const [, type = '', data = ''] = /^data:image\/(\w+);base64,(.*)$/.exec(src) || [],
          ext = /jpe?g/.test(type) ? 'jpg' : type,
          bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
        i = pictures.push({ src, name: `header${pictures.length + 1}.${ext}`, ext, bytes }) - 1
      }
      used.add(i)
      return { rid: ridOf(i), id: 9000 + i }
    },
    rels: () => [...used].map(i => imageRel(ridOf(i), pictures[i].name)).join('')
  }
}
