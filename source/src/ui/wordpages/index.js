// @ts-check
// "עמודי Word" – אפשרות שלישית בחלון הכתיבה, ליד "רציף" ו"עמודים": העמודים מחושבים במנוע של WordCraft (view.js).
// כאן: מתי היא מוצגת, וחזרה לדפים הרגילים כשהמנוע לא הצליח. המסמך עצמו לא משתנה במעבר.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { closeNote } from '../../editor/notes.js'
import { isHugeDoc } from '../../io/fileops/tabs.js'
import { source } from './engine.js'

/** לשוניות שהמנוע לא הצליח להציג @type {WeakSet<object>} */
const refused = new WeakSet()
/** לשוניות שכבר נבדק אם להציע בהן את התצוגה בגלל הגודל @type {WeakSet<object>} */
const asked = new WeakSet()

/** אפשר להציע את התצוגה במסמך הפתוח */
export const wordPagesOffered = () => !!docState.meta?.word && source.ready()
/** המנוע כבר נכשל במסמך הפתוח */
export const wordPagesRefused = () => refused.has(docState.tab)
/** העורך של המסמך הפתוח מוצג כ"עמודי Word" */
export const wordPagesOn = () => userPrefs.prefs.wordPages === true && wordPagesOffered() && !refused.has(docState.tab)

/** מעבר אל "עמודי Word" ובחזרה @param {boolean} on */
export function chooseWordPages(on) {
  if (!wordPagesOffered() || on === wordPagesOn()) return
  if (on) refused.delete(docState.tab)
  asked.add(docState.tab)
  userPrefs.prefs.wordPages = on
  userPrefs.savePrefs()
  if (docState.activeInner && !docState.activeInner.isDesk) closeNote(docState.activeInner)
  services.ui.applyLayout()
  docState.view?.focus()
}

/** במסמך Word גדול הכתיבה ב"דפים" איטית, וכאן מהירה. מציעים פעם אחת לכל מסמך */
function offerForHuge() {
  const { tab, view } = docState
  if (!tab || asked.has(tab) || !wordPagesOffered()) return
  asked.add(tab)
  if (!isHugeDoc(tab, view?.state.doc)) return
  services.toast(
    'המסמך גדול מאוד, ולכן הכתיבה ב"עמודים" איטית. ב"עמודי Word" היא מהירה יותר.',
    [{ label: 'מעבר ל"עמודי Word"', run: () => docState.tab === tab && chooseWordPages(true) }],
    12000
  )
}

export class WordPagesHost {
  /** @param {any} ws */
  constructor(ws) {
    this.ws = ws
    /** @type {import('./view.js').WordPages | null} */
    this.view = null
    this.tab = null
  }

  /** נקרא בכל שינוי של התצוגה או של הלשונית (Workspace.applyLayout) */
  sync() {
    const on = wordPagesOn()
    document.body.classList.toggle('wordpages', on)
    if (this.tab && (!on || this.tab !== docState.tab)) this.close()
    if (on && !this.tab) void this.open()
    else this.view?.resized()
    if (!on) setTimeout(offerForHuge)
  }
  close() {
    this.view?.close()
    this.view = this.tab = null
  }
  async open() {
    const tab = (this.tab = docState.tab)
    try {
      const { WordPages } = await import('./view.js')
      if (this.tab !== tab) return
      this.view = new WordPages(this.ws, e => this.giveUp(tab, e))
      await this.view.open()
    } catch (e) {
      this.giveUp(tab, e)
    }
  }
  /** המנוע נכשל: העורך עצמו לא נפגע, ולכן ממשיכים באותו מקום בדפים הרגילים @param {any} tab @param {unknown} e */
  giveUp(tab, e) {
    if (this.tab !== tab) return
    console.error(e)
    services.logError?.(e, 'wordpages')
    refused.add(tab)
    asked.add(tab)
    services.ui.applyLayout()
    services.toast('"עמודי Word" לא הצליחה להציג את המסמך הזה. הוא מוצג ב"עמודים", ודבר לא השתנה בו.')
  }
}
