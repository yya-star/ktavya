// @ts-check
// אילו גיבויים אוטומטיים נשארים. אלה שנוצרים ביום עבודה אחד לא דוחקים את כל הקודמים: טעות שמתגלה אחרי שבועות
// כבר נמצאת בכל הגיבויים האחרונים, ורק ישן מהם יכול להחזיר את מה שנמחק
const LAST = 15,
  DAYS = 30

/** הגיבויים שאפשר למחוק. נשארים: האחרונים, האחרון של כל יום בימים האחרונים שיש בהם גיבוי, האחרון של כל חודש, והראשון
 * @param {any[]} list פרטי הגיבויים, מהישן לחדש @returns {any[]} */
export function surplusVersions(list) {
  const days = new Set(),
    months = new Set(),
    out = []
  for (let i = list.length - 1; i >= 0; i--) {
    const at = new Date(list[i].time),
      month = at.getFullYear() + '-' + at.getMonth(),
      day = month + '-' + at.getDate()
    const keep = list.length - i <= LAST || (!days.has(day) && days.size < DAYS) || !months.has(month) || i === 0
    if (!keep) {
      out.push(list[i])
      continue
    }
    days.add(day)
    months.add(month)
  }
  return out
}
