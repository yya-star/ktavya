// @ts-check
// מזהים חדשים בשמירה במצב Word – רק מתוך הפנויים. קובץ שנשמר כבר מכתביא מכיל מזהים שכתביא נתנה בפעם
// הקודמת, ו־Word נותן משלו; מזהה כפול היה מפנה קישור או תמונה ליעד של אחר.

/**
 * @param {Record<string, Uint8Array>} files חלקי הקובץ המקורי
 * @param {(name: string) => string | null} text קריאת חלק כטקסט
 */
export function freeIds(files, text) {
  // קשרים (Relationship Id) של המסמך
  const takenRel = new Set([...(text('word/_rels/document.xml.rels') || '').matchAll(/\bId="([^"]+)"/g)].map(m => m[1]))
  /** @param {string} base */
  const freeRel = base => {
    let k = 1
    while (takenRel.has(base + k)) k++
    takenRel.add(base + k)
    return base + k
  }
  // מזהי ציורים (docPr / cNvPr) בכל חלקי ה־XML של המסמך
  const takenDrawing = new Set()
  for (const name of Object.keys(files))
    if (/^word\/[^/]+\.xml$/.test(name))
      for (const m of (text(name) || '').matchAll(/<(?:wp:docPr|pic:cNvPr)\b[^>]*?\bid="(\d+)"/g))
        takenDrawing.add(+m[1])
  const freeDrawing = () => {
    let k = 9001
    while (takenDrawing.has(k)) k++
    takenDrawing.add(k)
    return k
  }
  return { freeRel, freeDrawing }
}
