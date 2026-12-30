// המראה של החיבור כרשימה שטוחה (מפתח ← ערך; null = לא מוגדר): סגנונות, ציונים ומפריד, והמעבר בין המראה של
// תבנית עימוד (doc/layoutstyle.js) למראה שהיה לפניה. בלי ייבוא: גם doc/model.js קורא לו בהחלפת תבנית
const NOT_LOOK = new Set(['name', 'next', 'word', 'based', 'offGallery'])
const MARK_KEYS = [
  'markFmt',
  'labelFmt',
  'prefix',
  'suffix',
  'raise',
  'markSize',
  'markFont',
  'markColor',
  'markPos',
  'markBold',
  'markSide',
  'markGap',
  'reset',
  'lead',
  'leadN'
]

/** המערכות לפי תפקיד: מזהה ← { role, n } @param {any[]} systems @returns {Map<string, {role: string, n: number}>} */
export function roleIndex(systems) {
  const count = {},
    out = new Map()
  for (const s of systems) {
    if (s.nestedOnly) continue
    const r = s.role || 'other'
    count[r] = count[r] || 0
    out.set(s.id, { role: r, n: count[r]++ })
  }
  return out
}

/** כל שדות המראה של החיבור @param {any} meta @returns {Record<string, any>} */
export function lookOf(meta) {
  const out = {}
  for (const group of ['para', 'heading', 'chars'])
    for (const [id, st] of Object.entries(meta.styles[group] || {})) {
      if (st.word) continue
      for (const [k, v] of Object.entries(st))
        if (!NOT_LOOK.has(k) && (v === null || typeof v !== 'object')) out[`${group}.${id}.${k}`] = v ?? null
    }
  out['settings.noteRule'] = meta.settings.noteRule ?? null
  const byId = new Map(meta.systems.map(s => [s.id, s]))
  for (const [id, r] of roleIndex(meta.systems))
    for (const k of MARK_KEYS) out[`mark.${r.role}-${r.n}.${k}`] = byId.get(id)[k] ?? null
  return out
}

/** כתיבת שדות מראה לחיבור. שדה של סגנון או מערכת שאין בחיבור נשאר בחוץ @param {any} meta @param {Record<string, any>} look */
export function setLook(meta, look) {
  const marks = new Map([...roleIndex(meta.systems)].map(([id, r]) => [`${r.role}-${r.n}`, id]))
  for (const [path, v] of Object.entries(look)) {
    const [group, id, key] = path.split('.')
    let target
    if (group === 'settings') target = path === 'settings.noteRule' ? meta.settings : null
    else if (group === 'mark') target = MARK_KEYS.includes(key) && meta.systems.find(s => s.id === marks.get(id))
    else if (['para', 'heading', 'chars'].includes(group) && Object.hasOwn(meta.styles[group], id))
      target = meta.styles[group][id]
    if (!target || target.word) continue
    const name = group === 'settings' ? id : key
    if (v === null) delete target[name]
    else target[name] = v
  }
}

/** המראה כולו מתחלף: שדה שאין ב־look נמחק @param {any} meta @param {Record<string, any>} look */
export function replaceLook(meta, look) {
  const extra = Object.keys(lookOf(meta)).filter(k => !(k in look))
  setLook(meta, { ...Object.fromEntries(extra.map(k => [k, null])), ...look })
}

/** מה היה בחיבור בכל שדה ש־look משנה @param {any} meta @param {Record<string, any>} look */
export function before(meta, look) {
  const now = lookOf(meta)
  return Object.fromEntries(Object.keys(look).map(k => [k, now[k] ?? null]))
}

/** איפה רשום המראה שהתבנית החילה: בתבנית אישית, או בתבנית מוכנה שיש לה מראה (doc/readypages.js) */
export const lookOwner = L => L?.mine || L?.ready || null

/** החלת המראה של תבנית: מה שהיה קודם נרשם בפריסה, כדי שמעבר לתבנית אחרת יחזיר אותו @param {any} meta @param {any} look */
export function enterLook(meta, look) {
  const owner = lookOwner(meta.layout)
  if (!look || !owner) return
  const was = before(meta, look)
  setLook(meta, look)
  owner.look = { set: look, was }
}

/** לפני מעבר לתבנית אחרת: מה שהתבנית שינתה חוזר למה שהיה. שדה שהמשתמש שינה בינתיים נשאר כמו שהוא,
 *  ונרשם בפריסה שיוצאים ממנה @param {any} meta */
export function leaveLook(meta) {
  const owner = lookOwner(meta.layout),
    L = owner?.look
  if (!L) return
  const now = before(meta, L.set)
  setLook(meta, Object.fromEntries(Object.entries(L.was).filter(([k]) => now[k] === (L.set[k] ?? null))))
  owner.look = { set: now, was: L.was }
}
