// @ts-check
// פריט ברשימה שאין לו עטיפה של רשימה: פסקה בתא של טבלה (המאפיין li), ושורה בביאור (הצומת list_mark בתחילתה). בתא יש
// רק פסקאות ובביאור רק טקסט, ולכן כל פריט נושא את התבנית ואת הרמה שלו, והמספר מחושב מהפריטים שלפניו (doc/flatrows.js).
// { level, kind | levels, start, cont, flow, label }: kind – אחת הצורות המוכנות, או bullet; levels – תבנית אחרת, לכל רמה
// (doc/listformat.js); start – המספר נקבע ביד; cont – ממשיך את הרשימה הקודמת גם אם יש ביניהן פסקה או גבול של תא;
// flow – ממשיך את הפריט הקודם באותה טבלה, ואם אין כזה מתחיל מ־1: עמודה ממוספרת, גם אחרי מיון והעברה של שורות;
// label – התווית המחושבת. היא נשמרת, ולכן כל מנועי העימוד, ההדפסה והייצוא מראים אותה בלי לספור מחדש
import { LEVELS, LIST_KINDS, STEP, bulletLevel, cleanLevels, kindLevel, shiftLevel } from './listformat.js'
import { flips } from './listlabels.js'

/** @typedef {import('./listformat.js').ListLevel} ListLevel */
/** @typedef {{ level: number, kind?: string, levels?: ListLevel[], start?: number, cont?: boolean, flow?: boolean, label?: string }} FlatItem */

export const BULLET = 'bullet'

/** @type {WeakMap<object, FlatItem>} */
const cleaned = new WeakMap()
/** הערכים באים גם מקובץ ומהדבקה ונכנסים ל־CSS ול־XML @param {any} raw @returns {FlatItem | null} */
export function cleanItem(raw) {
  if (!raw || typeof raw !== 'object') return null
  let out = cleaned.get(raw)
  if (out) return out
  const levels = cleanLevels(raw.levels)
  out = { level: Math.max(0, Math.min(LEVELS - 1, Math.round(+raw.level) || 0)) }
  if (levels) out.levels = levels
  else out.kind = raw.kind === BULLET || LIST_KINDS.includes(raw.kind) ? raw.kind : 'decimal'
  if (Number.isFinite(raw.start)) out.start = Math.max(0, Math.min(9999, Math.round(raw.start)))
  if (raw.cont) out.cont = true
  if (raw.flow) out.flow = true
  if (raw.label != null) out.label = String(raw.label).slice(0, 80)
  cleaned.set(raw, out)
  return out
}

/** התבנית של רמה. רשימה עם תבנית אחת משתמשת בה בכל הרמות, וכל רמה נכנסת עוד צעד
 * @param {FlatItem} li @param {number} [level] @returns {ListLevel} */
export function specAt({ kind, levels, level: own }, level = own) {
  if (!levels) return kind === BULLET ? bulletLevel(level) : kindLevel(kind || 'decimal', level)
  const { ind, ...spec } = levels[level] ? levels[level] : shiftLevel(levels[0], level)
  return ind ? { ...spec, ind: levels[level] ? ind : { ...ind, start: ind.start + STEP * level } } : spec
}
/** @param {FlatItem} li */
export const isBullet = li => specAt(li).fmt === 'bullet'
/** המקום של הטקסט, וכמה לפניו עומדת התווית @param {FlatItem} li */
export const placeOf = li => specAt(li).ind || { start: STEP * (li.level + 1), hang: STEP }

// ---------- המראה בתא ----------
/** @param {number} twips */
const pt = twips => Math.round(twips * 5) / 100 + 'pt'

/** מה שנוסף לפסקה שהיא פריט: מחלקה, תווית ועיצוב. ההזחה עצמה נכתבת על הפסקה, ולכן גם המשך של פסקה שנחתכה בין עמודים
 * עומד במקומו @param {any} raw @returns {{ cls: string, label: string, css: string[] }} */
