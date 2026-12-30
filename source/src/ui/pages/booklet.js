// @ts-check
// הדפסת חוברת – סידור העמודים המוכנים להדפסה (#print-root) לגיליונות לקיפול:
// שני עמודים על כל צד של דף לרוחב, בסדר שמתקבל נכון אחרי הדפסה דו־צדדית וקיפול באמצע (saddle stitch).
// לא נוגע בעימוד: אותם עמודים בדיוק, רק בסדר אחר ועל דף אחר. עובד עם כל סוגי ההדפסה (דפי הכתיבה, עמודי הספר, העלון),
// כי כולם מגיעים ל־printRoot (ui/pages/pdfprint.js) עם @page ורשימת עמודים.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { row } from '../dialogs/controls.js'
import { beforeNextPrint } from './pdfprint.js'
import { nestPage, sheetPaper } from './papersize.js'
import { printCurrent } from './printmode.js'

export const PAPERS = { a4: [297, 210], a3: [420, 297] }

/** הסדר בגיליון: לכל גיליון שני צדדים, ובכל צד [שמאל, ימין] – מספרי עמודים מ־1 (או 0 = עמוד ריק).
 * n – מספר העמודים בחוברת (מתעגל למעלה לכפולה של 4). rtl – כריכה מימין (ספר בעברית).
 * @returns {[number, number][]} */
export function bookletOrder(n, rtl = true) {
  const N = Math.ceil(n / 4) * 4
  /** @type {[number, number][]} */
  const out = []
  const p = k => (k <= n ? k : 0)
  for (let s = 0; s < N / 4; s++) {
    const a = 2 * s + 1,
      b = N - 2 * s,
      c = 2 * s + 2,
      d = N - 2 * s - 1
    // צד חיצוני: העמוד הנמוך (a) בצד הכריכה; צד פנימי: c מאחורי a, ולכן בצד ההפוך
    if (rtl) out.push([p(a), p(b)], [p(d), p(c)])
    else out.push([p(b), p(a)], [p(c), p(d)])
  }
  return out
}

/** מסדר את #print-root כחוברת. o = { rtl, paper: 'a4'|'a3'|'exact', sheets (0 = חוברת אחת), creep (מ"מ) } */
export function imposeBooklet(root, o = {}) {
  const style = root.querySelector(':scope > style')
  const m = /size:\s*([\d.]+)mm\s+([\d.]+)mm/.exec(style?.textContent || '')
  if (!m) throw new Error('לא נמצא גודל העמוד להדפסה')
  const W = +m[1],
    H = +m[2]
  const pages = /** @type {HTMLElement[]} */ ([...root.children].filter(e => e.tagName !== 'STYLE'))
  if (!pages.length) return 0
  const [PW, PH] = o.paper === 'exact' || !PAPERS[o.paper] ? [2 * W, H] : PAPERS[o.paper]
  const sc = Math.min(PW / (2 * W), PH / H, 1),
    ox = (PW - 2 * W * sc) / 2,
    oy = (PH - H * sc) / 2
  const per = o.sheets > 0 ? o.sheets * 4 : pages.length
  const sheets = []
  for (let g = 0; g < pages.length; g += per) {
    const group = pages.slice(g, g + per),
      order = bookletOrder(group.length, o.rtl !== false),
      count = order.length / 2
    order.forEach(([left, right], f) => {
      const s = Math.floor(f / 2),
        creep = count > 1 ? ((+o.creep || 0) * s) / (count - 1) : 0 // גיליון פנימי – קרוב יותר לשדרה
      const spread = el('div', {
        class: 'booklet-spread',
        style: {
          position: 'absolute',
          left: ox + 'mm',
          top: oy + 'mm',
          width: 2 * W + 'mm',
          height: H + 'mm',
          transform: `scale(${sc})`,
          transformOrigin: 'top left'
        }
      })
      ;[left, right].forEach((k, side) => {
        const half = el('div', {
          class: 'booklet-half',
          style: {
            position: 'absolute',
            top: '0',
            left: side ? W + 'mm' : '0',
            width: W + 'mm',
            height: H + 'mm',
            overflow: 'hidden'
          }
        })
        const pg = k ? group[k - 1] : null
        if (pg) {
          // עמוד של מקטע במידות אחרות מוקטן אל חצי הדף, ועומד במרכזו
          const { w, h } = sheetPaper(pg, W, H),
            fit = Math.min(W / w, H / h),
            move = side ? -creep : creep
          nestPage(pg)
          if (w !== W || h !== H)
            Object.assign(pg.style, {
              ...{ position: 'absolute', left: (W - w * fit) / 2 + 'mm', top: (H - h * fit) / 2 + 'mm' },
              ...{ transformOrigin: 'top left', transform: `translateX(${move}mm) scale(${fit})` }
            })
          else if (creep) pg.style.setProperty('transform', `translateX(${move}mm)`)
          half.append(pg)
        }
        spread.append(half)
      })
      sheets.push(
        el(
          'div',
          {
            class: 'booklet-sheet',
            style: {
              position: 'relative',
              width: PW + 'mm',
              height: PH + 'mm',
              overflow: 'hidden',
              // יחידה אחת: בלי זה הדפדפן חותך את העמודים המוקטנים בגובה הדף, ותחתית העמוד לא מודפסת
              contain: 'strict',
              breakAfter: 'page',
              pageBreakAfter: 'always'
            }
          },
          spread
        )
      )
    })
  }
  root.replaceChildren(el('style', {}, `@page{size:${PW}mm ${PH}mm;margin:0}`), ...sheets)
  return sheets.length
}

