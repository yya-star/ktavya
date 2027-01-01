// טורים שנגמרים בדיוק באותו גובה (פריסת הדפסה) – רק אחרי "יישור טורים" (ui/pages/colalign.js), לא בזמן הכתיבה.
// הדפדפן מאזן טורים עד כדי שורה (או יותר, בגלל רווחים בין פסקאות),
// ולכן אחרי העימוד מודדים כל קטע טורים (בין בלוקים ברוחב מלא וגבולות עמוד) ומוסיפים לטור הקצר ריווח זעיר
// לפני הפסקאות שמתחילות בתוכו, עד שתחתית כל הטורים שווה. הכללים חלים רק בתצוגה (לא במצב מדידה), ולכן העימוד לא משתנה.
// קודם מנסים בלי שורה בודדת של פסקה בקצה טור; קטע שלא הסתדר כך – עם ההיתר לשורה בודדת (LOOSE).
// אם התיקון לא שיפר – מבטלים אותו. ההגדרה settings.colExact === false מחזירה את ההתנהגות הקודמת.
import { docState } from '../../../ctx/doc.js'
import { userPrefs } from '../../../ctx/prefs.js'

const SPANNERS = ':scope>.pw-span, .pw-w'
const MAX_LINES = 2 // לכל היותר שתי שורות רווח נוסף לפני פסקה אחת
// ביישור מותרת שורה בודדת בראש טור או בסופו: אחרת פסקאות של 6 ו־8 שורות נשארות 6 מול 8, כי אין חלוקה 7/7 בלי שורה בודדת
const LOOSE =
  '.pw-on:not(.pw-measure) .ProseMirror>[data-bid],.pw-print-cols>[data-bid]{orphans:1!important;widows:1!important}'
// הניסיון הראשון: בלי שורה בודדת, ולכן לפעמים צריך יותר רווח. המידות – חלק מגובה השורה, שעוד לא בולט לעין.
// הסדר (רווח אחרי פסקאות, ואז בין השורות) והגבולות לפי levelColumns של FastDocView (כלי קודש), ברשות המפתח; הקוד נכתב כאן
const GAP_PART = 0.75,
  PITCH_PART = 0.06
const EVEN = 1 // פיקסל: הפרש קטן מזה – הטורים שווים
export const BIG_DOC_PAGES = 150 // מעל זה – פחות סבבי מדידה חוזרים (כל סבב מחשב מחדש את פריסת כל העמודים)

