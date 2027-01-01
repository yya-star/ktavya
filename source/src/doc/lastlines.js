// השורה האחרונה במרכז היא ברירת המחדל בכל תבנית: בטקסט, בכותרות ובכל סוגי ההערות. נקבע בפריסה חדשה בלבד;
// פריסה שכבר שמורה בחיבור נשארת כמו שהיא. בפריסת הדפסה זה לא חל. העימוד הבסיסי נבנה ממנה, ולכן הבחירה שלו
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

/** הערך של המדור הוא ברירת המחדל של התבנית, ולא בחירה @param {any} L @param {any} sec */
export const byTemplate = (L, sec) => !!L.body.lastHeads && sec.lastCenter === lastOf(sec)