const DEF = { rtl: true, paper: 'a4', sheets: 0, creep: 0 }

/** חלון "הדפסת חוברת": אפשרויות, ואז ההדפסה הרגילה (כמו "הדפסה") עם סידור חוברת */
export function bookletDialog() {
  if (!docState.meta) return
  const o = { ...DEF, ...(userPrefs.prefs.booklet || {}) }
  const sel = (opts, v, on) => {
    const s = el(
      'select',
      {},
      ...opts.map(([k, n]) => el('option', { value: k, selected: String(v) === k ? true : null }, n))
    )
    s.onchange = () => on(s.value)
    return s
  }
  const P = docState.meta.layout.page
  const body = el(
    'div',
    {},
    el(
      'p',
      { class: 'hint' },
      `שני עמודים (${P.w}×${P.h} מ״מ) על כל צד של דף לרוחב, בסדר לקיפול. מדפיסים דו־צדדי עם היפוך בצד הקצר, מקפלים באמצע ומהדקים.`
    ),
    el(
      'div',
      { class: 'frm' },
      ...row(
        'כריכה',
        sel(
          [
            ['rtl', 'מימין (ספר בעברית)'],
            ['ltr', 'משמאל']
          ],
          o.rtl ? 'rtl' : 'ltr',
          v => {
            o.rtl = v === 'rtl'
          }
        )
      ),
      ...row(
        'דף',
        sel(
          [
            ['a4', 'A4 לרוחב (התאמה)'],
            ['a3', 'A3 לרוחב (התאמה)'],
            ['exact', 'בדיוק שני עמודים']
          ],
          o.paper,
          v => {
            o.paper = v
          }
        )
      ),
      ...row(
        'חוברות',
        sel(
          [
            ['0', 'חוברת אחת'],
            ['4', 'כל 4 דפים (16 עמודים)'],
            ['5', 'כל 5 דפים (20 עמודים)'],
            ['8', 'כל 8 דפים (32 עמודים)']
          ],
          o.sheets,
          v => {
            o.sheets = +v
          }
        )
      ),
      ...row(
        'תיקון לדפים הפנימיים (מ״מ)',
        el('input', {
          type: 'number',
          min: 0,
          max: 5,
          step: 0.1,
          value: o.creep,
          title: 'בחוברת עבה הדפים הפנימיים בולטים אחרי הקיפול; התוכן בהם זז לכיוון השדרה עד המרחק הזה',
          onchange: e => {
            o.creep = Math.max(0, Math.min(5, +e.target.value || 0))
          }
        })
      )
    )
  )
  dialog({
    title: 'הדפסת חוברת',
    size: 'mid',
    body,
    buttons: [
      {
        label: 'הדפסה',
        cls: 'pri',
        click: () => {
          userPrefs.prefs.booklet = o
          userPrefs.savePrefs()
          beforeNextPrint(root => imposeBooklet(root, o))
          setTimeout(() => printCurrent(), 50)
        }
      },
      { label: 'ביטול' }
    ]
  })
}