/** קטעי הטורים: לכל קטע – הטורים (לפי מיקום אופקי), תחתית כל טור, והבלוקים שמתחילים בו */
function measure(pm, n) {
  const box = pm.getBoundingClientRect(),
    cs = getComputedStyle(pm)
  const right = box.right - (parseFloat(cs.paddingRight) || 0),
    left = box.left + (parseFloat(cs.paddingLeft) || 0)
  const gap = parseFloat(cs.columnGap) || 0,
    colW = (right - left - (n - 1) * gap) / n
  const rtl = cs.direction !== 'ltr'
  const colOf = r => {
    const x = (r.left + r.right) / 2
    let c = Math.floor((rtl ? right - x : x - left) / (colW + gap))
    return Math.max(0, Math.min(n - 1, c))
  }
  // גבולות הקטעים: ראש כל בלוק ברוחב מלא / גבול עמוד
  const cuts = []
  for (const e of pm.querySelectorAll(SPANNERS)) {
    const r = e.getBoundingClientRect()
    // בגבול עמוד – גם הגובה הפנוי בתחתית העמוד (pw-fill): בתוכו העמוד יכול להתארך בלי לגלוש
    const room = e.matches('.pw-w') ? e.querySelector('.pw-fill')?.getBoundingClientRect().height || 0 : 0
    if (r.height || r.width) cuts.push([r.top, r.bottom, e, room])
  }
  cuts.sort((a, b) => a[0] - b[0])
  // מספר הגבולות שמעל y – בחיפוש בינארי (בחיבור של מאות עמודים יש מאות גבולות ועשרות אלפי שורות)
  const segOf = y => {
    let lo = 0,
      hi = cuts.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cuts[mid][0] <= y + 0.5) lo = mid + 1
      else hi = mid
    }
    return lo
  }
  const segs = new Map()
  const seg = s => {
    let g = segs.get(s)
    if (!g)
      segs.set(
        s,
        (g = {
          cols: Array.from({ length: n }, () => ({ top: Infinity, bottom: -Infinity, starts: [], whole: [] })),
          blocks: [],
          lone: false
        })
      )
    return g
  }
  const lh = { v: 0 }
  for (const e of pm.children) {
    if (e.matches('.pw-span, .pw-w') || !e.dataset.bid) continue
    const rg = document.createRange()
    rg.selectNodeContents(e)
    let first = null,
      last = null,
      split = false
    const rows = new Map() // קטע -> כמה שורות של הבלוק בכל טור
    for (const r of rg.getClientRects()) {
      if (r.width < 2 || r.height < 2 || r.top >= r.bottom) continue
      // לפי המרכז: שורה אחרונה לפני גבול עמוד יכולה לבלוט כמה פיקסלים מעבר לקצה הטור, ועדיין היא שייכת לו
      const x = (r.left + r.right) / 2
      if (x < left || x > right) continue
      const s = segOf(r.top),
        k = colOf(r),
        c = seg(s).cols[k]
      if (!rows.has(s)) rows.set(s, Array(n).fill(0))
      if (last && (last.s !== s || last.k !== k)) split = true
      if (last?.s !== s || last.k !== k || r.top > last.top + r.height / 2) {
        rows.get(s)[k]++
        last = { s, k, top: r.top }
      }
      c.top = Math.min(c.top, r.top)
      c.bottom = Math.max(c.bottom, r.bottom)
      if (!first) first = { r, s, c: k, bottom: r.bottom }
      first.bottom = Math.max(first.bottom, r.bottom)
      lh.v = Math.max(lh.v, Math.min(r.height, 60))
    }
    if (!first) continue
    const c = seg(first.s).cols[first.c]
    c.starts.push({ e, top: first.r.top })
    if (!split) c.whole.push({ e, h: first.bottom - first.r.top })
    for (const [s, perCol] of rows) {
      const g = seg(s),
        full = perCol.filter(Boolean)
      g.blocks.push(e)
      if (full.length > 1 && full.includes(1)) g.lone = true
    }
  }
  return { segs, lh: lh.v, cuts }
}

const bottomsOf = g => g?.cols.filter(c => c.bottom > -Infinity).map(c => c.bottom) || []
const spreadOf = g => {
  const b = bottomsOf(g)
  return b.length > 1 ? Math.max(...b) - Math.min(...b) : 0
}
// התיקון בקטע k קירב את הטורים, והטור הארוך לא התארך. המיקומים יחסית לראש הקטע – תיקון בקטע קודם מזיז את כל מה שאחריו
function closer(k, after, before) {
  const a = after.segs.get(k),
    b = before.segs.get(k)
  const shift = k > 0 && after.cuts[k - 1] && before.cuts[k - 1] ? after.cuts[k - 1][1] - before.cuts[k - 1][1] : 0
  return spreadOf(a) < spreadOf(b) - 0.5 && Math.max(...bottomsOf(a)) - shift <= Math.max(...bottomsOf(b)) + 0.5
}

// עמוד שהתארך יותר מהגובה הפנוי בתחתיתו גולש, ואז העימוד חוזר וחותך אותו מוקדם יותר (render.js colFix).
// גבול עמוד בתוך פסקה שבטורים: לפניו שורה ריקה נסתרת (pw-cspc) – הגבול יכול לעלות בחזרה לתוכה.
// גבול עמוד רגיל – רק בשבר של שורה (נכנס לרווח שמתחת לשורה האחרונה)
function pullRule(cut, move, lh, ratio) {
  if (!cut?.dataset.pwUid) return null
  if (!(cut.matches('.pw-cin') && move <= lh + 0.5) && !(cut.matches('.pw-block') && move <= 2)) return null
  const b = ' .pw-w[data-pw-uid="' + CSS.escape(cut.dataset.pwUid) + '"]'
  const mt = (parseFloat(getComputedStyle(cut).marginTop) || 0) - move / ratio
  return (
    '.pw-on:not(.pw-measure) .ProseMirror' +
    b +
    ',.pw-print-cols' +
    b +
    '{margin-top:' +
    mt.toFixed(2) +
    'px!important}'
  )
}

