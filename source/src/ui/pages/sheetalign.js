// יישור מדויק של הטורים בגיליון אחד של חלונית העימוד (printpane.js). בגיליון יש רק התוכן של עמוד אחד, ולכן כל
// מדידה פורסת עמוד אחד (אלפיות שנייה) ולא את כל החיבור. אותם כלים כמו "יישור טורים" (colbal.js, colalign.js), אבל
// על העותק בלבד – החיבור לא משתנה:
// שורה בודדת מותרת בקצה טור; השורה הנסתרת שלפני גבול עמוד בתוך פסקה – בלי גובה; ריווח זעיר לפני פסקאות בטור הקצר
// או צמצום הרווח בין פסקאות בטור הארוך; ואם עדיין לא שווה (מספר שורות אי־זוגי) – ריווח אותיות קטן בפסקה אחת.
// תיקון שלא קירב את הטורים, או שהאריך את הקטע – מבוטל.

import { userPrefs } from '../../ctx/prefs.js'

const MAX_LINES = 2 // לכל היותר שתי שורות רווח נוסף לפני פסקה אחת
const STEPS = [3, 6, 10, 15, 20] // אלפיות em לריווח אותיות, כמו ב"יישור טורים"
const TRACK_MAX = 20
// גימור (colFinish): כמה מותר לשורה לגדול או להצטמצם בלי שזה ייראה לעין – חלק מגובה השורה, ולכל היותר בפיקסלים
const LINE_PART = 0.08,
  LINE_MAX = 1.8

const finishOn = () => userPrefs.prefs?.colFinish === 'on'

// המרחק מקו הבסיס לתחתית האותיות, יחסית לגובה שלהן: שורה אחרונה בגופן אחר נראית שווה רק כשקווי הבסיס שווים
const descents = new Map()
let pen = null
function descentPart(e) {
  const p = e.classList.contains('flow-piece') ? e.firstElementChild || e : e,
    family = getComputedStyle(p).fontFamily
  if (!descents.has(family)) {
    pen ||= document.createElement('canvas').getContext('2d')
    pen.font = '100px ' + family
    const t = pen.measureText('א')
    descents.set(family, t.fontBoundingBoxDescent / (t.fontBoundingBoxAscent + t.fontBoundingBoxDescent) || 0)
  }
  return descents.get(family)
}

const isSpan = e => e.classList.contains('pw-span') || e.classList.contains('pw-w')

/** קטעי הטורים בזרימה: רצפים של בלוקים בין בלוקים ברוחב מלא */
function segmentsOf(flow) {
  const segs = []
  let cur = null
  for (const e of flow.children) {
    if (isSpan(e)) {
      cur = null
      continue
    }
    if (!cur) segs.push((cur = []))
    cur.push(e)
  }
  return segs
}

// שורות הטקסט של בלוק. בלי הגימור – גם מסגרת הפסקה, שהתחתית שלה כוללת את הרווח שמתחת לאותיות
function rectsOf(e) {
  const rg = document.createRange()
  if (!finishOn()) {
    rg.selectNodeContents(e)
    return rg.getClientRects()
  }
  const out = [],
    walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    rg.selectNodeContents(walk.currentNode)
    out.push(...rg.getClientRects())
  }
  return out
}

/** הטורים של קטע: לכל טור – ראש, תחתית והבלוקים שמתחילים בו */
function measure(flow, blocks, n) {
  const box = flow.getBoundingClientRect(),
    cs = getComputedStyle(flow)
  const right = box.right - (parseFloat(cs.paddingRight) || 0),
    left = box.left + (parseFloat(cs.paddingLeft) || 0)
  const gap = parseFloat(cs.columnGap) || 0,
    colW = (right - left - (n - 1) * gap) / n
  const rtl = cs.direction !== 'ltr'
  const cols = Array.from({ length: n }, () => ({ top: Infinity, bottom: -Infinity, starts: [], whole: [], end: null }))
  let lh = 0
  for (const e of blocks) {
    let first = null,
      last = null
    for (const r of rectsOf(e)) {
      if (r.width < 2 || r.height < 2) continue
      const x = (r.left + r.right) / 2
      if (x < left - 1 || x > right + 1) continue
      const k = Math.max(0, Math.min(n - 1, Math.floor((rtl ? right - x : x - left) / (colW + gap))))
      const c = cols[k]
      c.top = Math.min(c.top, r.top)
      if (r.bottom > c.bottom) {
        c.bottom = r.bottom
        c.end = { e, h: r.height }
      }
      last = { k, bottom: r.bottom }
      if (!first) first = { k, top: r.top }
      lh = Math.max(lh, Math.min(r.height, 60))
    }
    if (!first) continue
    cols[first.k].starts.push({ e, top: first.top })
    if (last.k === first.k) cols[first.k].whole.push({ e, h: last.bottom - first.top })
  }
  const used = cols.filter(c => c.bottom > -Infinity)
  if (finishOn()) for (const c of used) c.bottom -= c.end.h * descentPart(c.end.e)
  const bottoms = used.map(c => c.bottom)
  // הגובה – יחסית לראש הקטע: תיקון בקטע שמעליו (באותו סבב) מזיז את כולו
  const head = used.length ? Math.min(...used.map(c => c.top)) : 0
  return {
    used,
    lh,
    max: bottoms.length ? Math.max(...bottoms) - head : 0,
    spread: bottoms.length > 1 ? Math.max(...bottoms) - Math.min(...bottoms) : 0
  }
}

