// חלוקה לעמודים (paginate)
import { MM } from '../../util.js'
import { geometry } from './measure.js'

// ---------- חלוקה לעמודים ----------
export function paginate(meta, measured) {
  const L = meta.layout
  const g = geometry(meta, 0)
  const contentH = g.ch
  const streams = measured.streams.filter(s => !s.margin)
  const bottom = streams.filter(s => !s.isSide)
  const side = streams.filter(s => s.isSide)
  const gapNotes = (L.notesGap || 3) * MM
  // קבוצות מדורים בתחתית (צד לצד)
  const groups = []
  for (const s of bottom) {
    if (s.sec.sideBySide && groups.length) groups[groups.length - 1].push(s)
    else groups.push([s])
  }
  const titleH = s => (s.sec.showTitle ? s.lh * 1.15 : 0)
  const secH = (s, lines) => (lines > 0 ? titleH(s) + Math.ceil(lines / s.cols) * s.lh : 0)
  const gapGroup = 2 * MM

  const cur = new Map(streams.map(s => [s, 0]))
  const pend = new Map(streams.map(s => [s, 0]))

  function heightFor(bodyH, need) {
    let bottomH = 0
    for (const grp of groups) {
      let groupH = 0
      for (const s of grp) groupH = Math.max(groupH, secH(s, need.get(s) - cur.get(s)))
      if (groupH > 0) bottomH += groupH + (bottomH ? gapGroup : 0)
    }
    let sideH = 0
    for (const s of side) sideH = Math.max(sideH, secH(s, need.get(s) - cur.get(s)))
    const areaH = Math.max(bodyH, sideH)
    return areaH + (bottomH ? bottomH + gapNotes : 0)
  }
  function applyMarker(need, mk) {
    const ids = measured.descendants.get(mk.id) || [mk.id]
    for (const id of ids) {
      const ni = measured.noteInfo.get(id)
      if (ni && !ni.st.margin) need.set(ni.st, Math.max(need.get(ni.st), ni.end))
    }
  }

  const pages = []
  let pageTop = 0,
    mi = 0
  const cands = measured.candList
  let guard = 0
  while (guard++ < 5000) {
    const bodyLeft = pageTop < measured.bodyEnd - 1
    const notesLeft = streams.some(s => cur.get(s) < (bodyLeft ? pend.get(s) : s.total))
    if (!bodyLeft && !notesLeft) break
    let best = null
    const need = new Map(pend)
    if (!bodyLeft) for (const s of streams) need.set(s, s.total)
    let j = mi
    let firstC = null
    if (bodyLeft) {
      for (const c of cands) {
        if (c <= pageTop + 0.5) continue
        if (firstC == null) firstC = c
        while (j < measured.markers.length && measured.markers[j].y < c) {
          applyMarker(need, measured.markers[j])
          j++
        }
        const bodyH = c - pageTop
        if (bodyH > contentH + 0.5) break
        if (heightFor(bodyH, need) <= contentH + 0.5) best = { c, need: new Map(need), j }
        if (measured.forced.has(c)) break
      }
      // אחרי הגוף – כל ההערות שנותרו
    } else {
      if (heightFor(0, need) <= contentH + 0.5) best = { c: pageTop, need: new Map(need), j }
    }
    const page = { y0: pageTop, y1: pageTop, secs: new Map(), partial: false }
    if (best) {
      page.y1 = best.c
      for (const s of streams) {
        page.secs.set(s, [cur.get(s), best.need.get(s)])
        cur.set(s, best.need.get(s))
        pend.set(s, best.need.get(s))
      }
      mi = best.j
    } else {
      // חלוקה חלקית: מעט גוף, ההערות ממשיכות לעמוד הבא
      page.partial = true
      let c = bodyLeft ? firstC : pageTop
      if (c != null && c - pageTop > contentH) {
        c = pageTop + contentH
        measured.issues.push({ kind: 'clip', page: pages.length, msg: 'רכיב גבוה מגובה העמוד נחתך' })
      }
      if (c == null) c = measured.bodyEnd
      const need2 = new Map(pend)
      if (!bodyLeft) for (const s of streams) need2.set(s, s.total)
      let k = mi
      while (k < measured.markers.length && measured.markers[k].y < c) {
        applyMarker(need2, measured.markers[k])
        k++
      }
      mi = k
      const bodyH = c - pageTop
      let remaining = contentH - bodyH - gapNotes
      for (const grp of groups) {
        let groupH = 0
        for (const s of grp) {
          const want = need2.get(s) - cur.get(s)
          if (want <= 0) {
            page.secs.set(s, [cur.get(s), cur.get(s)])
            continue
          }
          const fitLines = Math.max(0, Math.floor((remaining - titleH(s) + 0.5) / s.lh)) * s.cols
          const show = Math.max(0, Math.min(want, fitLines))
          page.secs.set(s, [cur.get(s), cur.get(s) + show])
          groupH = Math.max(groupH, secH(s, show))
        }
        if (groupH > 0) remaining -= groupH + gapGroup
      }
      const bottomUsed = contentH - remaining - gapNotes
      for (const s of side) {
        const want = need2.get(s) - cur.get(s)
        const cap = Math.max(0, Math.floor((contentH - Math.max(0, bottomUsed - bodyH) - titleH(s)) / s.lh))
        const show = Math.max(0, Math.min(want, cap))
        page.secs.set(s, [cur.get(s), cur.get(s) + show])
      }
      for (const s of streams) {
        const [, b] = page.secs.get(s) || [cur.get(s), cur.get(s)]
        cur.set(s, b)
        pend.set(s, Math.max(pend.get(s), need2.get(s)))
      }
      page.y1 = c
      // מניעת לולאה אינסופית
      if (page.y1 <= pageTop && ![...page.secs.values()].some(([a, b]) => b > a)) {
        for (const s of streams) {
          const t = bodyLeft ? pend.get(s) : s.total
          page.secs.set(s, [cur.get(s), t])
          cur.set(s, t)
        }
        measured.issues.push({ kind: 'overflow', page: pages.length, msg: 'לא נמצא מקום להערות – הוצגו בחריגה' })
      }
    }
    pages.push(page)
    pageTop = page.y1
  }
  if (pageTop < measured.bodyEnd - 1 || streams.some(s => cur.get(s) < s.total))
    throw new Error('העימוד הקלאסי הגיע למגבלת העמודים לפני סוף החיבור. ההפקה נעצרה.')
  return pages
}
