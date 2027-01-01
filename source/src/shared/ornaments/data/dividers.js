// © רושם
// @ts-check
// מפרידים בין קטעים, לפי קבוצות. ציור שמשתקף (mirror) מצויר רק בחציו השמאלי, ו־stretch מאריך בו את הקווים משני הצדדים.
// motif – באמצע עומד ציור שנתן למפריד את שמו (כתר, ספר, רימון): הכיתוב עומד מתחתיו ולא במקומו
import { PLANT_DIVIDERS } from './dividers/botanic.js'
import { SHAPE_DIVIDERS } from './dividers/geometric.js'
import { LINE_DIVIDERS } from './dividers/lines.js'
import { OBJECT_DIVIDERS } from './dividers/objects.js'

/** @type {import('../format.js').Piece[]} */
export const DIVIDERS = [...LINE_DIVIDERS, ...PLANT_DIVIDERS, ...SHAPE_DIVIDERS, ...OBJECT_DIVIDERS]
