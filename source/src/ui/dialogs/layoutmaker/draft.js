// הטיוטה של יוצר התבניות: עותק של עימוד, נפרד מהחיבור הפתוח, עם ביטול וחזרה.
// meta היא מעטפת שנראית כמו נתוני חיבור, כדי ששורות ההגדרה של חלון "הגדרות עימוד" יפעלו גם על הטיוטה.
import { clone } from '../../../util.js'
import { centerLastLines } from '../../../doc/lastlines.js'
import { ensureSystemsAssigned, namedTitles, readyLayout, templateList } from '../../../doc/model.js'
import { PRINTED_PAGES } from '../../../doc/readypages.js'
import { mbLayoutLook } from '../../../doc/mblook.js'
import { lookOfRecord } from '../../../doc/layoutstyle.js'
import { lookOf, replaceLook, setLook } from '../../../doc/looks.js'
import { MINE, layoutFromRecord } from '../../../doc/mylayout.js'
import { freeName, myLayoutById } from '../../../io/layoutstore.js'
import { fitKind } from './parts.js'

const MAX_UNDO = 100

/** @param {any} source @param {string | null} [editId] תבנית שמורה שמתחילים ממנה @param {boolean} [own] להתחיל מהעימוד של החיבור */
export function makeDraft(source, editId, own = false) {
  const { title } = source,
    systems = clone(source.systems)
  const meta = { title, systems, styles: clone(source.styles), settings: clone(source.settings || {}), layout: null }
  // styled – לשמור בתבנית גם את המראה: גופנים, כותרות וציונים
  const st = { base: '', name: '', styled: true },
    docLook = lookOf(meta)
  let last = null,
    nameField = null,
    undo = [],
    redo = [],
    fresh = ''

  const layoutFor = key => {
    if (key === 'doc') {
      const L = clone(source.layout)
      delete L.ready
      return L
    }
    if (key.startsWith(MINE)) return layoutFromRecord(myLayoutById(key.slice(MINE.length)), systems)
    const L = mbLayoutLook(readyLayout(key, systems))
    if (key !== 'mb') centerLastLines(L)
    delete L.ready
    // גודל הדף של החיבור, חוץ מתבנית שהמידות שלה נלקחו מספר מודפס
    if (PRINTED_PAGES[key]) return L
    const { size, w, h } = source.layout.page
    Object.assign(L.page, { size, w, h })
    return L
  }
  const pack = () => JSON.stringify({ ...st, layout: meta.layout, look: lookOf(meta) })
  const load = ({ text, base }) => {
    fresh = base
    const { layout, look, ...rest } = JSON.parse(text)
    meta.layout = layout
    replaceLook(meta, look)
    Object.assign(st, rest)
  }
  /** מתחילים מעימוד אחר: 'doc', תבנית קבועה או תבנית אישית */
  function start(key) {
    meta.layout = layoutFor(key)
    if (key !== 'doc') namedTitles(meta)
    ensureSystemsAssigned(meta)
    replaceLook(meta, docLook)
    const rec = key.startsWith(MINE) && myLayoutById(key.slice(MINE.length)),
      look = rec ? lookOfRecord(rec) : PRINTED_PAGES[key]?.look
    if (look) setLook(meta, look)
    st.styled = !rec || !!look
    st.base = key
    st.name = freeName(
      meta.layout.mine?.name ||
        (key === 'doc' ? 'העימוד שלי' : (templateList().find(t => t[0] === key)?.[1].name || 'תבנית') + ' – שלי')
    )
    commit(null, true)
  }
  /** אחרי כל שינוי: סוג המנוע מתאים למקומות המדורים, והמצב הקודם נשמר לביטול */
  function commit(field = null, reset = false) {
    meta.layout.template = fitKind(meta.layout)
    const now = pack()
    if (reset) fresh = now
    if (now === last?.text && fresh === last.base) return false
    // הקלדה רצופה בשדה השם היא שינוי אחד. לכל טיוטה נשמר גם המצב שלפני העריכה.
    if (last && (!field || field !== nameField)) undo.push(last)
    nameField = field
    if (undo.length > MAX_UNDO) undo.shift()
    redo = []
    last = { text: now, base: fresh }
    return true
  }
  const step = (from, to) => {
    if (!from.length) return false
    to.push(last)
    last = from.pop()
    nameField = null
    load(last)
    return true
  }
  const mine = source.layout.mine
  start(editId ? MINE + editId : !own && mine && myLayoutById(mine.id) ? MINE + mine.id : 'doc')
  return {
    meta,
    st,
    start,
    commit,
    undo: () => step(undo, redo),
    redo: () => step(redo, undo),
    canUndo: () => undo.length > 0,
    canRedo: () => redo.length > 0,
    /** יש שינויים שיאבדו בסגירה */
    changed: () => pack() !== fresh
  }
}
