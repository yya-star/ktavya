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
  /** @type {Record<string, any>} */
  const out = {}
  for (const name in attrs) if (!known.has(name) || known.get(name) !== attrs[name]) out[name] = attrs[name]
  return out
}

/** לחתימות של מסמך Word: צבע או גופן שבא מהערכה של המסמך (ref) נחתם לפי ההפניה, ולא לפי מה שהיא נותנת עכשיו. כך החלפת הערכה
 * אינה עריכה של הפסקה. סימן שההפניה שלו מתחילה ב־= רק מציג את מה שכבר כתוב בקובץ (word/wordmode/ownLook.js), והוא לא נחתם כלל
 * @param {any} json תוצאה של slimJSON, והיא מתוקנת במקומה @returns {any} */
export function byRef(json) {
  if (Array.isArray(json)) json.forEach(byRef)
  else if (json) {
    if (json.marks?.some(isShownOnly)) {
      json.marks = json.marks.filter(mark => !isShownOnly(mark))
      if (!json.marks.length) delete json.marks
      json.bare = true
    }
    for (const mark of json.marks || (json.attrs?.ref && !json.content ? [json] : []))
      if (mark.attrs?.ref && LINKED.has(mark.type)) mark.attrs = { ref: mark.attrs.ref }
    if (json.content) {
      byRef(json.content)
      if (json.content.some(part => part.bare)) json.content = joined(json.content)
    }
  }
  return json
}
const LINKED = new Set(['color', 'font'])
/** @param {any} mark סימן, או הצורה שלו ב־JSON */
export const isShownOnly = mark => String(mark.attrs?.ref || '').startsWith('=')
/** הטקסט בלי החלוקה שסימן כזה עשה בו @param {any[]} content */
function joined(content) {
  const out = []
  for (const { bare, ...part } of content) {
    const last = out.at(-1)
    if (part.type === 'text' && last?.type === 'text' && JSON.stringify(part.marks) === JSON.stringify(last.marks))
      last.text += part.text
    else out.push(part)
  }
  return out
}

/** צומת או סימן בצורת JSON, על כל תוכנו. json – תוצאה חדשה של toJSON, והיא מתוקנת במקומה: החיבור כולו עובר כאן בכל
 * שמירה של הטיוטה @param {any} json @returns {any} */
export function slimJSON(json) {
  if (Array.isArray(json)) {
    for (const part of json) slimJSON(part)
    return json
  }
  if (!json || typeof json !== 'object' || !json.type) return json
  if (json.attrs) {
    json.attrs = slimAttrs(json.type, json.attrs)
    // לצומת שכל המאפיינים שלו חדשים לא היה קודם שדה attrs
    if (!Object.keys(json.attrs).length) delete json.attrs
  }
  if (json.content) slimJSON(json.content)
  if (json.marks) slimJSON(json.marks)
  return json
}