// הבלוקים שמתחילים בטור, חוץ מזה שבראשו (כל מה שבשורה הראשונה – ציון ביאור בולט מעל השורה)
const inner = (c, lh) => c.starts.filter(s => s.top > c.top + Math.max(1, (lh || 0) / 2))

// כל שינוי נשמר כך שאפשר לבטל אותו: [אלמנט, מאפיין, הערך הקודם]
function setStyles(list) {
  const undo = list.map(([e, prop]) => [e, prop, e.style.getPropertyValue(prop)])
  for (const [e, prop, v] of list) e.style.setProperty(prop, v)
  return () => {
    for (const [e, prop, v] of undo) e.style.setProperty(prop, v)
  }
}

// הטורים הקצרים מתארכים: ריווח לפני הפסקאות שמתחילות בהם
function grow(m) {
  const H = m.max,
    out = []
  for (const c of m.used) {
    const d = H - c.bottom
    if (d < 0.75) continue
    const st = inner(c, m.lh)
    if (!st.length || d / st.length > MAX_LINES * (m.lh || 30)) return null
    for (const s of st)
      out.push([s.e, 'padding-top', (parseFloat(getComputedStyle(s.e).paddingTop) || 0) + d / st.length + 'px'])
  }
  return out.length ? out : null
}

// הטורים הארוכים מתקצרים: מצמצמים את הרווח בין הפסקאות שבהם, עד גובה הטור הקצר
function shrink(m) {
  const T = Math.min(...m.used.map(c => c.bottom)),
    out = []
  for (const c of m.used) {
    const d = c.bottom - T
    if (d < 0.75) continue
    const gaps = inner(c, m.lh)
      .map(s => {
        const prev = s.e.previousElementSibling
        const mb = prev && !isSpan(prev) ? parseFloat(getComputedStyle(prev).marginBottom) || 0 : 0
        return { s, prev: mb ? prev : null, g: Math.max(mb, parseFloat(getComputedStyle(s.e).marginTop) || 0) }
      })
      .filter(x => x.g > 0.5)
    const total = gaps.reduce((a, x) => a + x.g, 0)
    if (total < d) return null
    for (const x of gaps) {
      const ng = x.g - (d * x.g) / total + 'px'
      out.push([x.s.e, 'margin-top', ng])
      if (x.prev) out.push([x.prev, 'margin-bottom', ng])
    }
  }
  return out.length ? out : null
}

// הפרש קטן מתחלק בין השורות של הפסקאות שכולן בטור: dir 1 – הקצרים מתרווחים, ‎-1 – הארוכים מצטמצמים
function finish(m, dir) {
  const want = (dir > 0 ? Math.max : Math.min)(...m.used.map(c => c.bottom)),
    out = []
  for (const c of m.used) {
    const d = want - c.bottom
    if (Math.abs(d) < 0.75) continue
    const paras = c.whole
      .map(({ e, h }) => {
        const p = e.tagName === 'P' ? e : e.classList.contains('flow-piece') ? e.querySelector('p') : null,
          line = p && parseFloat(getComputedStyle(p).lineHeight)
        return line ? { p, line, n: Math.max(1, Math.round(h / line)) } : null
      })
      .filter(Boolean)
    const lines = paras.reduce((a, x) => a + x.n, 0),
      each = d / lines
    if (!lines || Math.abs(each) > Math.min(LINE_MAX, LINE_PART * Math.min(...paras.map(x => x.line)))) return null
    for (const x of paras) out.push([x.p, 'line-height', x.line + each + 'px'])
  }
  return out.length ? out : null
}

// כמה מלאה השורה האחרונה של הפסקה (0–1)
function lastLineFill(e) {
  const r = document.createRange()
  r.selectNodeContents(e)
  const lines = [...r.getClientRects()].filter(x => x.width > 2 && x.height > 2)
  if (lines.length < 2) return null
  const last = lines.at(-1)
  const w = lines.filter(x => Math.abs(x.top - last.top) < 2).reduce((a, x) => a + x.width, 0)
  const full = Math.max(...lines.map(x => x.width))
  return full ? w / full : null
}

