// @ts-check
/** @typedef {{name:string, disk?:boolean,path?:string,isSameEntry?:(other:object)=>Promise<boolean>}} TargetIdentity */

// The desktop host can receive the same Windows path from the picker and
// from the Open With command with different case or separator spelling.
/** @param {string} path */
function windowsPath(path) {
  return /^(?:[A-Za-z]:[\\/]|[\\/]{2})/.test(path) ? path.replaceAll('/', '\\').toLowerCase() : null
}

// ידית של הדפדפן ונתיב של המפעיל אינם בהכרח באותו מרחב שמות.
/** @param {TargetIdentity} a @param {TargetIdentity} b @returns {Promise<boolean|null>} */
export async function sameTarget(a, b) {
  if (!a || !b) return null
  if (a === b) return true
  if (!!a.disk !== !!b.disk) return null
  if (a.disk && a.path && b.path) {
    const path = windowsPath(a.path)
    if (path && path === windowsPath(b.path)) return true
  }
  try {
    if (a.isSameEntry) return (await a.isSameEntry(b)) === true
    if (b.isSameEntry) return (await b.isSameEntry(a)) === true
  } catch {
    return null
  }
  if (a.disk && a.path && b.path) return a.path === b.path
  return null
}

// השריון נשאר גלוי לאורך בדיקות הזהות האסינכרוניות. מי שבא אחר כך משווה לכל השריונים
// שלפניו, ולא להפך.
const pending = new Set()
/** @param {TargetIdentity} target */
export async function reserveTarget(target) {
  const previous = [...pending]
  const entry = { target }
  pending.add(entry)
  const release = () => pending.delete(entry)
  for (const other of previous) {
    if (await sameTarget(target, other.target)) {
      release()
      throw new Error('מתבצעת שמירה אחרת לאותו קובץ. נסו שוב לאחר סיומה.')
    }
  }
  return release
}
