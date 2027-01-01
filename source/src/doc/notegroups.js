// סידור המדורים בעמוד: קבוצות בתחתית (מדור לבדו, או זוג זה לצד זה) ומי עומד בכל צד של הטקסט.
// בעימוד נשמרים רק הזוגות (layout.groups.pairs – הימני והשמאלי); הסדר הוא הסדר של המדורים עצמם, ולכן יש לו מקום אחד.
// בלי layout.groups התחתית מסודרת לפי התבנית
const SIDES = { inner: 0, right: 0, outer: 1, left: 1 }
const besides = L => L.template === 'gemara' || L.template === 'sa'
const atBottom = L => L.sections.filter(s => s.position === 'bottom')
const filled = s => s.systems?.length > 0

/** @param {any} L @returns {[string, string][] | null} */
function pairsOf(L) {
  if (L.groups) return L.groups.pairs || []
  // תבנית שנשמרה בגרסה 0.3.88
  const two = besides(L) ? ['right', 'left'].map(k => atBottom(L).find(s => s.pair === k)?.id) : []
  return two[0] && two[1] ? [[two[0], two[1]]] : null
}

/** הקבוצות שבתחתית העמוד, מלמעלה למטה: בכל אחת מדור אחד או שניים. null – לפי התבנית @param {any} L @returns {any[][] | null} */
export function groupsOf(L) {
  const pairs = L.template === 'parallel' || L.body.laneBySection ? null : pairsOf(L)
  if (!pairs) return null
  const bottom = atBottom(L),
    out = [],
    done = new Set()
  for (const s of bottom) {
    if (done.has(s)) continue
    const two = pairs.find(p => p.includes(s.id))?.map(id => bottom.find(x => x.id === id)),
      members = two?.every(Boolean) ? two : [s]
    for (const m of members) done.add(m)
    if (members.some(filled)) out.push(members)
  }
  return out
}

/** עובר לסידור בקבוצות בלי לשנות את מה שהתבנית הציגה: הזוג שלה, מספר הטורים והשמות @param {any} L */
export function startGroups(L) {
  const now = groupsOf(L)
  if (now) L.groups ||= { pairs: now.filter(g => g.length === 2).map(g => g.map(s => s.id)) }
  else {
    const mb = L.template === 'mb',
      bottom = atBottom(L),
      pair = mb ? ['x1', 'x2'].map(id => bottom.find(s => s.id === id)) : [],
      two = pair.length === 2 && pair.every(Boolean) && pair.some(filled) ? pair : [],
      rest = bottom.filter(s => !two.includes(s)),
      used = rest.filter(filled),
      cols = mb || !used.length ? 1 : Math.min(3, ...used.map(s => s.columns || 1))
    for (const s of rest) {
      s.columns = cols
      if (!mb || !s.sep) s.showTitle = false
    }
    L.groups = { pairs: two.length ? [two.map(s => s.id)] : [] }
  }
  for (const s of L.sections) delete s.pair
}

const without = (L, id) => L.groups.pairs.filter(p => !p.includes(id))
/** @param {any} L @param {string} id המדור הימני @param {string} other בן הזוג: מדור שעומד לבדו */
export function joinPair(L, id, other) {
  if (id === other || L.groups.pairs.some(p => p.includes(id) || p.includes(other))) return false
  const order = groupsOf(L),
    at = order.findIndex(g => g[0].id === id),
    from = order.findIndex(g => g[0].id === other)
  if (at < 0 || from < 0) return false
  L.groups.pairs.push([id, other])
  // הזוג עומד במקום של מי שצורף אליו
  order[at] = [order[at][0], order[from][0]]
  order.splice(from, 1)
  setOrder(L, order)
  return true
}
export function splitPair(L, id) {
  L.groups.pairs = without(L, id)
}
export function swapPair(L, id) {
  L.groups.pairs.find(p => p.includes(id))?.reverse()
}
/** מזיז קבוצה מקום אחד למעלה (‎-1) או למטה (1) */
export function moveGroup(L, id, by) {
  const order = groupsOf(L),
    i = order.findIndex(g => g.some(s => s.id === id))
  if (i < 0 || !order[i + by]) return false
  ;[order[i], order[i + by]] = [order[i + by], order[i]]
  setOrder(L, order)
  return true
}
// המדורים שבתחתית נכתבים לפי הסדר במקומות שכבר היו שלהם, ושאר המדורים לא זזים
function setOrder(L, groups) {
  const list = groups.flat(),
    all = [...list, ...atBottom(L).filter(s => !list.includes(s))]
  let k = 0
  L.sections = L.sections.map(s => (s.position === 'bottom' ? all[k++] : s))
}

/** מי כבר עומד בצד הזה של הטקסט, חוץ מ־s @param {any} L @param {any} s @param {string} position */
export function holderOf(L, s, position) {
  const side = SIDES[position]
  if (side == null || SIDES[s.position] === side) return null
  return L.sections.find(x => x !== s && SIDES[x.position] === side && filled(x)) || null
}
/** לאן יעבור מי שעומד בצד, כש־s בא במקומו: לצד השני אם הוא פנוי, ואם לא – למקום ש־s יוצא ממנו */
export function placeFor(L, s, position) {
  const other = SIDES[position] ? 'inner' : 'outer'
  return SIDES[s.position] == null && !holderOf(L, s, other) ? other : s.position
}
/** מעביר מדור למקום אחר. בכל צד עומד פירוש אחד, ומי שהיה שם עובר (placeFor) @param {any} L @param {any} s @param {string} position */
export function setPosition(L, s, position) {
  const holder = holderOf(L, s, position)
  if (holder) holder.position = placeFor(L, s, position)
  s.position = position
}
/** שני מדורים באותו צד, כמו שיכול להיות בחיבור מגרסה קודמת: הם מוצגים בטור אחד @param {any} L @param {any} s */
export const sharesSide = (L, s) =>
  SIDES[s.position] != null &&
  filled(s) &&
  L.sections.some(x => x !== s && SIDES[x.position] === SIDES[s.position] && filled(x))

