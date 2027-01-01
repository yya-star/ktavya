// השורה האחרונה במרכז היא ברירת המחדל בכל תבנית: בטקסט, בכותרות ובכל סוגי ההערות. נקבע בפריסה חדשה בלבד;
// פריסה שכבר שמורה בחיבור נשארת כמו שהיא. העימוד הבסיסי ודפי הכתיבה לא הולכים לפי תבנית, ולכן הבחירה שלהם
// בהגדרות של החיבור: settings.basicLast. היא נקבעת בחיבור חדש וכשבוחרים "עימוד בסיסי" ברשימה

/** הערך של מדור: בהערות שברצף – סוף הרצף, כדי שיישארו באותה שורה @param {any} sec */
const lastOf = sec => (sec.runIn && !sec.indent2 ? 'run' : true)

/** פריסה חדשה. מה שהתבנית כבר קבעה נשאר @param {any} L */
export function centerLastLines(L) {
  L.body.lastCenter ??= true
  L.body.lastHeads ??= true
  for (const s of L.sections) if (s.position !== 'hidden') s.lastCenter ??= lastOf(s)
  return L
}

/** "עימוד בסיסי" נבחר: ברירת המחדל, אלא אם המשתמש כבר קבע אחרת @param {any} meta */
export const basicChosen = meta => {
  meta.settings.plPaginate = 'basic'
  meta.settings.basicLast ??= true
}

/** דפי הכתיבה בפריסת הדפסה: כמו העימוד שנבחר. במסמך Word הם נראים כמו ב־Word @param {any} meta */
export function writingLast(meta) {
  const S = meta.settings || {},
    body = meta.layout?.body
  if (!S.printLayout || meta.word || meta.leaflet) return false
  return S.plPaginate === 'template' ? !!body?.lastCenter && !!body.lastHeads : !!S.basicLast
}

/** הערך של המדור הוא ברירת המחדל של התבנית, ולא בחירה @param {any} L @param {any} sec */
export const byTemplate = (L, sec) => !!L.body.lastHeads && sec.lastCenter === lastOf(sec)
