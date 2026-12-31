// @ts-check
// רשומת העימוד שבתוך קובץ Word (urn:roshem:layout) – קריאה בלבד. המפרט: tests/shared/roshem-layout.json.
// שדה מוכר בערך תקין מוחל על העותק; שדה שאין לו מקבילה, או בערך לא תקין, מדווח. הרשומה עצמה לא משתנה כאן
import { HEADING_DECOS } from '../../doc/model.js'
import { cleanGroups } from '../../doc/notegroups.js'
import { setZones } from '../../doc/headerzones.js'
import { PAGE_FORMATS } from '../../doc/pagenumbers.js'
import { RULE_STYLES } from '../../doc/notelook.js'
import { BODY_RULES, PAGE_RULES, SECTION_RULES } from '../../doc/pagefields.js'
import { HEADING_FORMATS, MARK_FORMATS, NUMBER_FORMS, PARA_NUM_FORMATS } from '../../util.js'

export const LAYOUT_NS = 'urn:roshem:layout'

const range = (min, max) => v => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const oneOf = list => v => list.includes(v)
const keyOf = table => v => typeof v === 'string' && Object.hasOwn(table, v)
const flag = v => typeof v === 'boolean'
const font = v => typeof v === 'string' && v.length <= 80 && !/[<>{};"'\\()\n]/.test(v)
const color = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v)

const PAPERS = { A4: [210, 297], A5: [148, 210], B5: [176, 250], '17×24': [170, 240], '16×23': [160, 230] }
const SHAPES = ['regular', 'classic', 'mb', 'sa', 'gemara', 'parallel']
const ALIGN = oneOf(['justify', 'right', 'center', 'left'])
const NUMBERS = ['bottom-center', 'bottom-outer', 'bottom-inner', 'top-center', 'top-outer', '']
const RULES = RULE_STYLES.map(([id]) => id)
const MARGIN = range(0, 100)

/** ערך ריק: "כמו במסמך" או "כמו בתבנית", ולכן אין מה להחיל */
const unset = v => v === '' || v === 0 || v == null

/** ערך ברירת המחדל של שדה שאין לו מקבילה: אם הוא לא שונה, אין על מה לדווח @type {Record<string, any>} */
const NO_MATCH = {
  colGrid: [false, 'שורות הטורים זו מול זו'],
  shrink: [false, 'כיווץ רווחים'],
  cover: ['', 'דף שער'],
  toc: ['doc', 'תוכן עניינים'],
  tocDepth: [2, 'עומק תוכן העניינים'],
  index: [true, 'מפתח'],
  sources: [false, 'מפתח מקורות']
}
/** שדות שלא משנים את העמוד */
const SILENT = new Set(['v', 'ready', 'before', 'engine', 'docHeads', 'w', 'h'])

const HEAD_FIELDS = {
  font: ['font', font],
  size: ['size', range(5, 96)],
  align: ['align', ALIGN],
  deco: ['deco', keyOf(HEADING_DECOS)],
  num: ['num', keyOf(HEADING_FORMATS)],
  numBefore: ['numBefore', v => typeof v === 'string' && v.length <= 40],
  numForm: ['numForm', keyOf(NUMBER_FORMS)],
  numAfter: ['numAfter', v => typeof v === 'string' && v.length <= 40],
  start: ['startOn', oneOf(['page', 'odd', 'even', 'none'])],
  drop: ['dropTop', range(0, 200)]
}
const SIDE_FIELDS = {
  side: oneOf(['right', 'left', 'inner', 'outer']),
  look: v => typeof v === 'string' && /^\w{1,20}$/.test(v),
  align: v => v === '' || oneOf(['center', 'text', 'edge'])(v),
  color: v => v === '' || v === 'sys' || color(v),
  bold: flag,
  at: oneOf(['line', 'top'])
}
/** מה שנקבע למערכת במדור שלה, באותו שם ובאותו טווח */
const SECTION_FIELDS = {
  ...SECTION_RULES,
  lh: range(0.8, 4),
  align: ALIGN,
  indent2: range(0, 10),
  lastCenter: flag,
  sep: v => typeof v === 'string' && /^[\w-]{1,20}$/.test(v)
}

