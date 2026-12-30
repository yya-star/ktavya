// @ts-check
// ביאור שיש בו רשימה, ב־Word: כל שורה שלו היא פסקה, ושורה ממוספרת מקבלת מספור אמיתי. הכותב של הריצות משאיר סימן בכל
// סוף שורה ובכל פריט, וכאן הטקסט נחתך לפסקאות

// תווי בקרה, שאינם יכולים להופיע בטקסט עצמו (xmlesc.js)
const LINE = '\u0001',
  ITEM = '\u0002',
  END = '\u0003'
/** סוף שורה, והשינוי במעקב שרשום עליו @param {string} signs */
export const lineEnd = signs => END + signs + LINE
/** @param {{ numId: number, ilvl: number }} place */
export const itemSign = ({ numId, ilvl }) => ITEM + ilvl + ':' + numId + ITEM

/** @param {any} note */
export const hasItems = note => note.children.some(/** @param {any} c */ c => c.type.name === 'list_mark')

/** @param {string} xml הריצות של הביאור @param {string} style @param {string} head הציון של הביאור */
export const noteParagraphs = (xml, style, head) =>
  xml
    .split(LINE)
    .map((full, i) => {
      const [line, signs] = full.split(END),
        [, place, ...rest] = line.startsWith(ITEM) ? line.split(ITEM) : ['', '', line],
        [ilvl, numId] = place.split(':'),
        num = place && `<w:numPr><w:ilvl w:val="${ilvl}"/><w:numId w:val="${numId}"/></w:numPr>`
      return `<w:p><w:pPr><w:pStyle w:val="${style}"/>${num}<w:bidi/><w:jc w:val="both"/>${signs ? `<w:rPr>${signs}</w:rPr>` : ''}</w:pPr>${i ? '' : head}${rest.join('')}</w:p>`
    })
    .join('')
