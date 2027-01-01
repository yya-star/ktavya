// © רושם
// @ts-check
// הצורה של רשומת עיטור, והבדיקה שלה. עיטור חדש = רשומה אחת באחד הקבצים שבתיקייה data; ההסבר המלא על כל שדה – כאן.
// הרשומות הן נתונים בלבד: איך מניחים אותן בעמוד – compose.js, ואיך כותבים אותן – svg.js ו־io/export/docxart.js

import { PATH, pathBounds, readPath } from './path.js'

/** חלק של ציור. d – נתיב SVG באותיות גדולות (M L H V C S Q T A Z). fill – שטח מלא (שטחים חופפים פותחים חור),
 * ואחרת קו בעובי w, ביחידות הציור. tone – 'light' לגוון הבהיר. round – קצוות וחיבורים עגולים.
 * once – בציור שמשתקף (mirror): חלק שכבר שלם, ולא משתקף
 * @typedef {{ d: string, fill?: boolean, w?: number, tone?: 'main' | 'light', round?: boolean, once?: boolean }} Stroke */

/** @typedef {{ box: [number, number], paths: Stroke[] }} Part */

/** ציור שלם: כל הסוגים חוץ ממסגרת.
 * mirror – הנתיבים הם החצי השמאלי בלבד (x עד אמצע התיבה), והחצי הימני נוצר משיקוף.
 * stretch – איך הציור ממלא מלבן ביחס אחר: בכל ציר, רק מה שבין שני המספרים נמתח, והשאר שומר על הגודל שלו.
 *   בציור שמשתקף אזור שכולו בחצי השמאלי נמתח גם בימני, והאמצע נשאר כמו שהוא.
 *   בלי stretch הציור תמיד שומר על היחס שלו ועומד באמצע המלבן.
 * open – המקום של הטקסט: ‎[x, y, w, h]. חובה בשער; באות פתיחה – מקום האות.
 * wide – הרוחב הרגיל, כחלק מרוחב הטקסט (מפריד, ראש, סיום). size – הרוחב הרגיל במ״מ (פינה, מדליון, אות פתיחה).
 *   ציור שנמתח לרוחב מקבל את שניהם: size קובע את גודל החלקים שלא נמתחים, ולכן גם את הגובה
 * motif – במפריד: הציור שבאמצע הוא העיקר, והכיתוב עומד מתחתיו ולא במקומו
 * @typedef {Part & { id: string, name: string, group: string, kind: Exclude<Kind, 'frame'>, mirror?: boolean,
 *   stretch?: { x?: [number, number], y?: [number, number] }, open?: [number, number, number, number],
 *   wide?: number, size?: number, motif?: boolean, border?: boolean, hidden?: boolean }} Piece */

/** מסגרת: חלקים שמורכבים סביב מלבן בכל גודל. בכל חלק ציר x לאורך הצד, ו־y מהקצה החיצוני פנימה.
 * band – כמה יחידות ציור הן עובי המסגרת; size – העובי הרגיל במ״מ.
 * corner – הפינה השמאלית העליונה: הקצה החיצוני שלה ב־0,0. שאר הפינות הן שיקוף שלה.
 * edge – יחידה שחוזרת לאורך כל צד, מספר שלם של פעמים (נמתחת מעט). side – יחידה אחרת לצדדים, מצוירת זקופה:
 *   הצד השמאלי, x מהקצה החיצוני פנימה ו־y למטה. middle – ציור אחד באמצע צד; on – באילו צדדים (t r b l).
 * lines – קווים בין הפינות: at – המרחק מהקצה החיצוני, w – העובי. rules – קווים שמקיפים גם את הפינות;
 *   sides – רק בחלק מהצדדים. inner – איפה הטקסט יכול להתחיל, ביחידות מהקצה (רגיל: band)
 * @typedef {{ at: number, w: number, tone?: 'main' | 'light', sides?: string }} Line
 * @typedef {{ id: string, name: string, group: string, kind: 'frame', band: number, size: number, inner?: number,
 *   corner?: Part, edge?: Part, side?: Part, middle?: Part & { on?: string }, lines?: Line[], rules?: Line[],
 *   border?: boolean, hidden?: boolean }} Frame */
/** border – המסגרת, או סדרת הפינות, מוצעת גם בגבולות העמוד. hidden – לא מוצע לבחירה (ציור של צורת שער ישנה) */

/** @typedef {'frame' | 'corner' | 'divider' | 'headpiece' | 'tailpiece' | 'medallion' | 'gate' | 'initial'} Kind */
/** @typedef {Frame | Piece} Ornament */

/** @type {[Kind, string][]} */
export const KINDS = [
  ['frame', 'מסגרות'],
  ['gate', 'שערים'],
  ['corner', 'פינות'],
  ['headpiece', 'עיטורי ראש'],
  ['tailpiece', 'עיטורי סיום'],
  ['divider', 'מפרידים'],
  ['medallion', 'מדליונים'],
  ['initial', 'אותיות פתיחה']
]
/** הקבוצות שבהן הבחירה מסודרת @type {[string, string][]} */
export const GROUPS = [
  ['lines', 'קווים'],
  ['botanic', 'צמחים'],
  ['geometric', 'גאומטרי'],
  ['build', 'אדריכלות'],
  ['vessels', 'כתר, ספר וכלים'],
  ['looks', 'צורות השער']
]
export const ORNAMENT_ID = /^[a-z][a-z0-9-]{1,39}$/