// גם בעותק להדפסה (standardprint.js – .pw-print-cols), כדי שהגיליון ייצא כמו המסך
const sel = e => {
  const b = '>[data-bid="' + CSS.escape(e.dataset.bid) + '"]'
  return '.pw-on:not(.pw-measure) .ProseMirror' + b + ',.pw-print-cols' + b
}
// הבלוקים שמתחילים בטור, חוץ מזה שבראשו. בראש הטור – כל מה שבשורה הראשונה: ציון ביאור או אות מוגדלת
// בולטים מעל השורה, והפסקה עצמה מתחילה כמה פיקסלים מתחתם
const inner = (c, lh) => c.starts.filter(s => s.top > c.top + Math.max(1, (lh || 0) / 2))

// הטורים הקצרים מתארכים: ריווח לפני הפסקאות שמתחילות בהם (ריפוד ולא שוליים – שוליים מתמזגים עם שולי הפסקה הקודמת).
// טור שכולו המשך של פסקה אחת לא יכול להתארך – אז null
function grow(used, lh, ratio) {
  const H = Math.max(...used.map(c => c.bottom)),
    rules = []
  for (const c of used) {
    const d = H - c.bottom
    if (d < 0.75) continue
    const st = inner(c, lh)
    if (!st.length) return null
    const add = d / st.length
    if (add > MAX_LINES * (lh || 30)) return null
    for (const s of st)
      rules.push(
        sel(s.e) +
          '{padding-top:' +
          ((parseFloat(getComputedStyle(s.e).paddingTop) || 0) + add / ratio).toFixed(2) +
          'px!important}'
      )
  }
  return rules
}

// אחרת – הטורים הארוכים מתקצרים: מצמצמים את הרווח בין הפסקאות שבהם (רק כשיש רווח כזה), עד גובה הטור הקצר
function shrink(used, lh, ratio) {
  const T = Math.min(...used.map(c => c.bottom)),
    rules = []
  for (const c of used) {
    let d = T - c.bottom
    if (d > -0.75) continue
    d = -d
    const gaps = inner(c, lh)
      .map(s => {
        const prev = s.e.previousElementSibling
        const mb = prev && !prev.matches('.pw-span, .pw-w') ? parseFloat(getComputedStyle(prev).marginBottom) || 0 : 0
        return { s, prev: mb ? prev : null, g: Math.max(mb, parseFloat(getComputedStyle(s.e).marginTop) || 0) * ratio }
      })
      .filter(x => x.g > 0.5)
    const total = gaps.reduce((a, x) => a + x.g, 0)
    if (total < d) return null
    for (const x of gaps) {
      const ng = (x.g - (d * x.g) / total) / ratio
      rules.push(sel(x.s.e) + '{margin-top:' + ng.toFixed(2) + 'px!important}')
      if (x.prev) rules.push(sel(x.prev) + '{margin-bottom:' + ng.toFixed(2) + 'px!important}')
    }
  }
  return rules
}

// הניסיון בלי שורה בודדת: הטורים הקצרים מתארכים ברווח שלפני הפסקאות, ומה שנשאר מתחלק בין השורות של פסקאות שכולן בטור
function open(used, lh, ratio) {
  const H = Math.max(...used.map(c => c.bottom)),
    rules = []
  for (const c of used) {
    const d = H - c.bottom
    if (d < 0.75) continue
    const st = inner(c, lh),
      add = st.length ? Math.min(d / st.length, lh * GAP_PART) : 0,
      rest = d - add * st.length
    for (const s of st)
      rules.push(
        sel(s.e) +
          '{padding-top:' +
          ((parseFloat(getComputedStyle(s.e).paddingTop) || 0) + add / ratio).toFixed(2) +
          'px!important}'
      )
    if (rest < 0.5) continue
    const paras = c.whole
      .filter(x => x.e.tagName === 'P')
      .map(x => ({ ...x, line: parseFloat(getComputedStyle(x.e).lineHeight) }))
      .filter(x => x.line)
    const rows = paras.reduce((n, x) => n + Math.max(1, Math.round(x.h / ratio / x.line)), 0),
      each = rest / ratio / rows
    if (!rows || each > PITCH_PART * Math.min(...paras.map(x => x.line))) return null
    for (const x of paras) rules.push(sel(x.e) + '{line-height:' + (x.line + each).toFixed(3) + 'px!important}')
  }
  return rules
}

