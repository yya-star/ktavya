// @ts-check
// "עמודי Word": הקלדה, מחיקה, Enter וחיבור פסקאות נכתבים ישר למסמך שבמנוע, והעמוד מתעדכן מיד גם בספר גדול.
// כל שינוי אחר (עיצוב, הערה, טבלה) עובר דרך כתיבת הקובץ מחדש.
import { ReplaceStep } from 'prosemirror-transform'
import { THING, holdsRows, spotsOf } from './places.js'

/**
 * @typedef {import('prosemirror-model').Node} PMNode
 * @typedef {{ does: 'text' | 'split' | 'join' | 'note', from: number, to: number, text: string, like: number }} Edit
 *   במקומות של המסמך שלפני השינוי. like: סוף האות שהעיצוב של הטקסט נלקח ממנה
 * @typedef {import('./places.js').Places} Places
 */

/** סוג האות, כי ב־Word לעברית ולאנגלית יש גופן וגודל משלהן, וכל אחת עומדת בקטע נפרד @param {string} c */
const kind = c => (/[\u0590-\u05ff\ufb1d-\ufb4f]/.test(c) ? 'he' : /[A-Za-z\u00c0-\u024f]/.test(c) ? 'en' : 'any')
/** כמה פסקאות אחורה מחפשים אות לדוגמה */
const LOOK_BACK = 4

/** אותו סגנון ואותו עיצוב. id ומספר הרשימה המחושב (wl) שייכים לפסקה אחת @param {PMNode} a @param {PMNode} b */
const alike = (a, b) =>
  a.type === b.type && Object.keys(a.attrs).every(k => k === 'id' || k === 'wl' || same(a.attrs[k], b.attrs[k]))
const same = (/** @type {any} */ x, /** @type {any} */ y) =>
  x === y || (!!x && !!y && typeof x === 'object' && JSON.stringify(x) === JSON.stringify(y))

/** סוף האות הקרובה ביותר למקום, מאותו סוג ובאותו עיצוב. קודם לפניו ואחר כך אחריו
 * @param {PMNode} parent @param {number} at @param {string} type @param {readonly import('prosemirror-model').Mark[]} marks */
function nearest(parent, at, type, marks) {
  let before = -1,
    after = -1
  parent.forEach((node, start) => {
    if (!node.isText || node.marks.length !== marks.length || !node.marks.every((m, i) => m.eq(marks[i]))) return
    const text = /** @type {string} */ (node.text),
      fits = (/** @type {number} */ i) => type === 'any' || kind(text[i]) === type
    if (start < at)
      for (let i = Math.min(text.length, at - start) - 1; i >= 0; i--)
        if (fits(i)) {
          before = start + i + 1
          break
        }
    if (after < 0 && start + text.length > at)
      for (let i = Math.max(0, at - start); i < text.length; i++)
        if (fits(i)) {
          after = start + i + 1
          break
        }
  })
  return before < 0 ? after : before
}

/** האות שהטקסט שהוקלד נראה כמוה: בפסקה עצמה, ואם אין בה, בפסקאות כמוה שלפניה. -1 כשאין
 * @param {import('prosemirror-model').ResolvedPos} $at @param {PMNode} added */
function likeWhich($at, added) {
  const text = /** @type {string} */ (added.text),
    kinds = new Set([...text].map(kind).filter(k => k !== 'any'))
  if (kinds.size > 1 || /[\0-\x1f]/.test(text)) return -1
  const type = [...kinds][0] || 'any',
    { parent } = $at,
    here = nearest(parent, $at.parentOffset, type, added.marks)
  if (here >= 0) return $at.start() + here
  const box = $at.node($at.depth - 1)
  let pos = $at.before()
  for (let i = $at.index($at.depth - 1) - 1, n = 0; i >= 0 && n < LOOK_BACK; i--, n++) {
    const par = box.child(i)
    pos -= par.nodeSize
    if (!par.isTextblock || !alike(par, parent)) continue
    const at = nearest(par, par.content.size, type, added.marks)
    if (at >= 0) return pos + 1 + at
  }
  return -1
}

/** אותיות בהערה. העיצוב שלהן נלקח מאות בהערה עצמה
 * @param {import('prosemirror-state').Transaction} tr @param {ReplaceStep} step @returns {Edit | null} */
