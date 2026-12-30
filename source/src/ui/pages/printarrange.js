// @ts-check
// סידור העמודים המוכנים להדפסה (#print-root) לפי "אפשרויות הדפסה": רק העמודים שנבחרו, בסדר שנבחר, כמה עותקים, וכמה
// עמודים על כל דף או בגודל נייר אחר. כמו החוברת (booklet.js), לא נוגע בעימוד: אותם עמודים, מוקטנים ומסודרים –
// ולכן פועל על דפי הכתיבה, על עמודי הספר ועל מסמך Word.
import { el } from '../../util.js'
import { pickPages, sheetGrid, sheetsOf } from './pagepick.js'
import { nestPage, paperRules, sheetPaper } from './papersize.js'

/** @typedef {import('./pagepick.js').Pick & { per?: number, paper?: string, copies?: number, collate?: boolean,
 *   border?: boolean }} PrintPlan */

const place = style => ({ position: 'absolute', ...style })

/** העמוד בתוך משבצת, מוקטן וממורכז */
function cell(page, box, { w, h }, scale, border) {
  nestPage(page)
  return el(
    'div',
    {
      class: 'print-cell',
      style: place({
        left: box.left + 'mm',
        top: box.top + 'mm',
        width: w * scale + 'mm',
        height: h * scale + 'mm',
        overflow: 'hidden',
        ...(border ? { outline: '0.2mm solid #777' } : {})
      })
    },
    el(
      'div',
      {
        style: place({
          left: '0',
          top: '0',
          width: w + 'mm',
          height: h + 'mm',
          transform: `scale(${scale})`,
          transformOrigin: 'top left'
        })
      },
      page
    )
  )
}

/** @param {HTMLElement} root אלמנט שילדיו הם העמודים (וסגנונות) @param {PrintPlan} plan
 * @param {{ W: number, H: number }} [size] מידות העמוד, כשאין ‎@page (תצוגה מקדימה)
 * @returns {{ count: number, W: number, H: number } | false} ‎false – אין מה להדפיס */
export function arrangePrint(root, plan, size) {
  const styles = [...root.children].filter(e => e.tagName === 'STYLE'),
    pages = /** @type {HTMLElement[]} */ ([...root.children].filter(e => e.tagName !== 'STYLE'))
  const m = /size:\s*([\d.]+)mm\s+([\d.]+)mm/.exec(styles[0]?.textContent || '')
  const W = m ? +m[1] : size?.W,
    H = m ? +m[2] : size?.H
  if (!W || !H) throw new Error('לא נמצא גודל העמוד להדפסה')
  const picked = pickPages(plan, pages.length)
  if (!picked?.length) return false
  const per = plan.per || 1,
    sheets = sheetsOf(picked, { per, copies: plan.copies, collate: plan.collate !== false })
  const plain = per === 1 && !plan.paper
  // מקטע לרוחב: לעמוד שלו מידות אחרות, ועל דף משלו גם הדף לרוחב
  const sizes = pages.map(page => sheetPaper(page, W, H)),
    gridOf = ({ w, h }) => sheetGrid({ W: w, H: h, per, paper: plan.paper }),
    grid = gridOf({ w: W, h: H }),
    gridFor = sheet => (per === 1 ? gridOf(sizes[sheet[0] - 1]) : grid),
    base = { w: grid.PW, h: grid.PH },
    papers = paperRules(
      sheets.map(gridFor).map(g => ({ w: g.PW, h: g.PH })),
      base,
      0
    )
  const used = new Set()
  // לכל עמוד יש עותק אחד בעץ; עותק נוסף משוכפל
  const take = n => {
    const page = pages[n - 1]
    const again = used.has(n)
    used.add(n)
    return /** @type {HTMLElement} */ (again ? page.cloneNode(true) : page)
  }
  const lay = sheet => {
    if (plain) return take(sheet[0])
    const { PW, PH, cols, cw, ch, gap } = gridFor(sheet)
    const out = el(
      'div',
      {
        class: 'print-nup',
        style: {
          position: 'relative',
          width: PW + 'mm',
          height: PH - 0.25 + 'mm',
          overflow: 'hidden',
          // יחידה אחת, כדי שהדפדפן לא יחתוך את העמודים המוקטנים בגובה הדף (כמו בחוברת)
          contain: 'strict',
          breakAfter: 'page',
          pageBreakAfter: 'always'
        }
      },
      sheet.map((n, i) => {
        // מימין לשמאל, שורה אחרי שורה
        const col = cols - 1 - (i % cols),
          row = Math.floor(i / cols),
          size = sizes[n - 1],
          scale = Math.min(cw / size.w, ch / size.h)
        const left = gap + col * (cw + gap) + (cw - size.w * scale) / 2,
          top = gap + row * (ch + gap) + (ch - size.h * scale) / 2
        return cell(take(n), { left, top }, size, scale, plan.border)
      })
    )
    papers.name(out, { w: PW, h: PH })
    return out
  }
  const out = sheets.map(lay)
  if (m && !plain) styles[0].textContent = papers.css
  root.replaceChildren(...styles, ...out)
  return { count: out.length, W: plain ? W : grid.PW, H: plain ? H : grid.PH }
}