/** היישור של כל עמוד, שנמדד עם העימוד שלו (exactfit.js straighten) @param {any[]} pages */
const pageRules = pages =>
  pages
    .flatMap(p => p.pads || [])
    .map(({ bid, css }) => sel({ dataset: { bid } }) + '{' + css + 'px!important}')
    .join('\n')

/** האם הכללים ידועים עוד לפני הציור, מהעימוד עצמו, ולא נמדדים בדפים @param {any} info */
export const knownRules = info => !!info && !info.aligned && info.kept == null && userPrefs.prefs?.colAlign !== 'typing'

/** מחשב ומחיל את הכללים. el = אלמנט ה־style, ratio = יחס התצוגה. בלי "יישור טורים" – היישור של כל עמוד */
export function balanceCols(el, pm, info, ratio, pages = []) {
  // הגדרות › למפתחים: 'typing' – האיזון הקודם, בכל עימוד בזמן הכתיבה (בלי היתר לשורה בודדת בקצה טור)
  const typing = userPrefs.prefs?.colAlign === 'typing'
  if (knownRules(info)) {
    // בהדפסה הכללים הקיימים נשארים לעותק ההדפסה
    if (!pm || matchMedia('print').matches) return
    const rules = docState.meta?.settings?.colExact === false ? '' : pageRules(pages)
    if (el && el.textContent !== rules) el.textContent = rules
    return
  }
  const loose = info?.aligned ? LOOSE : ''
  if (!el) return
  if (!info || docState.meta?.settings?.colExact === false || !pm) {
    if (el.textContent) el.textContent = ''
    return
  }
  // החיבור השתנה מאז היישור: הכללים של היישור נשארים, בלי מדידה מחדש
  if (!info.aligned && !typing) {
    if (el.textContent !== info.kept) el.textContent = info.kept
    return
  }
  if (!pm.getClientRects().length || matchMedia('print').matches) return // מוסתר / בהדפסה: הכללים הקיימים נשארים לעותק ההדפסה
  el.textContent = loose
  const base = measure(pm, info.n)
  const all = [...base.segs.keys()]
  // בלי שורה בודדת – רק בשלב השני של "יישור טורים" (colalign.js)
  let good = info.tight
    ? evenSegs(el, pm, info.n, ratio, base, { keys: all, fixed: '', start: TIGHT, ways: [open, shrink] })
    : []
  const uneven = m => [...m.segs].filter(([, g]) => spreadOf(g) > EVEN).map(([k]) => k)
  let least = null // הניסיון עם הכי מעט קטעים לא שווים
  for (;;) {
    const done = new Set(good.map(g => g.k))
    if (good.length && done.size === all.length) break
    evenSegs(el, pm, info.n, ratio, base, {
      keys: all.filter(k => !done.has(k)),
      fixed: [loose, ...good.map(g => g.css)].filter(Boolean).join('\n'),
      start: null,
      ways: [grow, shrink]
    })
    if (!good.length && !least) break
    // טורים שווים קודמים לשורה בודדת: קטע שלא התיישר כי חלק אחר של העמוד תפס את המקום הפנוי – כל העמוד בדרך הרגילה
    const bad = new Set(uneven(measure(pm, info.n)))
    if (!least || bad.size < least.bad) least = { bad: bad.size, css: el.textContent }
    if (!bad.size || !good.length) break
    const taken = new Set(pagesOf(base).flatMap(segs => (segs.some(k => bad.has(k)) ? segs : [])))
    const rest = good.filter(g => !taken.has(g.k))
    good = rest.length === good.length ? [] : rest
  }
  if (least && el.textContent !== least.css) el.textContent = least.css
}

