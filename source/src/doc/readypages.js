import { setZones } from './headerzones.js'
import { centerLastLines } from './lastlines.js'
// תבניות מוכנות שהמידות שלהן נלקחו מספרים מודפסים. המידות באחוזים מרוחב הטקסט, ולכן הן נשמרות גם בדף אחר.
// look – הגודל והריווח של הטקסט; הם חוזרים למה שהיה כשעוברים לתבנית אחרת (doc/looks.js)
const body = (size, lh) =>
  Object.fromEntries(
    ['body', 'dibur', 'seif'].flatMap(id => [
      [`para.${id}.size`, size],
      [`para.${id}.lh`, lh]
    ])
  )
const put = (L, page, body, sections) => {
  Object.assign(L.page, page)
  Object.assign(L.body, body)
  for (const s of L.sections) Object.assign(s, sections[s.id])
}
const RASHI = 'Noto Rashi Hebrew',
  SQUARE = 'Frank Ruhl Libre'

// בגמרא הגוף רציף ובלי הזחת שורה שנייה, והפירושים נפתחים בדיבור המתחיל בלי ציון – לא בגוף ולא בפירוש
const GEMARA_LOOK = {
  ...body(10.2, 1.03),
  ...Object.fromEntries(['body', 'dibur', 'seif'].map(id => [`para.${id}.indent2`, false])),
  ...Object.fromEntries(
    ['main-0', 'ext-0'].flatMap(id => ['markFmt', 'labelFmt'].map(key => [`mark.${id}.${key}`, 'none']))
  )
}

export const PRINTED_PAGES = {
  // נמדד משבעה עמודים (עבודה זרה ב.–ה.): פירוש 26.2%, רווח 3.5%, גוף 40.5%, ורווח של 2.9% בין שורות הפתיחה
  nehardea: {
    name: 'דף גמרא',
    desc: 'שני פירושים סביב הגוף בלי ציונים, מדורים בשוליים, שומרי דף ומספור דף ועמוד',
    base: 'gemara',
    look: GEMARA_LOOK,
    // השוליים שהתבנית קבעה בהתחלה: מוחלפים כשבוחרים אותה שוב
    renew(L) {
      const P = L.page
      if (P.inner === 37 && P.outer === 37) Object.assign(P, { inner: 20, outer: 20 })
      centerLastLines(L)
    },
    layout(L) {
      const side = { sideGap: 3.5, sideLine: false, soloWrap: true, lastCenter: 'run', fontSize: 7.4, lh: 1.255 },
        margin = {
          position: 'margin',
          showTitle: true,
          sep: 'torah',
          fontSize: 6.9,
          lh: 1.25,
          runIn: true,
          lastCenter: 'run',
          columns: 1
        }
      put(
        L,
        {
          // הטקסט במרכז הדף: שול פנימי שונה (לכריכה) קובע מי שרוצה
          ...{ size: 'A4', w: 210, h: 297, top: 20, bottom: 18, inner: 20, outer: 20, mirror: true },
          ...{ headerRule: false, pageNumFmt: 'daf', firstDaf: 2, hfSize: 14, hdrDiffOddEven: true }
        },
        {
          sideWidth: 0.262,
          gapUnit: 'pct',
          crownLines: 4,
          crownGap: 2.9,
          // שורה ריקה אחת של הגוף, שהיא 1.13 משורה של הפירוש
          crownAfter: 1.13,
          catchword: true,
          lastCenter: true
        },
        {
          x1: { ...side, lead: 'until' },
          // שומר דף יש בגוף ובפירוש החיצוני, ובפנימי אין
          x2: { ...side, catchword: true, lead: 'words', leadN: 1, leadFont: SQUARE, leadSize: 125 },
          x3: { ...margin, marginSide: 'inner' },
          x4: { ...margin, marginSide: 'inner' },
          x5: { lastCenter: 'run' },
          x6: { ...margin, marginSide: 'outer', title: 'גיליון' }
        }
      )
      // מספר הדף בשורה של הכותרת, מעל הפירוש החיצוני
      setZones(L.page, {
        top: { odd: ['', '{פרק}', '{עמוד}'], even: ['{עמוד}', '{פרק}', ''] },
        bottom: { odd: ['', '', ''], even: ['', '', ''] }
      })
    }
  },
  // נמדד מדף אחד (יורה דעה קפט): טור צר 24.9%, רווח 2.65%, ושני זוגות של פירושים. השוליים שוויונים כמעט, ולא לפי
  // אותו דף: שם השול החיצוני היה רחב בגלל ההגהות שבו
  friedman: {
    name: 'שולחן ערוך',
    desc: 'שמות מעל הפירושים, שורות פתיחה, וזוג פירושים נוסף בתחתית',
    base: 'sa',
    look: body(11, 1.15),
    // מוחלף כשבוחרים שוב את התבנית: שול חיצוני כפול מהפנימי, כמו שהיא קבעה בגרסאות 0.3.88–0.3.90, והשורה האחרונה
    renew(L) {
      const P = L.page
      if (P.inner === 19.3 && P.outer === 44.5) Object.assign(P, { inner: 20, outer: 22 })
      centerLastLines(L)
    },
    layout(L) {
      const side = {
          ...{ sideGap: 2.65, sideLine: false, crown: 4, titleAt: 'gap', titleSize: 11 },
          ...{ fontSize: 9.5, lh: 1.21, font: RASHI }
        },
        pair = { position: 'bottom', showTitle: true, runIn: true, fontSize: 8, lh: 1.18, columns: 1 }
      put(
        L,
        {
          ...{ size: 'A4', w: 210, h: 297, top: 19, bottom: 16, inner: 20, outer: 22, mirror: true },
          ...{ headerRule: false, pageNum: 'top-outer' }
        },
        { sideWidth: 0.249, gapUnit: 'pct', crownGap: 2.65, crownAfter: 1 },
        {
          x1: side,
          x2: side,
          x3: { ...pair, font: RASHI },
          x4: { ...pair, font: SQUARE },
          x6: {
            showTitle: true,
            title: 'הגהות',
            marginSide: 'outer',
            runIn: false,
            font: RASHI,
            fontSize: 7.5,
            lh: 1.2
          }
        }
      )
      L.notesGap = 2
      L.groups = { pairs: [['x3', 'x4']] }
    }
  }
}
