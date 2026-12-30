// @ts-check
// מאפיינים שנוספו לסכמה אחרי שכבר נשמרו קבצים. כל עוד המאפיין בערך ברירת המחדל הוא לא נכתב לקובץ ולא נכנס
// לחתימות של מסמך Word. כך פסקה שלא נערכה נשארת זהה למקור, וגרסה קודמת של רושם פותחת קובץ שלא השתמש בחידוש.
// שימוש בסכמה:  attrs: { ...existing, ...late('image', { rot: { default: 0 } }) }

/** @type {Map<string, Map<string, any>>} */
const registry = new Map()

/** רישום מאפיינים חדשים של צומת (או כמה צמתים) או של סימן; מחזיר אותם לשילוב בסכמה
 * @template {Record<string, {default: any}>} T
 * @param {string | string[]} types @param {T} attrs @returns {T} */
export function late(types, attrs) {
  for (const type of [types].flat()) {
    const known = registry.get(type) || new Map()
    for (const [name, spec] of Object.entries(attrs)) known.set(name, spec.default)
    registry.set(type, known)
  }
  return attrs
}

/** המאפיינים בלי חידושים שלא נעשה בהם שימוש
 * @param {string} type @param {any} attrs */
export function slimAttrs(type, attrs) {
  const known = registry.get(type)
  if (!known || !attrs) return attrs
  return Object.fromEntries(
    Object.entries(attrs).filter(([name, value]) => !known.has(name) || known.get(name) !== value)
  )
}

/** צומת או סימן בצורת JSON, על כל תוכנו @param {any} json @returns {any} */
export function slimJSON(json) {
  if (Array.isArray(json)) return json.map(slimJSON)
  if (!json || typeof json !== 'object' || !json.type) return json
  const out = { ...json }
  if (json.attrs) out.attrs = slimAttrs(json.type, json.attrs)
  // לצומת שכל המאפיינים שלו חדשים לא היה קודם שדה attrs
  if (json.attrs && !Object.keys(out.attrs).length) delete out.attrs
  if (json.content) out.content = json.content.map(slimJSON)
  if (json.marks) out.marks = json.marks.map(slimJSON)
  return out
}