/** הקטעים של כל עמוד */
function pagesOf({ cuts, segs }) {
  const pages = [[]]
  for (let k = 0; k <= cuts.length; k++) {
    if (segs.has(k)) pages.at(-1).push(k)
    if (cuts[k]?.[2].matches('.pw-w')) pages.push([])
  }
  return pages
}

const heightOf = g => Math.max(...g.cols.map(c => c.bottom)) - Math.min(...g.cols.map(c => c.top))

// הקטעים שהתארכו הכי הרבה, עד שההפרש need מכוסה
function tallest(base, after, keys, need) {
  const grown = keys
    .map(k => ({ k, d: heightOf(after.segs.get(k)) - heightOf(base.segs.get(k)) }))
    .sort((a, b) => b.d - a.d)
  const out = []
  for (const { k, d } of grown) {
    if (out.length && need <= 0.5) break
    out.push(k)
    need -= d
  }
  return out
}

/** לכל עמוד: בכמה התארך מאז base, כמה מקום פנוי היה בתחתיתו, והקטעים שבו */
function pageMoves(base, after) {
  const out = []
  let prev = -1
  base.cuts.forEach((cut, j) => {
    if (!cut[2].matches('.pw-w') || !after.cuts[j]) return
    const offB = prev >= 0 ? base.cuts[prev][1] : 0,
      offA = prev >= 0 ? after.cuts[prev][1] : 0
    const segs = Array.from({ length: j - prev }, (_, i) => prev + 1 + i)
    out.push({ j, move: after.cuts[j][0] - offA - (cut[0] - offB), room: cut[3], segs })
    prev = j
  })
  return out
}

const TIGHT = e => sel(e) + '{orphans:2!important;widows:2!important}'

/**
 * מיישר את הקטעים keys: ways – הדרכים לפי הסדר, fixed – כללים שכבר נקבעו, start – כלל לכל פסקה בקטעים לפני הניסיון.
 * base – המדידה לפני היישור: לפיה נבדק כמה התארך העמוד. מחזיר את הקטעים שהתיישרו ונכנסו בעמוד, עם הכללים שלהם
 */
