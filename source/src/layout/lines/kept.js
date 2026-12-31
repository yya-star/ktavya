import { isPicture } from '../../doc/inlinepicture.js'
// מה שנשמר בחלונית בין עימוד לעימוד: כל פסקה וביאור שנמדדו, שטח המדידה, והעמודים של העימוד האחרון.
// פסקה נשארת כל עוד הצומת שלה בחיבור לא התחלף, וגם מה שמגיע אליה מבחוץ (מספור, הפניות, רשימה) אותו דבר
export class Kept {
  /** @param {string} sig כל מה שמשנה את המראה של החיבור כולו: הגדרות, גופנים, מידת התצוגה */
  constructor(sig) {
    this.sig = sig
    this.blocks = new WeakMap() // צומת → הבלוקים שלו
    this.titles = new WeakMap() // הכותרת של מפתח העניינים היא בלוק נוסף של אותו צומת
    this.lists = new WeakMap() // רשימה או ציטוט → הפסקאות שבתוכם
    this.facts = new WeakMap()
    this.ids = new WeakMap()
    this.bands = new Map()
    this.measures = new Map() // רוחב → מודד
    this.images = new Set()
    this.refs = new Map() // הפניה לעמוד: יעד → המספר, כמו בעימוד הקודם
    this.lanes = null
    this.last = null // העמודים של העימוד האחרון (flow.js)
    this.turn = 0
    this.seq = 0
    this.nodes = 0
  }

  /** מה שבתוך צומת תלוי בשאר החיבור */
  factsOf(node) {
    let f = this.facts.get(node)
    if (!f) {
      f = { notes: [], refs: [], images: [] }
      const look = n => {
        const type = n.type.name
        if (type === 'note') f.notes.push(n.attrs.id)
        else if (type === 'xref' && n.attrs.show === 'page') f.refs.push(n.attrs.to || '')
        else if (isPicture(n)) f.images.push(n.attrs.src)
      }
      look(node)
      node.descendants(look)
      this.facts.set(node, f)
    }
    return f
  }

  /** מספר קבוע לצומת */
  idOf(node) {
    if (!this.ids.has(node)) this.ids.set(node, ++this.nodes)
    return this.ids.get(node)
  }
}
