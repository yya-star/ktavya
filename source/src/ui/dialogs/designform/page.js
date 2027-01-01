// @ts-check
// הלשונית "דף" של טופס העיצוב המשותף: השדות שלה מול meta.layout.page. כל שדה קורא וכותב ישירות בחיבור, ולכן פתיחה
// של הטופס לא כותבת דבר, ושינוי אחד נוגע רק בשדה שלו
import { PAGE_SIZES, sizeName } from '../../../doc/papersizes.js'
import { PAGE_FORMATS } from '../../../doc/pagenumbers.js'
import { customHeaders, zonesOn } from '../../../doc/headers.js'

const SIDES = { top: 1, bottom: 1, inner: 1, outer: 1 }
const HEAD_TEXTS = ['auto', 'book', 'title']
const HEADERS = [
  ['auto', 'הפרק הנוכחי'],
  ['book', 'שם החיבור בעמוד ימני, הפרק בשמאלי'],
  ['title', 'שם החיבור'],
  ['', 'בלי']
]
const PAGE_NUMS = [
  ['bottom-center', 'למטה במרכז'],
  ['bottom-outer', 'למטה בצד החיצוני'],
  ['bottom-inner', 'למטה בצד הפנימי'],
  ['top-center', 'למעלה במרכז'],
  ['top-outer', 'למעלה בכותרת'],
  ['', 'בלי']
]
const ZONED = 'נקבע בכותרת העליונה והתחתונה של החיבור'

/** @param {any} P layout.page */
const named = P => {
  const size = Object.hasOwn(PAGE_SIZES, P.size) ? PAGE_SIZES[P.size] : null
  return !!size && size[0] === P.w && size[1] === P.h
}
// טקסט קבוע שנכתב בכותרת הרצה, ואינו אחת מהאפשרויות
const ownText = P => !!P.headerText && !HEAD_TEXTS.includes(P.headerText)

/** הצד הקטן ביותר שמשאיר מקום לטקסט @param {any} P @param {'w' | 'h'} k */
const least = (P, k) =>
  Math.max(50, 11 + (k === 'w' ? (P.inner || 0) + (P.outer || 0) + (P.gutter || 0) : (P.top || 0) + (P.bottom || 0)))

/** @param {any} meta @param {(text: string) => void} say הודעה למשתמש */
export function pageTab(meta, say) {
  const page = () => meta.layout.page
  let own = false // נבחרה "מידה אחרת", והמידות עצמן עוד לא השתנו
  const write = {
    paper(x, { w, h }) {
      const P = page()
      own = x === 'own'
      if (!own) [w, h] = PAGE_SIZES[x]
      if (w !== P.w || h !== P.h || !own) Object.assign(P, { size: own ? sizeName(w, h) : x, w, h })
    },
    size(k, x) {
      const P = page()
      if (x < least(P, k)) return say('העמוד קטן מדי ביחס לשוליים.')
      P[k] = x
      P.size = sizeName(P.w, P.h)
      own = true
    },
    header(x) {
      const P = page()
      P.header = x !== ''
      if (HEAD_TEXTS.includes(x)) P.headerText = x
    }
  }
  return {
    get values() {
      const P = page()
      return {
        ...{ paper: own || !named(P) ? 'own' : P.size, w: P.w, h: P.h },
        ...{ margin: 0, top: P.top || 0, bottom: P.bottom || 0, inner: P.inner || 0, outer: P.outer || 0 },
        ...{ mirror: !!P.mirror, header: !P.header ? '' : ownText(P) ? 'own' : P.headerText || 'auto' },
        ...{ pageNum: P.pageNum || '', pageNumFmt: P.pageNumFmt || 'heb', firstDaf: P.firstDaf || 2, cover: '' }
      }
    },
    /** @returns {[number, number]} */
    paper: () => [page().w, page().h],
    /** @param {Record<string, any>} values */
    assign(values) {
      for (const [k, x] of Object.entries(values)) {
        if (k === 'paper') write.paper(x, { w: page().w, h: page().h })
        else if (k === 'header') write.header(x)
        else if ('paper' in values) continue
        else if (k === 'w' || k === 'h') write.size(k, x)
        else if (Object.hasOwn(SIDES, k) || ['mirror', 'pageNum', 'pageNumFmt', 'firstDaf'].includes(k)) page()[k] = x
      }
    },
    parts: {
      PAPERS: PAGE_SIZES,
      PAGE_NUMS,
      NUM_FORMS: Object.entries(PAGE_FORMATS).map(([k, f]) => [k, f.name]),
      get HEADERS() {
        return ownText(page()) ? [['own', page().headerText], ...HEADERS] : HEADERS
      },
      hidden: ['cover'],
      /** @param {string} k */
      locked: k =>
        (zonesOn(page()) && (k === 'header' || k === 'pageNum')) || (k === 'header' && customHeaders(page()))
          ? ZONED
          : ''
    }
  }
}
