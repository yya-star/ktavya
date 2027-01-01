// @ts-check
// מבנה המחברת: מקטעים, דפים וקישורים, לפי מה שיש בתיקייה ולפי הסדר שהמשתמש קבע.
// הסדר והקישורים נשמרים בקובץ קטן בתוך התיקייה, ולכן הם עוברים איתה. הדפים עצמם הם הקבצים, ולא רשומים בו:
// קובץ שנוסף או נמחק מחוץ לרושם מופיע או נעלם לבד.

/** @typedef {{ path: string, title: string, mtime: number, skip?: string }} Page */
/** @typedef {{ path: string, title: string, state: '' | 'missing' | 'denied' }} Link */
/** @typedef {{ id: string, title: string, pages: Page[], links: Link[] }} Section */
/** @typedef {{ section: string, path: string }} SavedLink */
/** @typedef {{ format: string, v: number, sections: string[], pages: Record<string, string[]>, links: SavedLink[] }} Order */

const FORMAT = 'roshem-notebook'
const { compare } = new Intl.Collator('he', { numeric: true })
// בלי הסיומת, אחרת "דף 2.docx" בא לפני "דף.docx"
const byName = (a, b) => compare(a.replace(/\.(docx|ktav)$/i, ''), b.replace(/\.(docx|ktav)$/i, ''))
const slashes = s => s.replace(/\\/g, '/')
export const samePath = (a, b) => slashes(String(a)).toLowerCase() === slashes(String(b)).toLowerCase()
export const titleOf = name => name.replace(/^.*[\\/]/, '').replace(/\.(docx|ktav)$/i, '')

/** מה שנשאר מ־path אחרי התיקייה, או null כשהוא לא בתוכה @param {string} dir @param {string} path */
export function inside(dir, path) {
  const a = slashes(dir).replace(/\/$/, '') + '/',
    b = slashes(path)
  return b.slice(0, a.length).toLowerCase() === a.toLowerCase() ? b.slice(a.length) : null
}

/** קובץ שנכתב בגרסה חדשה יותר, או פגום, לא נדרס @param {string} text @returns {Order | null} */
export function readOrder(text) {
  const empty = { format: FORMAT, v: 1, sections: [], pages: {}, links: [] }
  if (!text) return empty
  try {
    const o = JSON.parse(text)
    if (o?.format !== FORMAT || o.v !== 1) return null
    const names = list => (Array.isArray(list) ? list.filter(x => typeof x === 'string') : [])
    return {
      ...o,
      sections: names(o.sections),
      pages: Object.fromEntries(Object.entries(o.pages || {}).map(([k, v]) => [k, names(v)])),
      links: (Array.isArray(o.links) ? o.links : []).filter(
        l => typeof l?.section === 'string' && typeof l?.path === 'string'
      )
    }
  } catch {
    return null
  }
}

/** קישור לקובץ שבמחברת נשמר ביחס אליה, כדי שיעבוד גם אחרי שהתיקייה עברה למקום אחר */
const IN = './'
/** @param {string} root @param {string} path */
export const savedPath = (root, path) => {
  const rel = inside(root, path)
  return rel == null ? path : IN + rel
}
/** @param {string} root @param {string} saved */
export const realPath = (root, saved) => {
  if (!saved.startsWith(IN)) return saved
  const sep = root.includes('\\') ? '\\' : '/'
  return root.replace(/[\\/]$/, '') + sep + saved.slice(IN.length).replace(/\//g, sep)
}

/** קודם לפי הסדר השמור, ואחריו מה שלא רשום בו @template T @param {T[]} list @param {string[]} order @param {(x: T) => string} key */
function arrange(list, order, key) {
  const at = new Map(order.map((name, i) => [name.toLowerCase(), i]))
  const place = x => at.get(key(x).toLowerCase()) ?? Infinity
  return [...list].sort((a, b) => {
    const x = place(a),
      y = place(b)
    return x === y ? byName(key(a), key(b)) : x - y
  })
}

/**
 * @param {import('./files.js').NotebookView} view @param {Order} order @param {Map<string, Link['state']>} states
 * @returns {Section[]} */
export function sectionsOf(view, order, states) {
  /** @type {Map<string, Section>} */
  const all = new Map()
  const add = id => {
    if (!all.has(id)) all.set(id, { id, title: id ? id.split('/').join(' › ') : 'דפים כלליים', pages: [], links: [] })
    return all.get(id)
  }
  for (const s of view.sections) add(slashes(s.name))
  for (const f of view.files)
    if (f.skip !== 'link' && /\.(docx|ktav)$/i.test(f.name))
      add(slashes(f.dir)).pages.push({ path: f.path, title: titleOf(f.name), mtime: f.mtime, skip: f.skip })
  const fallback = all.keys().next().value ?? ''
  for (const l of order.links) {
    const path = realPath(view.root, l.path)
    // מקטע שנמחק מחוץ לרושם: הקישורים שלו עוברים למקטע הראשון ולא נעלמים
    add(all.has(l.section) ? l.section : fallback).links.push({
      path,
      title: titleOf(path),
      state: states.get(path) ?? ''
    })
  }
  if (!all.size) add('')
  for (const s of all.values()) s.pages = arrange(s.pages, order.pages[s.id] || [], p => p.path.replace(/^.*[\\/]/, ''))
  return arrange([...all.values()], order.sections, s => s.id)
}

const fileName = path => path.replace(/^.*[\\/]/, '')

/** @param {Order} order @param {Section} section @param {string} path @param {string | null} before null – בסוף */
export function placePage(order, section, path, before) {
  const names = section.pages.map(p => fileName(p.path)).filter(n => n !== fileName(path))
  const at = before == null ? names.length : names.indexOf(fileName(before))
  names.splice(at < 0 ? names.length : at, 0, fileName(path))
  order.pages[section.id] = names
}

/** @param {Order} order @param {string} root @param {string} section @param {string} path */
export const hasLink = (order, root, section, path) =>
  order.links.some(l => l.section === section && samePath(realPath(root, l.path), path))

/** @param {Order} order @param {string} root @param {string} section @param {string} path */
export function addLink(order, root, section, path) {
  if (!hasLink(order, root, section, path)) order.links.push({ section, path: savedPath(root, path) })
}
/** @param {Order} order @param {string} root @param {string} section @param {string} path */
export function dropLink(order, root, section, path) {
  order.links = order.links.filter(l => l.section !== section || !samePath(realPath(root, l.path), path))
}

/** קובץ או תיקייה עברו ממקום למקום: כל קישור אליהם מצביע למקום החדש
 * @param {Order} order @param {string} root @param {string} from @param {string} to @returns {boolean} האם השתנה משהו */
export function followMove(order, root, from, to) {
  let changed = false
  for (const l of order.links) {
    const path = realPath(root, l.path),
      rest = samePath(path, from) ? '' : inside(from, path)
    if (rest == null) continue
    const sep = to.includes('\\') ? '\\' : '/'
    l.path = savedPath(root, rest ? to + sep + rest.replace(/\//g, sep) : to)
    changed = true
  }
  return changed
}

/** @param {Order} order @param {string} from @param {string} to */
export function renameSection(order, from, to) {
  const next = id => (id === from ? to : id.startsWith(from + '/') ? to + id.slice(from.length) : id)
  order.sections = order.sections.map(next)
  order.pages = Object.fromEntries(Object.entries(order.pages).map(([k, v]) => [next(k), v]))
  for (const l of order.links) l.section = next(l.section)
}