export function itemLook(raw) {
  const li = /** @type {FlatItem} */ (cleanItem(raw)),
    spec = specAt(li),
    { start, hang } = placeOf(li),
    cls = ['fl'],
    css = [`padding-inline-start:${pt(start)}`, `text-indent:${pt(-hang)}`, `--fl-hang:${pt(hang)}`]
  if (spec.suff && spec.suff !== 'tab') cls.push('fl-run')
  if (spec.suff === 'space') css.push('--fl-gap:.28em')
  if (spec.jc) cls.push(spec.jc === 'end' ? 'fl-end' : 'fl-mid')
  if (flips(spec)) cls.push('fl-flip')
  if (spec.color) css.push('--fl-color:' + spec.color)
  if (spec.bold != null) css.push('--fl-weight:' + (spec.bold ? 700 : 400))
  if (spec.size) css.push(`--fl-size:${spec.size}pt`)
  return { cls: cls.join(' '), label: li.label || '', css }
}

/** התווית עומדת בשורה, ברוחב המקום שלפני הטקסט; תווית רחבה ממנו דוחפת את הטקסט. ל־docCSS, ולכן בכל תצוגה של חיבור
 * @param {string} scope */
export const flatCSS = scope => [
  `${scope} p.fl::before{content:attr(data-label);display:inline-flex;box-sizing:border-box;min-width:var(--fl-hang);` +
    'padding-inline-end:.15em;text-indent:0;white-space:pre;' +
    'color:var(--fl-color,inherit);font-weight:var(--fl-weight,600);font-size:var(--fl-size,inherit)}',
  `${scope} p.fl:not([data-label])::before{content:none}`,
  `${scope} p.fl-run::before{min-width:0;padding-inline-end:var(--fl-gap,0)}`,
  // היישור הוא סביב המקום של המספר: הסוף שלו או האמצע שלו עומדים בו
  `${scope} p:is(.fl-end,.fl-mid)::before{width:0;min-width:0;padding:0;margin-inline-end:var(--fl-hang)}`,
  `${scope} p.fl-end::before{justify-content:flex-end}`,
  `${scope} p.fl-mid::before{justify-content:center}`,
  `${scope} p.fl-flip::before{transform:scaleX(-1);justify-content:flex-end;padding-inline:.15em 0}`,
  // הסימן שבביאור, בכל עורך ועמוד
  '.fl-mark{white-space:pre;color:var(--fl-color,inherit);font-weight:var(--fl-weight,600)}'
]

// ---------- שורה בביאור ----------
/** @type {FlatItem} */
const FIRST = { level: 0, kind: 'decimal' }
/** התווית כתובה כטקסט: רווח רחב לכל רמה לפניה, ורווח קבוע אחריה @param {any} raw */
export function markText(raw) {
  const li = cleanItem(raw) || FIRST
  return '\u2003'.repeat(li.level) + (li.label || '') + '\u2002'
}
/** @type {import('prosemirror-model').NodeSpec} */
export const LIST_MARK = {
  inline: true,
  group: 'inline',
  atom: true,
  selectable: false,
  attrs: { li: { default: FIRST } },
  parseDOM: [
    {
      tag: 'span.fl-mark',
      getAttrs: dom => {
        try {
          return { li: cleanItem(JSON.parse(/** @type {HTMLElement} */ (dom).dataset.li || '')) }
        } catch {
          return false
        }
      }
    }
  ],
  toDOM({ attrs }) {
    // העיצוב במשתנים: font-weight או color שכתובים כאן היו נקראים מהדף, בזמן הקלדה לידו, כהדגשה של הסימן
    const { color, bold } = specAt(cleanItem(attrs.li) || FIRST),
      style = [bold === false && '--fl-weight:400', color && '--fl-color:' + color].filter(Boolean).join(';')
    return [
      'span',
      {
        class: 'fl-mark',
        'data-li': JSON.stringify(attrs.li),
        ...(style ? { style } : {})
      },
      markText(attrs.li)
    ]
  }
}
