// @ts-check
// הדפים של ההדפסה כשיש מקטע בגודל או בכיוון אחר: לכל עמוד המידות שלו, והדפדפן מקבל כלל @page לכל מידה
import { MM } from '../../util.js'

const round = v => Math.round(v * 10) / 10
/** מידות העמוד במ״מ @param {HTMLElement} page @param {{ w: number, h: number }} P layout.page */
export function paperOf(page, P) {
  const w = round(parseFloat(page.style.width) / MM),
    h = round(parseFloat(page.style.height) / MM)
  // עמוד במידות של החיבור – המספרים המדויקים מההגדרות
  if (!(w > 0 && h > 0) || (Math.abs(w - P.w) < 0.2 && Math.abs(h - P.h) < 0.2)) return { w: P.w, h: P.h }
  return { w, h }
}

/** @param {HTMLElement[]} pages @param {{ w: number, h: number }} P @param {number} extra גלישה וסימני חיתוך, משני הצדדים */
export function paperRules(pages, P, extra) {
  /** @param {{ w: number, h: number }} p */
  const own = p => p.w !== P.w || p.h !== P.h,
    /** @param {{ w: number, h: number }} p */
    nameOf = p => 'ky-' + String(p.w).replace('.', '_') + '-' + String(p.h).replace('.', '_'),
    rule = (name, p) => `@page${name && ' ' + name}{size:${p.w + extra}mm ${p.h + extra}mm;margin:0}`,
    others = new Map(
      pages
        .map(page => paperOf(page, P))
        .filter(own)
        .map(p => [nameOf(p), p])
    )
  return {
    css: [rule('', P), ...[...others].map(([name, p]) => rule(name, p))].join('\n'),
    /** @param {HTMLElement} sheet @param {{ w: number, h: number }} p */
    name(sheet, p) {
      if (!own(p)) return
      sheet.style.setProperty('page', nameOf(p))
      sheet.dataset.paper = p.w + extra + 'x' + (p.h + extra) // לתצוגה המקדימה
    }
  }
}
