// @ts-check
// מה המשתמש צריך לראות בעמוד, בלי קשר למנוע שמעמד אותו. מנוע עימוד מקבל מכאן כללים, ומתרגם אותם אצלו; הוא לא קורא
// העדפות בעצמו. כך אפשר להחליף מנוע, וההגדרות והמראה נשארים.
// ההגדרות של החיבור עצמו (תבנית, טורים, מרווחים, מדורים) שמורות ב־meta.layout, גם הן בלי תלות במנוע. כאן – ההעדפות
// שנוגעות למראה, ומה שנגזר מהן יחד עם החיבור
import { userPrefs } from '../ctx/prefs.js'
import { isBasicLayout } from '../doc/basiclayout.js'

/** @typedef {object} LookRules
 * @property {boolean} notesRunOn הערות במדור "ברצף" ממשיכות באותה שורה; לא – כל הערה בשורה חדשה
 * @property {boolean} cutToEdge הערה ברצף שנחתכת בסוף טור: השורה האחרונה שלפני החיתוך מיושרת לשני הצדדים
 * @property {false | true | 'more'} alignColumns טורי הגוף נגמרים באותו קו. more – אחרי לחיצה על "יישור טורים": מותר גם
 *   שינוי גדול יותר ברווחים
 * @property {boolean} respaceOdd טורי גוף שלא נגמרים יחד: פסקה אחת מרוויחה או מפסידה שורה, ברווחים מעט אחרים בין המילים
 * @property {boolean} facingLines השורות בטורי הגוף עומדות זו מול זו
 * @property {boolean} evenSpaces בטורי הגוף הרווחים בין המילים שווים ככל האפשר בין שורות הפסקה
 * @property {boolean} tightSpaces מותר להצר רווחים בשורה מיושרת, כדי שעוד מילה תיכנס
 * @property {'cols' | 'wide'} loneNotes מדור אחד בלבד בעמוד במשנה ברורה: בשני טורים, או לרוחב העמוד
 * @property {boolean} noBlank בלי רווח ריק בין הגוף להערות
 * @property {boolean} pairLevel במשנה ברורה שני הביאורים נגמרים באותו קו, והמרווח ביניהם כמו שנקבע בתבנית
 * @property {boolean} noteGaps מרווח בין הערה להערה, ומתחת לביאור הקצר
 * @property {boolean} sideTitles בשולחן ערוך: שם הפירוש בראש פירושי הצד
 * @property {boolean} looseBreaks שורה שלפני מעבר שורה לא נמתחת לשני הצדדים
 * @property {boolean} numberedSides פרק שנפתח בעמוד אי־זוגי או זוגי: לפי המספר המודפס, ולא לפי מקום העמוד בחיבור
 */

/** הכללים לחיבור @param {any} meta @returns {LookRules} */
export function lookRules(meta) {
  const p = userPrefs.prefs || {},
    L = meta.layout,
    // העימוד הבסיסי נראה כמו פריסת ההדפסה: הרווחים מדויקים, והשורות כמו בכתיבה
    book = !isBasicLayout(meta),
    align = p.bookColAlign !== false
  return {
    notesRunOn: p.notesRunIn !== 'off',
    cutToEdge: align,
    alignColumns: !align || L.body.alignCols === false ? false : meta.settings?.colsFull ? 'more' : true,
    respaceOdd: !book,
    facingLines: book && p.colGrid !== 'off',
    evenSpaces: book && p.colLines !== 'off',
    tightSpaces: p.spaceShrink === 'on',
    loneNotes: p.soloNotes === 'wide' ? 'wide' : 'cols',
    noBlank: p.bookFill !== 'off' && L.fillPage !== false,
    pairLevel: p.bookPair !== 'off',
    noteGaps: book && p.noteGaps !== 'off',
    sideTitles: L.template === 'sa' && p.bookSides !== 'off',
    looseBreaks: p.bookSides !== 'off',
    numberedSides: p.printedParity !== false
  }
}

/** בחירת המנוע ומתגים של דרך החישוב. הם לא חלק מהמראה, ומנוע חדש לא צריך להכיר אותם */
export function engineOptions() {
  const p = userPrefs.prefs || {}
  return {
    engine: p.layoutEngine === 'lines' ? 'lines' : 'book',
    linesSides: p.linesSides === 'on',
    isolateMeasure: p.isolateMeasure !== false,
    longBlocks: p.longBlocks !== false,
    lineAtoms: p.lineAtoms !== false,
    longParts: p.longParts !== 'off',
    colFinish: p.colFinish
  }
}
