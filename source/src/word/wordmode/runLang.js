// @ts-check
// שפת ההגהה של ריצה במסמך Word: העורך מכיר רק חלק מ־w:lang (הטקסט מימין לשמאל: יידיש ואנגלית) ואת w:noProof, ולכן בשינוי
// עיצוב משתנה רק מה שהמשתמש קבע, והשפות האחרות שבקובץ נשארות
import { langFrom } from '../../doc/textlang.js'

/** מאפייני ריצה לפי הסדר ש־Word דורש */
export const RUN_ORDER =
  'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange'.split(
    ' '
  )

/** @param {Element} props @param {string} name */
const child = (props, name) => [...props.children].find(c => c.localName === name)
/** @param {Element} el @param {string} name */
const attr = (el, name) => el.getAttributeNS(el.namespaceURI, name)
/** @param {Element} props @param {string} name */
const isOn = (props, name) => {
  const el = child(props, name)
  return !!el && !/^(0|false|off)$/.test(attr(el, 'val') || '')
}
/** השפה כמו שהעורך קורא אותה, גם מתחת ל"בלי בדיקת איות" @param {Element} props */
const shown = props =>
  langFrom(
    n => child(props, n),
    attr,
    () => false
  )

/** מאפיינים שהעורך לא קרא: מסמך שנפתח בגרסה שעוד לא הציגה את השפה @param {{ runLang?: boolean }} pkg */
export const unseenLang = pkg => (pkg.runLang ? [] : ['lang', 'noProof'])

/** @param {Element} old המאפיינים שבקובץ @param {Element} made המאפיינים מהעורך, שאליהם נכנס מה שלא השתנה */
export function keepLang(old, made) {
  const was = child(old, 'lang'),
    now = child(made, 'lang'),
    quiet = isOn(made, 'noProof')
  // כיבוי מפורש מול הסגנון נשאר
  const proof = child(old, 'noProof')
  if (proof && !quiet && !isOn(old, 'noProof')) put(made, /** @type {Element} */ (proof.cloneNode(true)))
  if (!was) return
  const kept = /** @type {Element} */ (was.cloneNode(true))
  // אותה שפה, אולי בניב אחר (en-GB): לא השתנתה
  const same = now && shown(made) === shown(old) && (shown(old) || /^he/i.test(attr(was, 'bidi') || ''))
  if (now && !same) for (const a of [...now.attributes]) kept.setAttributeNS(a.namespaceURI, a.name, a.value)
  // הסימון הוסר. כשהיה "בלי בדיקת איות" השפה שמתחתיו לא הוצגה, והיא נשארת
  else if (!now && shown(old) && !quiet && !isOn(old, 'noProof')) kept.removeAttributeNS(was.namespaceURI, 'bidi')
  now?.remove()
  if (kept.attributes.length) put(made, kept)
}

/** @param {Element} props @param {Element} el */
function put(props, el) {
  const order = RUN_ORDER.indexOf(el.localName)
  props.insertBefore(el, [...props.children].find(c => RUN_ORDER.indexOf(c.localName) > order) || null)
}