// ריווח אותיות בפסקה אחת, כדי שתרוויח או תפסיד שורה: צמצום לשתיים שהשורה האחרונה שלהן הכי קצרה, ריווח לשתיים הכי מלאות
function tracks(blocks) {
  // בעמוד הספר כל פסקה עטופה בקטע (flow-piece) – הריווח על הפסקה שבתוכו
  const paras = blocks
    .map(e => (e.tagName === 'P' ? e : e.classList.contains('flow-piece') ? e.querySelector('p') : null))
    .filter(Boolean)
    .map(e => ({ e, fill: lastLineFill(e) }))
    .filter(x => x.fill != null)
  if (!paras.length) return []
  const tight = [...paras].sort((a, b) => a.fill - b.fill).slice(0, 2)
  const loose = [...paras].sort((a, b) => b.fill - a.fill).slice(0, 2)
  const at = e => +e.dataset.track || 0
  const out = []
  for (const step of STEPS)
    for (const [x, d] of [
      [tight[0], -step],
      [loose[0], step],
      [tight[1], -step],
      [loose[1], step]
    ]) {
      if (!x) continue
      const t = at(x.e) + d
      if (Math.abs(t) > TRACK_MAX) continue
      out.push([
        [x.e, 'letter-spacing', t / 1000 + 'em'],
        [x.e, 'word-spacing', t / 500 + 'em']
      ])
    }
  return out
}

/**
 * מיישר את הטורים בזרימות של כמה גיליונות (.pw-pane-cols, בדף ולא מוסתרות). כל הקטעים בכל הגיליונות מתקדמים
 * יחד, ניסיון אחד בכל סבב: מדידה אחרי שינוי פורסת את הדף מחדש, ובחיבור גדול לכל פריסה יש מחיר קבוע – כך יש
 * פריסה אחת לכל סבב ולא לכל קטע.
 * rooms[i] – כמה פיקסלים הזרימה i יכולה להתארך (עד הביאורים או השוליים התחתונים); תיקון שמאריך יותר – מבוטל.
 * מחזיר את מספר הקטעים שנשארו לא שווים (והזרימה שלהם מסומנת ב־data-uneven).
 */
export function alignSheets(flows, rooms = []) {
  // הגימור לפני ריווח האותיות, שנראה לעין יותר
  const finishes = m => (finishOn() ? [finish(m, 1), finish(m, -1)] : [])
  const jobs = []
  const ns = flows.map(flow => parseInt(getComputedStyle(flow).columnCount) || 0)
  const room = flows.map((f, i) => Math.max(0, rooms[i] || 0))
  flows.forEach((flow, i) => {
    if (ns[i] < 2) return
    // השורה הנסתרת שלפני גבול עמוד: בגיליון השורה האחרונה כבר מיושרת לשני הצדדים (printsheet.js)
    for (const e of flow.querySelectorAll('.pw-cspc')) e.remove()
    for (const e of flow.children) {
      if (isSpan(e)) continue
      e.style.orphans = '1'
      e.style.widows = '1'
    }
    for (const blocks of segmentsOf(flow)) jobs.push({ i, flow, n: ns[i], blocks })
  })
  let active = []
  for (const j of jobs) {
    j.m = measure(j.flow, j.blocks, j.n)
    if (j.m.used.length < 2 || j.m.spread <= 1) continue
    j.tries = [grow(j.m), shrink(j.m), ...finishes(j.m), ...tracks(j.blocks)].filter(Boolean)
    active.push(j)
  }
  while (active.length) {
    const now = active.filter(j => j.tries.length)
    for (const j of now) j.undo = setStyles(j.tries.shift())
    const keep = now.map(j => {
      const after = measure(j.flow, j.blocks, j.n)
      const longer = Math.max(0, after.max - j.m.max - 0.5)
      if (after.used.length < 2 || after.spread >= j.m.spread - 0.5 || longer > room[j.i]) return false
      room[j.i] -= longer
      j.m = after
      // מה שנשאר (למשל אחרי ריווח אותיות) – קודם ריווח או צמצום בין פסקאות, לפי המצב החדש
      if (after.spread > 1) j.tries.unshift(...[grow(after), shrink(after), ...finishes(after)].filter(Boolean))
      return true
    })
    now.forEach((j, k) => keep[k] || j.undo())
    active = now.filter(j => j.m.spread > 1)
  }
  // גיליון שנשאר בו קטע לא שווה (בדרך כלל עמוד מלא: הגבול שלו נקבע בדפי הכתיבה) – מסומן, לספירה בחלונית
  const left = jobs.filter(j => j.m.used.length > 1 && j.m.spread > 1)
  for (const j of left) j.flow.dataset.uneven = '1'
  return left.length
}