/** התפקיד של כל מערכת ברשומה: הערות השוליים הרגילות, כותרות צד, והשאר לפי הסדר
 * @param {any[]} systems המערכות של העותק @returns {Map<string, string>} מזהה ← תפקיד ומספר */
export function roleKeys(systems) {
  const out = new Map()
  for (const s of systems) {
    if (s.role === 'end') continue
    const i = s.order
    if (s.role === 'foot') out.set(s.id, 'foot0')
    else if (s.styleName === 'רושם – כותרות צד') out.set(s.id, 'side0')
    else out.set(s.id, i < 3 ? ['main', 'ext', 'source'][i] + '0' : 'main' + (i - 2))
  }
  return out
}

/** @param {string} text @returns {Record<string, any> | null} */
export function parseRecord(text) {
  let v
  try {
    v = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObj(v)) return null
  const out = { ...v }
  // ברשומות ישנות ברירת המחדל של אז נכתבה גם כשהמשתמש לא בחר בה
  if (!v.v)
    for (const [k, old] of Object.entries({ paper: 'A4', margin: 20, header: 'auto', pageNumFmt: 'heb' }))
      if (out[k] === old) delete out[k]
  if ((v.v || 0) < 3 && out.cols === 1) delete out.cols
  if ((v.v || 0) < 4) delete out.alignCols
  return out
}

/** המפתח של מערכת ברשומה @param {string} template @param {any} s */
const keyIn = (template, s) => template + '|' + (s.role === 'foot' ? '' : s.styleName || s.name)

/** האם אפשר לרשום בחירות בתבנית הזו: דף מוכן לפי ספר מודפס נרשם ברשומה בצורה אחרת @param {string} template */
export const recordable = template => SHAPES.includes(template)

/** הרשומה עם הבחירות החדשות. כל שדה אחר נשאר כמו שהוא, גם כשאינו מוכר
 * @param {string} text הרשומה שבקובץ, או ריק @param {string} template @param {[any, string, any][]} list מערכת, שדה, ערך
 * @param {boolean} print המראה של משנה ברורה ברשומה חדשה: כמו שהוא מוצג עכשיו
 * @returns {string | null} null – הרשומה שבקובץ פגומה, ולא דורסים אותה */
export function withChoices(text, template, list, print) {
  /** @type {any} */
  let rec = { v: 4 }
  if (text) {
    try {
      rec = JSON.parse(text)
    } catch {
      return null
    }
    if (!isObj(rec) || (rec.systems != null && !isObj(rec.systems))) return null
  } else if (template === 'mb') rec.print = print
  rec.template = template
  rec.systems = { ...rec.systems }
  for (const [s, k, v] of list) {
    const key = keyIn(template, s)
    rec.systems[key] = { ...rec.systems[key], [k]: v }
  }
  return JSON.stringify(rec)
}

/** התבנית ברשומה, לרשימת הבחירה @param {Record<string, any> | null} rec */
export const templateIn = rec => (rec && SHAPES.includes(rec.template) ? rec.template : null)

/**
 * @param {any} meta ההגדרות של העותק (copy.js), אחרי שהתבנית נבחרה. משתנות במקומן
 * @param {Record<string, any>} rec @param {string} template התבנית שמוצגת
 * @returns {string[]} מה שלא הוחל: שם מובן, או שם השדה
 */
