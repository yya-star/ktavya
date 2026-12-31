// @ts-check
// צורות, תיבות טקסט, כתב מעוצב ותרשימים של רושם כאובייקטים של Word בגוף המסמך (io/shapes/*), עם תמונה לתוכנות ישנות.
// הטקסט שבתוך צורה הוא פסקאות של Word בתוך פסקה. כדי שהכותבים האחרים (מעקב, מקטעים, סימניות) לא יתבלבלו מהן,
// בגוף נכתב סימן קצר, והאובייקט עצמו נכנס במקומו כשהגוף גמור.
import { cleanObject } from '../../objects/model.js'
import { chartXml, C_NS } from '../shapes/chart.js'
import { chartWorkbook } from '../shapes/workbook.js'
import { A_NS, isNative, scaleOf, shapeXml, WPS_NS } from '../shapes/write.js'
import { R_NS } from '../ooxml.js'

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const graphic = (uri, xml) =>
  `<a:graphic xmlns:a="${A_NS}"><a:graphicData uri="${uri}">${xml}</a:graphicData></a:graphic>`

/** @param {(font: string) => string} [fontOf] הגופן כפי שהוא נכתב לקובץ */
export function drawnObjects(fontOf) {
  /** @type {string[]} */
  const slots = []
  /** @type {{ xml: string, book: Uint8Array }[]} */
  const charts = []
  return {
    /**
     * @param {any} a מאפייני התמונה
     * @param {{ cx: number, cy: number }} size המידות של הציור כולו, ב־EMU
     * @returns {{ graphic: string, cx: number, cy: number, extent: string, spread: boolean, at: any, alone: boolean } | null}
     * at – לקריאה חזרה (io/docx/shapes.js); alone – בלי תמונה לתוכנות ישנות
     */
    write(a, { cx, cy }) {
      if (!isNative(a)) return null
      const s = cleanObject(a.shape),
        k = scaleOf(cx, s),
        turn = { rot: a.rot || 0, flipH: !!a.flipH, flipV: !!a.flipV },
        at = { k, cx, cy, width: a.width, ...(a.w ? { w: a.w } : {}), ...turn } // w – בתוך שורה או תא, במ״מ
      if (s.kind === 'chart') {
        const n = charts.push({ xml: chartXml(s, k, 'rId1'), book: chartWorkbook(s) }),
          xml = `<c:chart xmlns:c="${C_NS}" xmlns:r="${R_NS}" r:id="rIdChart${n}"/>`
        return { graphic: graphic(C_NS, xml), cx, cy, extent: '', spread: false, at, alone: true }
      }
      const made = shapeXml(s, at, fontOf),
        { l, t, r, b } = made
      return {
        graphic: graphic(WPS_NS, made.xml),
        cx: made.cx,
        cy: made.cy,
        extent: `<wp:effectExtent l="${l}" t="${t}" r="${r}" b="${b}"/>`,
        spread: true,
        at,
        alone: false
      }
    },
    /** @param {string} drawing w:drawing של האובייקט @param {string} picture התמונה שלו, או '' */
    slot(drawing, picture) {
      // Word מחפש את מרחב השמות שב־Requires במקום של mc:Choice, ולכן הוא מוצהר מחוץ לציור
      slots.push(
        picture
          ? `<mc:AlternateContent xmlns:wps="${WPS_NS}"><mc:Choice Requires="wps">${drawing}</mc:Choice><mc:Fallback>${picture}</mc:Fallback></mc:AlternateContent>`
          : drawing
      )
      return `<w:drawing w:slot="${slots.length - 1}"/>`
    },
    /** @param {string} xml */
    fill: xml => xml.replace(/<w:drawing w:slot="(\d+)"\/>/g, (_, i) => slots[+i]),
    any: () => slots.length > 0,
    /** התרשימים בחבילה: הקבצים, הסוגים והקשרים שלהם */
    parts() {
      /** @type {Record<string, string | Uint8Array>} */
      const files = {}
      charts.forEach(({ xml, book }, i) => {
        files[`word/charts/chart${i + 1}.xml`] = xml
        files[`word/embeddings/Microsoft_Excel_Sheet${i + 1}.xlsx`] = book
        files[`word/charts/_rels/chart${i + 1}.xml.rels`] =
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/package" Target="../embeddings/Microsoft_Excel_Sheet${i + 1}.xlsx"/></Relationships>`
      })
      return {
        files,
        types:
          (charts.length
            ? '<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>'
            : '') +
          charts
            .map(
              (_, i) =>
                `<Override PartName="/word/charts/chart${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`
            )
            .join(''),
        rels: charts
          .map((_, i) => `<Relationship Id="rIdChart${i + 1}" Type="${REL}/chart" Target="charts/chart${i + 1}.xml"/>`)
          .join('')
      }
    }
  }
}
