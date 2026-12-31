// @ts-check
// "מה עלול להשתנות ב־Word" – רשימה קצרה בחלון הייצוא (io/fileops/export.js), לפי החיבור ולפי הבחירות בחלון.
// רק דברים שבאמת לא עוברים כמו שהם; לא אזהרות כלליות.
import { TEMPLATES } from '../../doc/model.js'
import { HINT_KEYS } from '../../doc/wordhints.js'
import { isNative } from '../shapes/write.js'
import { decorOf, isOrnament } from '../../doc/pagedecor.js'

/**
 * @param {import('prosemirror-model').Node} doc
 * @param {any} meta
 * @param {Record<string, string>} modes מערכת הערות → end | footnote | endnote | inline | omit
 * @returns {string[]}
 */
export function docxRisks(doc, meta, modes = {}) {
  const out = []
  const S = meta.settings || {}
  const printLayout = S.printLayout === true && !meta.word && !meta.leaflet && S.plPaginate !== 'template'
  const tpl = meta.layout?.template
  if (meta.leaflet) out.push('העלון: המסגרות והטורים של העלון לא עוברים כמו שהם – ב־Word הטקסט רציף.')
  else if (!printLayout && tpl && tpl !== 'regular')
    out.push(
      `העימוד התורני (${TEMPLATES[tpl]?.name || tpl}) לא עובר ל־Word: שם הגוף רציף, והביאורים לפי מה שבחרת למטה.`
    )
  let paraCols = 0,
    sections = 0
  doc.forEach(n => {
    if (n.type.name === 'section_break') sections++
    if ((n.type.name === 'paragraph' || n.type.name === 'heading') && n.attrs.cols) paraCols++
  })
  if (paraCols)
    out.push(
      (paraCols === 1
        ? 'פסקה אחת עם מספר טורים משלה תהיה ב־Word מקטע נפרד'
        : `${paraCols} פסקאות עם מספר טורים משלהן יהיו ב־Word מקטעים נפרדים`) + ', ו־Word יאזן את הטורים בדרכו.'
    )
  const asFoot = meta.systems.filter(s => modes[s.id] === 'footnote')
  const asEnd = meta.systems.filter(s => modes[s.id] === 'endnote')
  if (asFoot.length > 1)
    out.push(`ב־Word יש סדרת הערות שוליים אחת: ${asFoot.map(s => s.name).join(', ')} – ימוספרו יחד.`)
  if (asEnd.length > 1) out.push(`ב־Word יש סדרת הערות סיום אחת: ${asEnd.map(s => s.name).join(', ')} – ימוספרו יחד.`)
  const perHeading = [...asFoot, ...asEnd].filter(s => /^h\d/.test(s.reset || ''))
  if (perHeading.length)
    out.push(
      `ב־Word אין מספור הערות שמתחיל מחדש בכל כותרת: ${perHeading.map(s => s.name).join(', ')} – ימוספרו ברצף. אפשר לבחור "בכל מקטע".`
    )
  let floating = 0,
    flat = 0
  doc.descendants(n => {
    if (n.type.name !== 'image') return
    if (n.attrs.cap && n.attrs.wrap === 'around') floating++
    if (n.attrs.shape && !isNative(n.attrs)) flat++
  })
  if (flat)
    out.push(
      'חלק מהצורות והתרשימים נשמרים ב־Word כתמונה, למשל תרשים מסובב או צורה הפוכה שיש בה טקסט. כשהקובץ חוזר לרושם אפשר לערוך אותם שוב.'
    )
  if (floating) out.push('כיתוב ממוספר של תמונה שהטקסט עוטף אותה נשמר ב־Word כטקסט חלופי, ולא יופיע ברשימת האיורים שם.')
  const H = meta.styles?.heading || {},
    cs = meta.layout?.chapterStart
  if (
    Object.values(H).some(h => h?.startOn === 'odd' || h?.startOn === 'even') ||
    (cs && (cs.mode === 'odd' || cs.mode === 'even'))
  )
    out.push('כותרות שמתחילות בעמוד אי־זוגי או זוגי יתחילו ב־Word בעמוד חדש – לא בהכרח אי־זוגי או זוגי.')
  let nestedWord = 0
  doc.descendants((n, _p, parent) => {
    if (n.type.name === 'note' && parent?.type.name === 'note') {
      const m = modes[n.attrs.sys]
      if (m === 'footnote' || m === 'endnote') nestedWord++
    }
  })
  if (nestedWord)
    out.push(
      'ב־Word אין הערה בתוך הערה: ' +
        (nestedWord === 1 ? 'ביאור מקונן אחד ייכתב' : `${nestedWord} ביאורים מקוננים ייכתבו`) +
        ' בסוגריים בתוך הביאור שמעליו.'
    )
  const omitted = meta.systems.filter(s => modes[s.id] === 'omit')
  if (omitted.length) out.push('לא ייכללו בקובץ: ' + omitted.map(s => s.name).join(', ') + '.')
  if (sections && !printLayout && tpl !== 'regular' && !meta.leaflet)
    out.push('מעברי המקטע נשמרים, אבל ההגדרות שלהם לפי העימוד התורני לא עוברות.')
  const P = meta.layout?.page || {}
  if (P.pageNumFmt === 'daf' && P.pageNum && P.pageNum !== 'none')
    out.push('מספור דף ועמוד (ב. ב:) יהיה ב־Word מספור רגיל באותיות; כשהקובץ חוזר לרושם הוא חוזר כמו שהיה.')
  if (meta.word && isOrnament(decorOf(meta).border?.style))
    out.push('המסגרת המעוטרת של העמודים תהיה ב־Word קו כפול; כשהקובץ חוזר לרושם היא חוזרת כמו שהייתה.')
  // עיצוב פסקה שאין לו מקבילה ב־Word: נשמר בקובץ לרושם, ו־Word מציג קירוב (doc/wordhints.js)
  if (!meta.word) {
    const P = meta.styles?.para || {}
    let look = false
    doc.descendants(n => {
      if (look) return false
      if (n.type.name !== 'paragraph') return true
      const st = P[n.attrs.style || S.defaultStyle] || P.body || {}
      look = HINT_KEYS.some(k => k !== 'capLook' && (n.attrs[k] ?? st[k]) != null && (n.attrs[k] ?? st[k]) !== false)
      return false
    })
    if (look)
      out.push(
        'הזחת שורה שנייה, שורה אחרונה במרכז ועוד: Word מציג אותן בקירוב (הזחה תלויה או פסקה רגילה); כשהקובץ חוזר לרושם הן חוזרות כמו שהיו.'
      )
  }
  return out
}