export function applyRecord(meta, rec, template) {
  const L = meta.layout,
    P = L.page,
    B = L.body,
    S = meta.settings,
    paper = { ...P },
    body = meta.styles.para[S.defaultStyle] || meta.styles.para.body,
    /** @type {Set<string>} */
    left = new Set(),
    free = template === 'regular' || template === 'classic'
  /** @param {string} k @param {(v: any) => boolean} ok @param {(v: any) => void} put */
  const take = (k, ok, put) => {
    const v = rec[k]
    if (v === undefined) return
    if (ok(v)) put(v)
    else if (!unset(v)) left.add(k)
  }
  // הדף
  take(
    'paper',
    v => v === 'doc' || v === 'own' || Object.hasOwn(PAPERS, v),
    v => {
      const size = v === 'own' ? [rec.w, rec.h] : PAPERS[v]
      if (!size) return
      if (size.every(range(50, 600))) Object.assign(P, { size: 'custom', w: size[0], h: size[1] })
      else left.add('paper')
    }
  )
  if (MARGIN(rec.margin) && rec.margin) {
    for (const k of ['top', 'bottom', 'inner', 'outer']) P[k] = (MARGIN(rec[k]) && rec[k]) || rec.margin
    P.gutter = 0
    take('mirror', flag, v => (P.mirror = v))
  } else if (!unset(rec.margin)) left.add('margin')
  take('header', oneOf(['', 'doc', 'auto', 'title', 'zones']), v => {
    if (v === 'doc' || v === 'auto' || v === 'zones') return
    P.header = v === 'title'
    if (v === 'title') P.headerText = 'title'
  })
  take('pageNum', oneOf(NUMBERS), v => (P.pageNum = v))
  take('firstDaf', range(2, 400), v => rec.pageNumFmt === 'daf' && (P.firstDaf = v))
  take(
    'pageNumFmt',
    v => v === 'doc' || Object.hasOwn(PAGE_FORMATS, v),
    v => {
      if (v !== 'doc') P.pageNumFmt = v
    }
  )
  // הטורים והטקסט
  take(
    'cols',
    v => v === 0 || oneOf([1, 2, 3])(v),
    v => {
      if (v && free) B.columns = v
    }
  )
  take('colRule', flag, v => v && (B.colRule = true))
  take('headIn', flag, v => (B.headInCols = v))
  take('alignCols', flag, v => (B.alignCols = v))
  take('paraNum', keyOf(PARA_NUM_FORMATS), v => (body.num = v))
  take(
    'font',
    v => !!v && font(v),
    v => (body.font = v)
  )
  take('size', range(5, 96), v => (body.size = v))
  take('lh', range(0.8, 4), v => {
    body.lh = v
    delete body.lineExact
  })
  take('gap', range(0, 100), v => (body.spaceAfter = v))
  take('lastCenter', flag, v => (body.lastCenter = v))
  take('rule', oneOf(['none', ...RULES]), v => (S.noteRule = S.toraniRule = v))
  // כותרות
  take('deco', keyOf(HEADING_DECOS), v => {
    for (const h of Object.values(meta.styles.heading)) /** @type {any} */ (h).deco = v
  })
  for (const [level, own] of Object.entries(isObj(rec.heads) ? rec.heads : {}))
    for (const [k, v] of Object.entries(isObj(own) ? own : {})) {
      const [to, ok] = HEAD_FIELDS[k] || []
      if (unset(v)) continue
      if (ok?.(v) && meta.styles.heading[level]) meta.styles.heading[level][to] = v
      else left.add('heads.' + level + '.' + k)
    }
  if (isObj(rec.side)) {
    const side = {}
    for (const [k, v] of Object.entries(rec.side))
      if (SIDE_FIELDS[k]?.(v)) side[k] = v
      else left.add('side.' + k)
    S.sideHead = { ...S.sideHead, ...side }
  }
  systems(meta, rec, template, left)
  if (!noteLh(L, rec.noteLh)) left.add('noteLh')
  extra(L, rec, template, meta, left)
  arrange(meta, rec, template, left)
  // שוליים שלא משאירים מקום לטקסט: הדף נשאר של המסמך
  if (P.w - P.inner - P.outer < 30 || P.h - P.top - P.bottom < 30) {
    for (const k of ['size', 'w', 'h', 'top', 'bottom', 'inner', 'outer', 'gutter']) P[k] = paper[k]
    left.add('margin')
  }
  for (const [k, v] of Object.entries(rec)) {
    if (KNOWN.has(k) || SILENT.has(k)) continue
    const [usual, name] = NO_MATCH[k] || []
    if (!name) left.add(k)
    else if (v !== usual) left.add(name)
  }
  return [...left]
}

