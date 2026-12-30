// @ts-check
// הכותרות של כל המקטעים ב־Word. לכל צירוף שונה – הכותרות של החיבור, כותרות של מקטע, וכל אחת מהן בלי מספר העמוד – סדרה
// משלה של חלקי header ו־footer. בכל מקטע כתובות ההפניות לסדרה שלו (w:headerReference), ו"עמוד ראשון שונה" (w:titlePg)
import { placeNumber } from '../../doc/headerlooks.js'
import { sectionPage } from '../../doc/pagenumbers.js'
import { emptyHeader, imageRel, withWatermark } from './docxdecor.js'
import { wordHeadersFooters } from './docxhf.js'
import { clone } from '../../util.js'

const emptyPart = kind => (kind === 'header' ? emptyHeader() : emptyHeader().replace(/w:hdr/g, 'w:ftr'))

/** @typedef {{ hf: any, hide: boolean, w: number | null, inner: number | null, outer: number | null }} HeadSet */
/** הסדרה של כל מקטע, לפי הסדר שבו נקראים המקטעים: next(attrs) מחזיר מספר סדרה. מקטע ברוחב אחר מקבל סדרה משלו, כי
 * הטאבים של שלושת האזורים הם לפי הרוחב */
export function headerSets() {
  /** @type {HeadSet[]} */
  const sets = [{ hf: null, hide: false, w: null, inner: null, outer: null }]
  let hf = null
  return {
    sets,
    /** @param {any} attrs מאפייני מעבר מקטע שפותח עמוד */
    next(attrs) {
      hf = attrs.hf || hf
      const { w = null, inner = null, outer = null } = attrs,
        set = { hf, hide: !!attrs.pnHide, w, inner, outer },
        known = sets.findIndex(s => Object.entries(set).every(([k, v]) => s[k] === v))
      return known >= 0 ? known : sets.push(set) - 1
    }
  }
}

/** @param {any} meta @param {any} textRun @param {HeadSet[]} sets @param {boolean} titled המסמך נפתח בדף שער */
export function wordHeads(meta, textRun, sets, titled) {
  const store = pictureStore()
  /** @type {any[][]} */
  const headParts = [],
    /** @type {Record<string, string>} */
    rels = {},
    /** @type {any[]} */
    pictures = []
  let marks = 0
  const pages = sets.map(({ hf, hide, ...size }) => {
    const page = clone(sectionPage(meta.layout.page, hf ? { hf } : null))
    for (const [k, v] of Object.entries(size)) if (v != null) page[k] = v
    if (hide) placeNumber(page, page.hfZones ? '' : 'none')
    return page
  })
  const built = pages.map((page, i) => {
    const one = { ...meta, layout: { ...meta.layout, page } }
    store.begin()
    const got = withWatermark(wordHeadersFooters(one, textRun, store.add), meta, titled && !i, marks)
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
