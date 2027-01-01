// גוף בטורים: חשבון בלבד. יחידה = שורה, עם מה שנוסף לה בראש טור או בסופו:
//   h – גובה · base – קו הבסיס מראש היחידה · before – רווח מעליה (נעלם בראש טור) · enter/leave – ריפוד כשפסקה נחתכת
//   added – כמה מ־before נוסף בעיגול לרשת השורות
//   open – מותר להתחיל בה טור · forced – מעבר טור לפניה · tied – צמודה לכותרת שמעליה

const FIT = 0.05

// ממלא טורים בגובה נתון, כל טור עד המעבר המותר הרחוק ביותר. next – הגובה הקטן ביותר שישנה משהו
function pack(units, n, cols, height) {
  let k = 0,
    next = Infinity
  for (let c = 0; c < cols && k < n; c++) {
    let y = units[k].enter,
      cut = k,
      i = k
    for (; i < n; i++) {
      const u = units[i]
      if (i > k && u.forced) {
        cut = i
        break
      }
      y += u.h + (i > k ? u.before : 0)
      const can = i + 1 === n || units[i + 1].open || units[i + 1].forced
      if (!can) continue
      if (y + u.leave > height + FIT) {
        next = Math.min(next, y + u.leave)
        break
      }
      cut = i + 1
    }
    if (cut === k) break
    k = cut
  }
  return { count: k, next }
}

/** הגובה הקטן ביותר שבו n היחידות הראשונות נכנסות בטורים; Infinity אם לא עד limit
 * @param {any[]} units @param {number} n @param {number} cols @param {number} from גובה התחלתי @param {number} limit */
export function balance(units, n, cols, from, limit) {
  let height = from
  while (height <= limit + FIT) {
    const got = pack(units, n, cols, height)
    if (got.count >= n) return height
    height = got.next
  }
  return Infinity
}

/** מקומות המעבר בין הטורים: אף טור לא גבוה מ־height, והפערים קטנים ככל האפשר; מה שחסר – בטורים האחרונים
 * @returns {number[]} סוף כל טור */
export function split(units, n, cols, height) {
  let best = [{ cost: 0, ends: [] }]
  for (let c = 0; c < cols; c++) {
    const after = [],
      weight = 1 + 0.01 * (cols - 1 - c)
    for (let s = 0; s <= n; s++) {
      const p = best[s]
      if (!p) continue
      const offer = (e, h) => {
        const cost = p.cost + weight * (height - h) ** 2
        if (!after[e] || cost < after[e].cost) after[e] = { cost, ends: [...p.ends, e] }
      }
      if (s === n) {
        offer(n, 0)
        continue
      }
      let y = units[s].enter
      for (let i = s; i < n; i++) {
        const u = units[i]
        if (i > s && u.forced) break
        y += u.h + (i > s ? u.before : 0)
        if (y > height + FIT) break
        if (y + u.leave > height + FIT) continue
        if (i + 1 === n || units[i + 1].open || units[i + 1].forced) offer(i + 1, y + u.leave)
      }
    }
    best = after
  }
  return best[n].ends
}

/** הפער הגדול ביותר שנשאר בין הטורים אחרי היישור @param {number} [pitch] גובה השורה ברשת @param {boolean} [more] */
export function leftover(units, ends, pitch = 0, more = false) {
  const depths = depthsOf(units, ends),
    target = Math.max(...depths)
  return Math.max(
    ...stretch(units, ends, pitch, more).map((x, c) => (x.para || x.line || x.rows ? 0 : target - depths[c]))
  )
}

/** הרווח הריק בתחתית הטורים: בטור הקצר ביותר, ובממוצע לטור @returns {{ most: number, mean: number }} */
export function holes(units, ends) {
  const depths = depthsOf(units, ends),
    target = Math.max(...depths)
  return { most: target - Math.min(...depths), mean: depths.reduce((a, d) => a + target - d, 0) / depths.length }
}