const KNOWN = new Set(
  (
    'template print paper margin top bottom inner outer mirror header pageNum pageNumFmt firstDaf cols colRule headIn alignCols ' +
    'paraNum font size lh gap lastCenter noteLh rule deco heads side roles pages extra systems'
  ).split(' ')
)

const sectionOf = (L, id) => L.sections.find(s => s.systems.includes(id))

function noteLh(L, v) {
  if (unset(v)) return true
  if (!SECTION_FIELDS.lh(v)) return false
  for (const s of L.sections) if (s.position !== 'end') s.lh = v
  return true
}

/** מה שנקבע לכל מערכת: קודם לפי התפקיד, ומעליו לפי שם הסגנון */
function systems(meta, rec, template, left) {
  const L = meta.layout,
    roles = roleKeys(meta.systems),
    beside = template === 'sa' || template === 'gemara'
  for (const s of meta.systems) {
    const role = roles.get(s.id),
      sec = sectionOf(L, s.id)
    if (!role || !sec) continue
    const key = keyIn(template, s)
    for (const own of [rec.roles?.[role], rec.systems?.[key]]) {
      if (!isObj(own)) continue
      for (const [k, v] of Object.entries(own))
        if (!setSystem(s, sec, k, v, beside)) left.add((s.name || role) + ': ' + k)
      // הסימן שליד הערה הוא הציון שבטקסט, אלא אם נקבע לה אחר
      if (own.mark && !own.label) s.labelFmt = s.markFmt
    }
    if ((rec.systems?.[key]?.show ?? rec.roles?.[role]?.show) === false) sec.position = 'hidden'
  }
}

/** @returns {boolean} הוחל, או שאין מה להחיל */
function setSystem(s, sec, k, v, beside) {
  const put = (ok, run) => {
    if (ok) run()
    return ok
  }
  switch (k) {
    case 'mark':
      return put(keyOf(MARK_FORMATS)(v), () => Object.assign(s, { markFmt: v, raise: v === 'num' }))
    case 'label':
      return unset(v) || put(keyOf(MARK_FORMATS)(v), () => (s.labelFmt = v))
    case 'reset':
      return put(oneOf(['none', 'h1', 'h2', 'h3', 'section'])(v), () => (s.reset = v))
    case 'place':
      return put(oneOf(['bottom', 'margin', 'end', ...(beside ? ['inner', 'outer'] : [])])(v), () => (sec.position = v))
    case 'cols':
      return put(oneOf([1, 2, 3])(v), () => Object.assign(sec, { columns: v, colsManual: true }))
    case 'runIn':
      return put(flag(v), () => (sec.runIn = v))
    case 'title':
      return put(flag(v), () => (sec.showTitle = v))
    case 'show':
      return flag(v)
    case 'font':
      return unset(v) || put(font(v), () => (sec.font = v))
    case 'size':
      return unset(v) || put(range(5, 96)(v), () => (sec.fontSize = v))
    case 'ink':
      return put(flag(v), () => (s.markColor = v ? 'system' : ''))
    case 'lead':
      if (v === 'until') return put(true, () => (sec.lead = 'until'))
      return put(unset(v) || range(1, 20)(+v), () =>
        Object.assign(sec, { lead: +v ? 'words' : 'none', leadN: +v || 0 })
      )
    case 'rule':
      return unset(v) || put(RULES.includes(v) || v === 'none', () => (s.separator = v))
  }
  const ok = SECTION_FIELDS[k]
  if (!ok) return false
  if (v === '' || v === false) {
    // ערך ריק מוריד מה שהתבנית קבעה
    if (ok(v)) sec[k] = v
    else delete sec[k]
    return true
  }
  return put(ok(v), () => (sec[k] = v))
}

