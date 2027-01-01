// @ts-check
// איפה מחפשים (החיבור, הגוף, הביאורים או סוג ביאור אחד), והאפשרויות שנזכרות מפעם לפעם
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { FOLDER, hasFolder } from './findfolder.js'

/** ברירות המחדל של תיבות הסימון. רק הן נזכרות: היקף, כיוון ועיצוב שנשכחו מפעם קודמת היו מסתירים תוצאות @type {Record<string, boolean>} */
const TICKS = {
  nikud: true,
  punct: false,
  finals: false,
  word: false,
  cs: false,
  prefix: false,
  suffix: false,
  space: false,
  forms: false,
  sounds: false,
  wild: false,
  controls: false,
  regex: false
}

/** @returns {Record<string, boolean>} */
export function keptTicks() {
  const kept = userPrefs.prefs?.findTicks || {},
    out = { ...TICKS }
  for (const k of Object.keys(TICKS)) if (typeof kept[k] === 'boolean') out[k] = kept[k]
  if (out.wild) out.regex = false
  return out
}

/** @param {Record<string, any>} o */
export function keepTicks(o) {
  const changed = Object.keys(TICKS).filter(k => !!o[k] !== TICKS[k])
  userPrefs.prefs.findTicks = Object.fromEntries(changed.map(k => [k, !!o[k]]))
  userPrefs.savePrefs?.()
}

/** האם מסומן משהו שונה מברירת המחדל @param {Record<string, any>} o */
export const ticksChanged = o => Object.keys(TICKS).some(k => !!o[k] !== TICKS[k])

const SYSTEM = 'sys:'

/** סוגי הביאור שיש בחיבור, לפי הסדר שלהם @param {any} doc @param {any} meta @returns {{ id: string, name: string }[]} */
function usedSystems(doc, meta) {
  const used = new Set()
  doc.descendants(node => {
    if (node.type.name === 'note') used.add(node.attrs.sys)
  })
  return (meta?.systems || []).filter(s => used.has(s.id))
}

/** רשימת ההיקפים, מחדש לפי החיבור הנוכחי. סוג ביאור שאין בחיבור הזה חוזר לחיבור כולו
 * @param {HTMLSelectElement} select @param {string} scope @returns {string} ההיקף שנשאר */
export function fillScopes(select, scope) {
  const systems = usedSystems(docState.view.state.doc, docState.meta)
  // בפתיחה של הרשימה עצמה לא נוגעים בה, אלא אם נוסף או הוסר משהו
  const folder = hasFolder(),
    key = JSON.stringify([folder, systems.map(s => [s.id, s.name])])
  if (select.dataset.systems === key) {
    select.value = scope
    return scope
  }
  select.dataset.systems = key
  const option = (value, label) => el('option', { value }, label)
  select.replaceChildren(
    option('doc', 'בחיבור הנוכחי'),
    option('sel', 'בקטע המסומן'),
    option('body', 'רק בגוף'),
    option('notes', 'רק בביאורים'),
    ...(systems.length > 1
      ? [el('optgroup', { label: 'רק בסוג ביאור אחד' }, ...systems.map(s => option(SYSTEM + s.id, s.name)))]
      : []),
    option('tabs', 'בכל החיבורים הפתוחים'),
    option('all', 'גם בטיוטות השמורות במחשב'),
    ...(folder ? [option(FOLDER, 'בכל הקבצים שבתיקייה')] : [])
  )
  select.value = scope
  if (select.value !== scope) select.value = 'doc'
  return select.value
}

/** @param {string} scope */
export const inNotes = scope => scope !== 'body'

/** מהתוצאות – רק אלה שבהיקף @param {any} doc @param {any[]} hits @param {string} scope */
export function inScope(doc, hits, scope) {
  if (scope === 'notes') return hits.filter(h => h.nid)
  if (!scope.startsWith(SYSTEM)) return hits
  const sys = scope.slice(SYSTEM.length),
    ids = new Set()
  doc.descendants(node => {
    if (node.type.name === 'note' && node.attrs.sys === sys) ids.add(node.attrs.id)
  })
  return hits.filter(h => ids.has(h.nid))
}
