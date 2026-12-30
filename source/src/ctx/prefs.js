// צמצום זמני בחלון צר לא משנה את הערך הנשמר לדיסק, גם כשנשמרת העדפה אחרת.
const temporary = new WeakMap()

export function useTemporaryPref(prefs, key, value) {
  const map = temporary.get(prefs) || new Map()
  if (!map.has(key)) map.set(key, { original: prefs[key], value })
  temporary.set(prefs, map)
  prefs[key] = value
}

export function acceptPref(prefs, key) {
  return temporary.get(prefs)?.delete(key) || false
}

export function persistentPrefs(prefs) {
  const map = temporary.get(prefs)
  if (!map?.size) return prefs
  const result = { ...prefs }
  for (const [key, entry] of map) if (prefs[key] === entry.value) result[key] = entry.original
  return result
}

// העדפות אישיות (נטענות ונשמרות ב־main.js)
export const userPrefs = {
  prefs: null, // העדפות אישיות
  prefsFixed: null, // מה תוקן בהעדפות בטעינה (main.js)
  savePrefs: null // שמירת ההעדפות (main.js)
}