function evenSegs(el, pm, n, ratio, base, { keys, fixed, start, ways }) {
  const css = k => (start ? base.segs.get(k).blocks.map(start) : [])
  const live = new Set(keys)
  const bySeg = new Map()
  const put = () => {
    el.textContent = [fixed, ...[...live].flatMap(k => [...css(k), ...(bySeg.get(k) || [])])].filter(Boolean).join('\n')
  }
  put()
  const before = start || fixed ? measure(pm, n) : base
  // לכל קטע שתי דרכים: להאריך את הטור הקצר, ואם הדפדפן איזן מחדש אחרת – לקצר את הארוך
  const options = new Map()
  for (const k of keys) {
    const used = before.segs.get(k)?.cols.filter(c => c.bottom > -Infinity) || []
    if (used.length < 2 || (start && spreadOf(before.segs.get(k)) <= EVEN)) continue
    const list = ways.map(way => way(used, before.lh, ratio)).filter(r => r?.length)
    if (list.length) options.set(k, list)
  }
  for (const [k, list] of options) bySeg.set(k, list.shift())
  if (!bySeg.size && !start) return []
  if (bySeg.size) put()
  const next = k => {
    const way = options.get(k)?.shift()
    if (way) bySeg.set(k, way)
    else {
      bySeg.delete(k)
      // בלי שורה בודדת אי אפשר כאן: הקטע חוזר למה שהיה
      if (start) live.delete(k)
    }
  }
  // בדיקה לכל קטע: אם הטורים לא השתוו – הדרך הבאה, ואם אין – בלי תיקון לאותו קטע.
  // אחר כך לכל עמוד: אם התארך יותר מהמקום הפנוי – משיכת גבול העמוד, ואם אי אפשר – הדרך הבאה בקטעים שבו
  const uid = cut => cut?.dataset.pwUid && 'data-pw-uid="' + CSS.escape(cut.dataset.pwUid) + '"'
  const pulled = new Set(base.cuts.flatMap(([, , cut], j) => (uid(cut) && fixed.includes(uid(cut)) ? [j] : [])))
  // כל סבב מודד את החיבור כולו מחדש; בחיבור של מאות עמודים – סבב בדיקה אחד בלבד
  const rounds = base.cuts.length > BIG_DOC_PAGES ? 1 : 4
  const touched = k => bySeg.has(k) || (start && live.has(k))
  let after = bySeg.size ? null : before
  for (let round = 0; round < rounds && (bySeg.size || (start && live.size)); round++) {
    after ||= measure(pm, n)
    let changed = false
    for (const k of [...bySeg.keys()])
      if (start ? spreadOf(after.segs.get(k)) > EVEN : !closer(k, after, before)) {
        next(k)
        changed = true
      }
    if (!changed) {
      for (const { j, move, room, segs } of pageMoves(base, after)) {
        let mine = segs.filter(k => touched(k))
        if (move <= 0.5 || !mine.length) continue
        // קודם משיכה (אורך העמוד לא משתנה בכלל), ורק אם אי אפשר – העמוד מתארך לתוך הגובה הפנוי שבתחתיתו
        const pull =
          touched(j) && !pulled.has(j) && (!start || move <= 2)
            ? pullRule(after.cuts[j][2], move, before.lh, ratio)
            : null
        if (pull) {
          pulled.add(j)
          bySeg.set(j, [...(bySeg.get(j) || []), pull])
        } else if (move <= room + 0.5) continue
        else {
          // בלי שורה בודדת הקטע גבוה יותר: מוותרים קודם על הקטעים שהתארכו הכי הרבה, ורק עד שהעמוד נכנס
          if (start) mine = tallest(base, after, mine, move - room)
          mine.forEach(next)
        }
        changed = true
      }
    }
    if (!changed) break
    put()
    after = null
  }
  if (!start) return []
  // נשארים רק הקטעים שהתיישרו. פסקה שנמשכת לקטע שלא התיישר – גם הקטע השני שלה עובר לניסיון הבא
  after ||= measure(pm, n)
  const over = new Set(pageMoves(base, after).flatMap(p => (p.move > p.room + 0.5 ? p.segs : [])))
  let good = [...live].filter(k => !over.has(k) && spreadOf(after.segs.get(k)) <= EVEN)
  for (let size = -1; size !== good.length;) {
    size = good.length
    const ok = new Set(good),
      bad = new Set([...base.segs].filter(([k]) => !ok.has(k)).flatMap(([, g]) => g.blocks))
    good = good.filter(k => !base.segs.get(k).blocks.some(e => bad.has(e)))
  }
  return good.map(k => ({ k, css: [...css(k), ...(bySeg.get(k) || [])].join('\n') }))
}

/** קטעי הטורים ליישור: לכל קטע – ההפרש בין הטורים, האם נשארה בו שורה בודדת, גובה שורה והפסקאות שמתחילות בו (מזהה הקטע – הפסקה הראשונה) */
export function colSegments(pm, n) {
  const m = measure(pm, n),
    pages = pagesOf(m)
  return [...m.segs]
    .map(([k, g]) => {
      const starts = g.cols.flatMap(c => c.starts).sort((a, b) => a.top - b.top)
      return {
        key: starts[0]?.e.dataset.bid || '',
        page: pages.findIndex(p => p.includes(k)),
        spread: spreadOf(g),
        lone: g.lone,
        lh: m.lh,
        blocks: starts.map(s => s.e)
      }
    })
    .filter(s => s.key)
}

/** לבדיקות: תחתית כל טור בכל קטע (פיקסלים של המסך) */
export const colBottoms = (pm, n) =>
  [...measure(pm, n).segs.values()].map(g => g.cols.filter(c => c.bottom > -Infinity).map(c => +c.bottom.toFixed(1)))
