// @ts-check
// הלשונית "טקסט" של טופס העיצוב המשותף: סגנון הגוף (bodyStyle) והטורים של העימוד (layout.body).
// הצפיפות והטורים הם הפעולות הקיימות, שמשנות גם את ההערות; כל שאר השדות נוגעים רק בעצמם
import { bodyStyle } from '../../../doc/bodylook.js'
import { BOOK_SPACING, applyBookSpacing, bookSpacingOf, setBottomColumns } from '../../../doc/model.js'
import { PARA_NUM_FORMATS } from '../../../util.js'
import { bookAlignDefault, bookAlignOn } from '../../pages/bookalign.js'
import { plBasic, plPrintPages } from '../../pages/printlayout.js'

/** שדה בטופס ← שדה בסגנון הגוף @type {Record<string, string>} */
const STYLE = { font: 'font', size: 'size', lh: 'lh', gap: 'spaceAfter' }
/** שדה בטופס ← שדה ב־layout.body @type {Record<string, string>} */
const BODY = { colRule: 'colRule', alignCols: 'alignCols', headIn: 'headInCols' }

/** @param {any} meta */
export function textTab(meta) {
  const style = () => bodyStyle(meta),
    body = () => meta.layout.body,
    // בפריסת הדפסה הדף רגיל, גם כששמורה בחיבור תבנית אחרת, ו"שורה אחרונה במרכז" נשמרת לה לחוד
    plain = () => plPrintPages(meta) || plBasic(meta),
    template = () => (plain() ? 'regular' : meta.layout.template)
  /** @type {Record<string, (x: any) => void>} */
  const write = {
    spacing: id => applyBookSpacing(meta, id),
    paraNum(x) {
      if (x) style().num = x
      else delete style().num
    },
    cols(n) {
      const was = body().columns || 1
      body().columns = n
      if (meta.settings.colsFollowBody !== false && n > 1 !== was > 1) setBottomColumns(meta, n > 1 ? 2 : 1)
    },
    lastCenter(x) {
      if (plain()) meta.settings.basicLast = x
      else body().lastCenter = x
    }
  }
  return {
    get values() {
      const S = style(),
        B = body()
      return {
        ...{ template: template(), font: S.font || '', size: S.size, lh: S.lh, gap: S.spaceAfter || 0 },
        ...{ spacing: bookSpacingOf(meta), paraNum: S.num && S.num !== 'none' ? S.num : '', cols: B.columns || 1 },
        ...{ lastCenter: !!(plain() ? meta.settings.basicLast : B.lastCenter), colRule: !!B.colRule },
        ...{ alignCols: B.alignCols ?? bookAlignDefault, headIn: !!B.headInCols, colGrid: false, shrink: false }
      }
    },
    /** @param {Record<string, any>} values */
    assign(values) {
      for (const [k, x] of Object.entries(values)) {
        if (Object.hasOwn(write, k)) write[k](x)
        else if (Object.hasOwn(STYLE, k)) style()[STYLE[k]] = x
        else if (Object.hasOwn(BODY, k)) body()[BODY[k]] = x
      }
    },
    get parts() {
      return {
        textHint: 'הגופן, הגודל והרווחים הם של הסגנון "גוף". סגנון אחר משנים בסגנונות.',
        SPACING: Object.fromEntries(Object.entries(BOOK_SPACING).map(([k, s]) => [k, [s.name, { spacing: k }]])),
        PARA_NUMS: [
          ['', 'בלי'],
          ...Object.entries(PARA_NUM_FORMATS)
            .filter(([k]) => k !== 'none')
            .map(([k, f]) => [k, f.name])
        ],
        // שורות זו מול זו והצרת רווחים הן העדפות של המשתמש ולא של החיבור
        hidden: [
          ...['colGrid', 'shrink'],
          ...(plain() ? ['headIn'] : []), // שם הכותרות תמיד בתוך הטור
          ...(bookAlignOn() && !plPrintPages(meta) ? [] : ['alignCols'])
        ]
      }
    }
  }
}