function noteEdit({ before }, { from, to, slice }) {
  const $from = before.resolve(from),
    { parent } = $from,
    added = slice.content.firstChild
  if (slice.openStart || slice.openEnd || slice.content.childCount > 1 || to > $from.end()) return null
  if (added && (!added.isText || /[\0-\x1f]/.test(added.text || ''))) return null
  if (
    spotsOf(parent)
      .text.slice($from.parentOffset, to - $from.start())
      .includes(THING)
  )
    return null
  const kinds = new Set([...(added?.text || '')].map(kind).filter(k => k !== 'any')),
    like = added ? nearest(parent, $from.parentOffset, [...kinds][0] || 'any', added.marks) : $from.parentOffset
  return kinds.size < 2 && like >= 0
    ? { does: 'note', from, to, text: added?.text || '', like: $from.start() + like }
    : null
}

/** @param {import('prosemirror-state').Transaction} tr @returns {Edit | null} */
export function plainEdit(tr) {
  const step = tr.steps.length === 1 && tr.steps[0]
  if (!(step instanceof ReplaceStep)) return null
  const { from, to, slice } = step,
    { content, openStart, openEnd } = slice,
    $from = tr.before.resolve(from),
    { parent } = $from
  if (parent.type.name === 'note') return noteEdit(tr, step)
  if (!parent.isTextblock || holdsRows(parent)) return null
  for (let d = $from.depth - 1; d > 0; d--) if ($from.node(d).isTextblock) return null // בתוך הערה

  if (from === to && openStart === 1 && openEnd === 1 && content.childCount === 2) {
    const [a, b] = content.content,
      plain = !a.content.size && !b.content.size && alike(a, parent) && alike(b, parent)
    return plain ? { does: 'split', from, to, text: '', like: from } : null
  }
  if (openStart || openEnd || content.childCount > 1) return null
  if (to > $from.end()) {
    const $to = tr.before.resolve(to),
      next =
        $from.depth === $to.depth && $from.after() === $to.before() && $to.parent.isTextblock && !holdsRows($to.parent),
      plain = next && !content.size && from === $from.end() && to === $to.start()
    return plain ? { does: 'join', from, to, text: '', like: from } : null
  }
  const added = content.firstChild
  if (added && !added.isText) return null
  let plain = true
  if (to > from)
    tr.before.nodesBetween(from, to, n => {
      if (n !== parent && n.isInline && !n.isText) plain = false
    })
  const like = added ? likeWhich($from, added) : from
  return plain && like >= 0 ? { does: 'text', from, to, text: added?.text || '', like } : null
}

/** השינוי כבקשה למנוע, והרישום שלו במקומות שבעמודים. null כשהמקום אינו מקום של אות במנוע
 * @param {Places} places @param {Edit} edit @param {import('prosemirror-state').Transaction} tr @returns {any[] | null} */
export function toEngine(places, { does, from, to, text, like }, { before, doc }) {
  if (does === 'note') {
    const $from = before.resolve(from),
      start = $from.start()
    let nth = 0
    before.nodesBetween(0, start - 1, n => void (n.type.name === 'note' && nth++))
    places.take(doc)
    return ['editNote', nth, spotsOf($from.parent).text, from - start, to - from, text, like - start]
  }
  const spot = places.toPages(from),
    at = spot && places.byPath.get(spot.path.join()),
    look = like === from ? spot : places.toPages(like)
  if (!spot || !look || at == null || places.toPage[places.paraAt(from)] !== at) return null
  const page = places.pages[at]
  // בתוך שדה או מיד אחריו המקום במנוע אינו מקום של אות. אחרי ציון של הערה או תמונה כן
  if (spot.off > 0 && page.text[spot.off - 1] === THING) {
    const nth = page.text.slice(0, spot.off).split(THING).length - 2
    if (page.objects[nth] !== THING) return null
  }
  if (does !== 'text') {
    if (!(does === 'split' ? places.split(at, spot.off) : places.join(at))) return null
    places.take(doc)
    return does === 'split' ? ['split', spot.path, spot.off] : ['join', spot.path]
  }
  places.type(at, spot.off, to - from, text)
  places.take(doc)
  return ['edit', spot.path, spot.off, to - from, text, look.path, look.off]
}
