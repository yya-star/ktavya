// גוף בטורים: חשבון בלבד. יחידה = שורה, עם מה שנוסף לה בראש טור או בסופו:
//   h – גובה · base – קו הבסיס מראש היחידה · before – רווח מעליה (נעלם בראש טור) · enter/leave – ריפוד כשפסקה נחתכת
//   open – מותר להתחיל בה טור · forced – מעבר טור לפניה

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

/** הפער הגדול ביותר שנשאר בין הטורים אחרי היישור */
export function leftover(units, ends) {
  const depths = depthsOf(units, ends),
    target = Math.max(...depths)
  return Math.max(...stretch(units, ends).map((x, c) => (x.para || x.line ? 0 : target - depths[c])))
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
  LINE_PART = 0.08, // ובין שורות – חלק מגובה השורה
  LINE_MAX = 1.8 // ולכל היותר בפיקסלים

/** יישור תחתית הטורים: הפער של כל טור מתחלק לפני הפסקאות שבו, ומה שנשאר – בין השורות. פער גדול מדי נשאר כמו שהוא
 * @returns {{ para: number, line: number }[]} התוספת בכל טור */
export function stretch(units, ends) {
  const depths = depthsOf(units, ends),
    target = Math.max(...depths)
  let s = 0
  return ends.map((e, c) => {
    const from = s,
      missing = target - depths[c]
    s = e
    const none = { para: 0, line: 0 }
    if (missing < 0.05 || e - from < 2) return none
    let paras = 0,
      lines = 0,
      small = Infinity
    for (let i = from; i < e; i++) {
      small = Math.min(small, units[i].h)
      if (i === from) continue
      if (units[i].l) lines++
      else paras++
    }
    const perPara = paras ? Math.min(missing / paras, small * PARA_PART) : 0,
      rest = missing - perPara * paras,
      perLine = rest > 0.01 ? rest / Math.max(1, lines) : 0
    if (perLine > (lines ? Math.min(LINE_MAX, small * LINE_PART) : 0)) return none
    return { para: perPara, line: perLine }
  })
}
