// המראה של תבנית "משנה ברורה": שורה אחרונה במרכז בפנים ובביאורים, הזחת שורה שנייה בביאור הארוך, וכותרת עליונה עם
// הסימן, שם הספר ומספר העמוד. חל על תבנית שנבחרת מעכשיו; פריסה שכבר שמורה בחיבור נשארת כמו שהיא.
// prefs.mbLook (הגדרות › למפתחים): 'plain' – בלי מראה הדפוס (mbPrint), 'off' – התבנית כמו שהייתה לפני שניהם.
import { bodyStyle } from './bodylook.js'
import { userPrefs } from '../ctx/prefs.js'
import { setZones } from './headers.js'
import { addTextStyle, freeName } from './textstyles.js'

export const mbLookOn = () => userPrefs.prefs?.mbLook !== 'off'
const printOn = () => mbLookOn() && userPrefs.prefs?.mbLook !== 'plain'

// בכל מדור השורה האחרונה במרכז: ברצף – השורה שבה הוא נגמר בעמוד ובסוף הסימן. הארוך – כל ביאור פסקה משלו: שורה אחרונה במרכז,
// והשורה השנייה מתחת למילה שאחרי האות. הערות השוליים מתחת לקו, כדי שלא ייראו כהמשך של הביאורים
export const MB_NOTES = {
  x1: { lastCenter: 'run' },
  x2: { lastCenter: true, indent2: 'label' },
  x3: { lastCenter: 'run' },
  x4: { lastCenter: 'run', sep: 'full' },
  x5: { lastCenter: true },
  x6: { lastCenter: true }
}
const HEAD = '◆  {שם}  ◆'

// המידות של ספר מודפס: שמות הביאורים גדולים מהטקסט פי חצי בערך, רווח צר בין הטורים, והביאור הארוך יורד שתי שורות
// מתחת לקצר לפני שהוא מתרחב לרוחב העמוד
const NAME_PART = 1.45,
  PRINT_GAP = 3.5,
  PRINT_NOTES = 2, // בין ביאור לביאור שלא ברצף
  PRINT_LINES = 2

/** מראה הדפוס בפריסה: מופעל או מוסר. מידה שהמשתמש קבע נשארת */
export function mbPrint(L, on) {
  const B = L.body,
    at = id => L.sections.find(s => s.id === id),
    gate = at('x3')
  if (on) {
    B.titleSize ??= Math.round(NAME_PART * (at('x1')?.fontSize || 10.5))
    B.pairGap ??= PRINT_GAP
    B.pairLines ??= PRINT_LINES
    B.noteGap ??= PRINT_NOTES
    if (gate) Object.assign(gate, { columns: 1, sep: gate.sep || 'name' })
    B.print = true
    return L
  }
  for (const k of ['titleSize', 'pairLines', 'print']) delete B[k]
  if (B.pairGap === PRINT_GAP) delete B.pairGap
  if (B.noteGap === PRINT_NOTES) delete B.noteGap
  if (gate?.sep === 'name') delete gate.sep
  if (gate) gate.columns = 2
  return L
}

/** פריסה חדשה של התבנית מקבלת את המראה. מה שכבר נקבע בה נשאר */
export function mbLayoutLook(L) {
  if (L?.template !== 'mb' || !mbLookOn()) return L
  L.look = 'mb'
  L.body.lastCenter ??= true
  L.body.lastHeads ??= true
  for (const s of L.sections) for (const [k, v] of Object.entries(MB_NOTES[s.id] || {})) s[k] ??= v
  const P = L.page
  if (!P.hfZones && P.header && (P.headerText || 'auto') === 'auto') {
    P.hdrDiffOddEven = true
    P.hfSize ??= 13
    setZones(P, {
      top: { odd: ['{כותרת 2}', HEAD, '{עמוד}'], even: ['{עמוד}', HEAD, '{כותרת 2}'] },
      bottom: { odd: ['', '', ''], even: ['', '', ''] }
    })
  }
  return printOn() ? mbPrint(L, true) : L
}

/** חיבור חדש נוצר עם הפריסה של משנה ברורה גם כשכותבים בו מסמך רגיל; המראה חל רק כשהתבנית נבחרת.
 *  מחזיר true כשזו הבחירה הראשונה שלה בחיבור */
export function startMbLook(meta) {
  if (meta.layout?.look !== 'wait' || meta.layout.mine || meta.layout.template !== 'mb' || !mbLookOn()) return false
  meta.layout.page.header = true // במסמך רגיל חדש אין כותרת עליונה (doc/notetypes.js)
  mbLayoutLook(meta.layout)
  return true
}

/** הסגנונות של חיבור חדש בתבנית: סגנונות טקסט לדברי השו״ע, הרמ״א והמפרש, אות הסעיף עם נקודה ("ו. פרשת..."),
 *  ושם ההלכות במרכז מתחת לסימן.
 *  @param {any} meta @param {any} [doc] חיבור שכבר נכתבו בו סעיפים לא מקבל פתאום מספור */
export function mbStyles(meta, doc = null) {
  const body = bodyStyle(meta)
  for (const st of [
    { name: 'שולחן ערוך', bold: true },
    { name: 'הגהת הרמ״א', font: 'David Libre', size: body.size - 1, bold: true },
    { name: 'דברי המפרש', font: 'Noto Rashi Hebrew', size: body.size - 1 }
  ])
    if (freeName(meta, st.name)) addTextStyle(meta, st)
  let seifim = false,
    titles = false
  doc?.descendants(n => {
    if (n.attrs.style === 'seif') seifim = true
    if (n.type.name === 'heading' && n.attrs.level === 3) titles = true
    return !n.isTextblock
  })
  const seif = meta.styles.para.seif
  // המספור מתחיל מחדש בכל סימן, ולא בכותרת שבתוך הסימן
  if (seif && !seif.num && !seifim) Object.assign(seif, { num: 'heb-dot', numReset: 2 })
  // הסעיפים הם פסקאות, ולכן כותרת 3 היא שם ההלכות שמתחת לכותרת הסימן
  const h3 = meta.styles.heading[3]
  if (h3?.num === 'seif' && !titles) Object.assign(h3, { num: 'none', align: 'center' })
}