/** האם הטורים נגמרים בגבהים שונים, לפני מתיחה */
export function uneven(units, ends) {
  const depths = depthsOf(units, ends).filter((_, c) => ends[c] > (ends[c - 1] || 0))
  return Math.max(...depths) - Math.min(...depths) > 1
}

// מראש הטור עד קו הבסיס של השורה האחרונה בו
function depthsOf(units, ends) {
  let s = 0
  return ends.map(e => {
    if (e === s) return 0
    let y = units[s].enter
    for (let i = s; i < e; i++) y += (i > s ? units[i].before : 0) + (i + 1 < e ? units[i].h : units[i].base)
    s = e
    return y
  })
}

const PARA_PART = 0.5, // כמה רווח מותר להוסיף לפני פסקה, בגובהי שורה
  PARA_PART_MORE = 1, // ואחרי לחיצה על "יישור טורים"
  LINE_PART = 0.08, // ובין שורות – חלק מגובה השורה
  LINE_MAX = 1.8 // ולכל היותר בפיקסלים

const GRID_NEAR = 0.5 // פיקסלים: פער שהוא שורות שלמות
const ROW_TAKEN = 0.25, // פסקה שהעיגול לרשת כבר הוסיף לפניה יותר מחלק זה של שורה מקבלת שורה ריקה רק כשאין אחרות
  GAP_MOST = 2 // ולא יותר מכך שורות ריקות בסך הכול לפני פסקה אחת

// ברשת השורות: טור שחסרות בו שורות שלמות מקבל שורה ריקה לפני פסקאות שבו, והשורות נשארות זו מול זו.
// rows – היחידה → התוספת שלפניה; null – הפער אינו שורות שלמות, או שאין בטור מספיק פסקאות
function wholeRows(units, from, e, missing, pitch) {
  const count = Math.round(missing / pitch)
  if (count < 1 || Math.abs(missing - count * pitch) > GRID_NEAR) return null
  const may = [],
    free = []
  for (let i = from + 1; i < e; i++) {
    const { l, tied, before, added = 0 } = units[i]
    if (l || tied || before + pitch > pitch * GAP_MOST + GRID_NEAR) continue
    may.push(i)
    if (added <= pitch * ROW_TAKEN) free.push(i)
  }
  const starts = free.length < count ? may : free
  if (starts.length < count) return null
  // מפוזרות לאורך הטור
  const rows = new Map()
  for (let k = 0; k < count; k++) rows.set(starts[Math.floor(((k + 0.5) * starts.length) / count)], missing / count)
  return rows
}

/** יישור תחתית הטורים: הפער של כל טור מתחלק לפני הפסקאות שבו, ומה שנשאר – בין השורות. פער גדול מדי נשאר כמו שהוא.
 * ברשת השורות (pitch) – שורות ריקות שלמות, כשאפשר
 * @param {number} [pitch] @param {boolean} [more] @returns {{ para: number, line: number, rows?: Map<number, number> }[]} התוספת בכל טור */
export function stretch(units, ends, pitch = 0, more = false) {
  const depths = depthsOf(units, ends),
    target = Math.max(...depths)
  let s = 0
  return ends.map((e, c) => {
    const from = s,
      missing = target - depths[c]
    s = e
    const none = { para: 0, line: 0 }
    if (missing < 0.05 || e - from < 2) return none
    const rows = pitch ? wholeRows(units, from, e, missing, pitch) : null
    if (rows) return { para: 0, line: 0, rows }
    let paras = 0,
      lines = 0,
      small = Infinity
    for (let i = from; i < e; i++) {
      small = Math.min(small, units[i].h)
      if (i === from) continue
      if (units[i].l) lines++
      else paras++
    }
    const perPara = paras ? Math.min(missing / paras, small * (more ? PARA_PART_MORE : PARA_PART)) : 0,
      rest = missing - perPara * paras,
      perLine = rest > 0.01 ? rest / Math.max(1, lines) : 0
    if (perLine > (lines ? Math.min(LINE_MAX, small * LINE_PART) : 0)) return none
    return { para: perPara, line: perLine }
  })
}