/** המקומות שבדף ומי עומד בכל אחד, לפי הסדר: צדדים, תחתית, שוליים וסוף החיבור. מקום פנוי נוסף (section: null) – בכל אזור
 * שאפשר להוסיף אליו @param {any} L @returns {{ area: string, position: string, margin?: string, section: any }[]} */
export function slotsOf(L) {
  const used = L.sections.filter(filled),
    beside = k => used.find(s => SIDES[s.position] === k) || null,
    many = (area, position, list, extra = {}) =>
      [...list, null].map(section => ({ area, position, section, ...extra })),
    margin = side => used.filter(s => s.position === 'margin' && (s.marginSide === 'inner') === (side === 'inner'))
  return [
    { area: 'side', position: 'inner', section: beside(0) },
    { area: 'side', position: 'outer', section: beside(1) },
    ...many(
      'bottom',
      'bottom',
      used.filter(s => s.position === 'bottom')
    ),
    ...['inner', 'outer'].flatMap(side => many('margin', 'margin', margin(side), { margin: side })),
    ...many(
      'end',
      'end',
      used.filter(s => s.position === 'end')
    )
  ]
}
const leave = (L, s) => {
  if (L.groups) L.groups.pairs = L.groups.pairs.filter(p => !p.includes(s.id))
}
/** לאן עובר מי שמוציאים מהמקום שלו: לתחתית, ומהתחתית – לא מודפס @param {any} s */
export const outOf = s => (s.position === 'bottom' ? 'hidden' : 'bottom')
/** מעמיד מפרש במקום אחר. מי שעמד שם מקבל את המקום שהתפנה, עם הסדר והזוג שלו; null – המקום מתפנה
 * @param {any} L @param {{ position: string, margin?: string, section: any }} slot @param {any} s */
export function assign(L, slot, s) {
  const was = slot.section
  if (s === was) return
  if (!s) {
    leave(L, was)
    was.position = outOf(was)
    return
  }
  if (was) {
    for (const k of ['position', 'marginSide']) {
      const [a, b] = [s[k], was[k]]
      for (const [x, v] of [
        [s, b],
        [was, a]
      ])
        if (v === undefined) delete x[k]
        else x[k] = v
    }
    L.sections = L.sections.map(x => (x === s ? was : x === was ? s : x))
    const other = { [s.id]: was.id, [was.id]: s.id }
    if (L.groups) L.groups.pairs = L.groups.pairs.map(p => p.map(id => other[id] || id))
    return
  }
  leave(L, s)
  s.position = slot.position
  if (slot.margin) s.marginSide = slot.margin
  else delete s.marginSide
  // מצטרף לסוף האזור
  L.sections = [...L.sections.filter(x => x !== s), s]
}
/** מעמיד מפרש במקום אחר, לפי מה שרואים בדף: במשנה ברורה הזוג קבוע לפי המזהים, ולכן הסידור נשמר קודם בקבוצות
 * @param {any} L @param {{ position: string, margin?: string, section: any }} slot @param {any} s */
export function placeAt(L, slot, s) {
  if (L.template === 'mb' && !L.body.laneBySection && !groupsOf(L)) startGroups(L)
  assign(L, slot, s)
}
/** צורת הדף בלי להתחיל מחדש: העיצוב של כל מפרש נשאר, ורק המקומות מתאימים לצורה. used – המפרשים שיש להם הערות בחיבור;
 * הם קודמים לעמוד בצדי הטקסט @param {any} L @param {string} shape @param {(s: any) => boolean} [used] */
export function setShape(L, shape, used = filled) {
  const sides = shape === 'gemara' || shape === 'sa'
  if (sides)
    for (const position of ['inner', 'outer']) {
      const holder = L.sections.find(s => SIDES[s.position] === SIDES[position] && filled(s))
      if (holder && used(holder)) continue
      const below = L.sections.filter(s => s.position === 'bottom' && filled(s)),
        next = below.find(used) || (holder ? null : below[0])
      if (next) assign(L, { position, section: holder || null }, next)
    }
  // מי שעמד בצדדים עובר לראש התחתית, לפי הסדר
  else {
    const beside = L.sections.filter(s => s.position in SIDES).sort((a, b) => SIDES[a.position] - SIDES[b.position])
    for (const s of beside) s.position = 'bottom'
    L.sections = [...beside, ...L.sections.filter(s => !beside.includes(s))]
  }
  L.template = shape
}

/** מסיר זוגות שאינם תקינים: מדור שאינו קיים, או מדור בשני זוגות. משנה את L עצמו @param {any} L */
export function cleanGroups(L) {
  if (!('groups' in L)) return
  const ids = new Set(L.sections.map(s => s.id))
  const pairs = (Array.isArray(L.groups?.pairs) ? L.groups.pairs : []).filter(
    p =>
      Array.isArray(p) && p.length === 2 && p[0] !== p[1] && p.every(id => ids.has(id)) && p.every(id => ids.delete(id))
  )
  if (L.groups && typeof L.groups === 'object') L.groups = { pairs: pairs.slice(0, 10) }
  else delete L.groups
}