// הקובץ יכול להגיע ממקום אחר, וחלק מהערכים נכנסים לעיצוב של הדף
const SAFE = /^[\p{L}\p{N}\p{M} .,#%'׳״()_-]{0,80}$/u
/** שדות של מידה, שברוב התבניות אין להם ערך להשוות אליו */
const SIZE = /(?:gap|size|edge|width|lines|ratio|frac|max)$/i
/** ערך פשוט שמתאים לשדה: מהסוג של הערך שכבר יש בו, ובטווח שלו אם יש כזה */
function fits(to, k, v, rules) {
  if (!/^\w{1,30}$/.test(k) || (typeof v === 'string' ? !SAFE.test(v) : !flag(v) && !Number.isFinite(v))) return false
  if (rules?.[k]) return rules[k](v)
  return to[k] == null ? !SIZE.test(k) || typeof v === 'number' : typeof to[k] === typeof v
}

/** מה שבא מתבנית של רושם, ולאופיס אין בשבילו שדה */
function extra(L, rec, template, meta, left) {
  const x = rec.extra
  if (!isObj(x) || x.base !== template) return
  const put = (to, from, name, rules) => {
    for (const [k, v] of Object.entries(isObj(from) ? from : {}))
      if (fits(to, k, v, rules)) to[k] = v
      else left.add('extra.' + name + '.' + k)
  }
  put(L.page, x.page, 'page', PAGE_RULES)
  put(L.body, x.body, 'body', BODY_RULES)
  put(L, x.top, 'top', { template: () => false })
  for (const [id, role] of roleKeys(meta.systems)) put(sectionOf(L, id), x.sections?.[role], role, SECTION_RULES)
  if (rec.header !== 'zones') return
  const Z = x.zones,
    three = z => Array.isArray(z) && z.length === 3 && z.every(t => typeof t === 'string')
  if (['top', 'bottom'].every(k => three(Z?.[k]?.odd) && three(Z?.[k]?.even)))
    setZones(L.page, JSON.parse(JSON.stringify(Z)))
  else left.add('header')
}

/** הסדר של המפרשים, הזוגות בתחתית, ומה שנקבע לשני הפירושים שבצדדים */
function arrange(meta, rec, template, left) {
  const page = rec.pages?.[template],
    L = meta.layout
  if (!isObj(page)) return
  for (const [k, v] of Object.entries(isObj(page.sides) ? page.sides : {})) {
    const to = L.body,
      ok = k === 'sideWidth' ? SECTION_RULES.sideW : k === 'crownLines' ? SECTION_RULES.crown : BODY_RULES[k]
    if (ok?.(v)) to[k] = v
    else if (v === '' || v === false) delete to[k]
    else left.add('pages.sides.' + k)
  }
  const ids = new Map([...roleKeys(meta.systems)].map(([id, role]) => [role, id])),
    order = (Array.isArray(page.order) ? page.order : []).map(r => sectionOf(L, ids.get(r))).filter(Boolean)
  // מי שלא נזכר ברשומה נשאר במקום שלו
  let at = 0
  L.sections = L.sections.map(s => (order.includes(s) ? order[at++] : s))
  if (!Array.isArray(page.pairs) || template === 'parallel') return
  L.body.laneBySection = false
  L.groups = {
    pairs: page.pairs
      .filter(two => Array.isArray(two) && two.length === 2)
      .map(two => two.map(r => sectionOf(L, ids.get(r))?.id))
      .filter(two => two.every(Boolean))
  }
  cleanGroups(L)
}
