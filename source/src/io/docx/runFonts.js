// @ts-check
import { attr, child } from './parts.js'

/** @param {any} main @param {(run: Element) => boolean} [skip] טקסט שלא מלמד על הגוף: דפי השער בגדלים משלהם */
export function runFonts(main, skip = () => false) {
  // גופן וגודל נפוצים בגוף – לא נהפכים לעיצוב מקומי (כדי שהסגנונות של החיבור ימשיכו לפעול)
  const tally = { font: new Map(), size: new Map() }
  for (const r of main ? Array.from(main.getElementsByTagNameNS(main.namespaceURI, 'r')) : []) {
    const rp = child(r, 'rPr'),
      len = r.textContent.length
    if (!len || skip(r)) continue
    const f = runFont(rp),
      z = runSize(rp)
    tally.font.set(f, (tally.font.get(f) || 0) + len)
    tally.size.set(z, (tally.size.get(z) || 0) + len)
  }
  const common = m => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const baseFont = common(tally.font),
    baseSize = common(tally.size)
  function runFont(rp) {
    const f = child(rp, 'rFonts')
    return f ? attr(f, 'cs') || attr(f, 'ascii') || attr(f, 'hAnsi') || null : null
  }
  function runSize(rp) {
    const v = attr(child(rp, 'szCs'), 'val') || attr(child(rp, 'sz'), 'val')
    return v ? +v / 2 : null
  }
  return { baseFont, baseSize, runFont, runSize }
}