const COMMON = ['id', 'name', 'group', 'kind', 'hidden']
const FIELDS = {
  frame: [...COMMON, ...['band', 'size', 'inner', 'corner', 'edge', 'side', 'middle', 'lines', 'rules', 'border']],
  piece: [...COMMON, ...['box', 'paths', 'mirror', 'stretch', 'open', 'wide', 'size', 'motif', 'border']]
}
const STROKE = ['d', 'fill', 'w', 'tone', 'round', 'once']
const positive = v => typeof v === 'number' && Number.isFinite(v) && v > 0
const hebrew = v => typeof v === 'string' && /[\u05d0-\u05ea]/.test(v)
const extra = (o, allowed) => Object.keys(o || {}).filter(k => !allowed.includes(k))

/** מה לא תקין ברשומה; רשימה ריקה – הכול תקין @param {any} rec @returns {string[]} */
export function ornamentProblems(rec) {
  const out = [],
    say = text => out.push((rec?.id || '?') + ': ' + text)
  if (!ORNAMENT_ID.test(rec?.id || '')) say('id – אותיות לועזיות קטנות, ספרות ומקף')
  if (!hebrew(rec?.name)) say('חסר שם בעברית')
  if (!KINDS.some(([k]) => k === rec?.kind)) say('kind לא מוכר')
  if (!GROUPS.some(([g]) => g === rec?.group)) say('group לא מוכרת')
  const frame = rec?.kind === 'frame'
  for (const k of extra(rec, frame ? FIELDS.frame : FIELDS.piece)) say('שדה לא מוכר: ' + k)
  /** @param {any} p @param {string} where @param {boolean} [half] */
  const part = (p, where, half) => {
    if (!positive(p?.box?.[0]) || !positive(p?.box?.[1])) return say(where + ' – box הוא [רוחב, גובה]')
    if (!Array.isArray(p.paths) || !p.paths.length) return say(where + ' – אין paths')
    p.paths.forEach((s, i) => {
      const at = `${where} paths[${i}]`
      for (const k of extra(s, STROKE)) say(at + ' – שדה לא מוכר: ' + k)
      if (!!s.fill === positive(s.w)) say(at + ' – או fill או עובי w')
      if (s.tone && s.tone !== 'main' && s.tone !== 'light') say(at + ' – tone')
      if (typeof s.d !== 'string' || !PATH.test(s.d)) return say(at + ' – d: רק פקודות באותיות גדולות, מתחיל ב־M')
      try {
        const [x0, y0, x1, y1] = pathBounds(readPath(s.d)),
          // נקודות בקרה של עקומה יכולות לבלוט מעט מהתיבה
          slack = Math.max(...p.box) * 0.12,
          right = half && !s.once ? p.box[0] / 2 : p.box[0]
        if (x0 < -slack || y0 < -slack || x1 > right + slack || y1 > p.box[1] + slack) say(at + ' – יוצא מהתיבה')
      } catch (e) {
        say(at + ' – ' + /** @type {Error} */ (e).message)
      }
    })
  }
  if (frame) {
    if (!positive(rec.band)) say('band – כמה יחידות הן עובי המסגרת')
    if (!positive(rec.size) || rec.size > 40) say('size – העובי במ״מ, עד 40')
    if (!rec.corner && !rec.rules?.length) say('למסגרת דרושה פינה (corner) או קווים מקיפים (rules)')
    if ((rec.edge || rec.lines || rec.side || rec.middle) && !rec.corner) say('חלקי הצדדים דורשים corner')
    for (const k of ['corner', 'edge', 'side', 'middle']) if (rec[k]) part(rec[k], k)
    for (const l of [...(rec.lines || []), ...(rec.rules || [])])
      if (!(l.at >= 0) || !positive(l.w)) say('lines / rules – ‎{ at, w }')
  } else {
    part(rec, 'הציור', !!rec?.mirror)
    if (rec?.kind === 'gate' && !rec.open) say('לשער דרוש open – מקום הטקסט')
    for (const [axis, i] of /** @type {const} */ ([
      ['x', 0],
      ['y', 1]
    ])) {
      const s = rec?.stretch?.[axis]
      if (s && !(s[0] >= 0 && s[0] < s[1] && s[1] <= rec.box?.[i]))
        say('stretch.' + axis + ' – שני מספרים עולים בתוך התיבה')
    }
    if (
      rec?.open &&
      !(
        rec.open[0] >= 0 &&
        rec.open[1] >= 0 &&
        rec.open[0] + rec.open[2] <= rec.box?.[0] &&
        rec.open[1] + rec.open[3] <= rec.box?.[1]
      )
    )
      say('open חורג מהתיבה')
    if (rec?.wide != null && !(rec.wide > 0 && rec.wide <= 1)) say('wide – חלק מהרוחב, 0 עד 1')
  }
  return out
}
