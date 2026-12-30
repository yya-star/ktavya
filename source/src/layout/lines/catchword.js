// שומרי דף: מתחת לתוכן של העמוד – המילה שבה פותח בעמוד הבא הטקסט, או כל אחד מהפירושים שמשני צדיו.
// המקום שלהם נשמר מראש בגובה העמוד (sidemodel.js), ולכן הם לא משנים את החלוקה לעמודים
const FIRST = /\S+/,
  PART = 0.2 // הרוחב של שומר, חלק מרוחב הטקסט

/** @param {any} flow @param {any} A המידות של הדף @returns {any[]} לכל עמוד: הטקסט של כל שומר, והמקום שלו */
export function catchwords(flow, A) {
  const { log, items, lanes } = flow
  if (!A?.catching.h) return log.map(() => null)
  // בסוף החיבור כל הביאורים כבר בעמודים, גם כשהעמודים האחרונים נלקחו מהעימוד הקודם ו־flow.at לא התקדם
  const last = flow.done ? { lanes: lanes.map(l => ({ n: l.notes.length, l: 0 })) } : flow.at
  return log.map(({ data }, i) => {
    const next = log[i + 1]
    if (!next || !data.wrap || !next.data.wrap || next.data.section) return null
    const after = log[i + 2]?.at || last,
      words = [0, 1].map(k => {
        const from = next.at.lanes[k],
          to = after.lanes[k]
        return A.catching.sides[k] && (to.n > from.n || to.l !== from.l) ? wordAt(lanes[k].notes[from.n], from.l) : ''
      }),
      body = A.catching.body && next.data.body.length ? bodyWord(items[next.at.b], next.at.l) : ''
    if (!body && !words.some(Boolean)) return null
    const goesOn = next.at.lanes.slice(0, 2).map(p => p.n < p.need)
    return { body, words, goesOn, styles: words.map((w, k) => w && noteStyle(lanes[k].notes[next.at.lanes[k].n])) }
  })
}
const bodyWord = (it, l) => (!it || it.brk || it.rows ? '' : wordAt(it, l))
function wordAt(b, l) {
  if (!b) return ''
  const label = l ? '' : b.el.querySelector(':scope > .sl')?.textContent || '',
    text = b.seg?.length && !b.solid ? b.text.slice(b.seg[l]?.from ?? 0) : b.el.textContent
  return (text.startsWith(label) ? text.slice(label.length) : text).match(FIRST)?.[0] || ''
}
const noteStyle = b => ({ fontFamily: b.el.style.fontFamily, fontSize: b.el.style.fontSize })

/** איפה כל שומר: [טקסט, מימין, רוחב, גובה, עיצוב]. swap – הפירוש הראשון משמאל @returns {any[]} */
export function catchPlaces({ body, words, goesOn, styles }, data, A, swap, bodyLook) {
  const { wrap } = data,
    { cw, outer, pair } = A,
    { below } = wrap,
    floor = data.bodyHeight,
    out = []
  // x נמדד מהצד הימני של הטקסט. השומר עומד בסוף השורה, ושניים לא עומדים באותו מקום
  const put = (text, right, room, y, look) => {
    const width = Math.min(room, cw * PART),
      x = right + room - width
    if (!out.some(o => o.y === y && x < o.x + o.width - 1 && o.x < x + width - 1)) out.push({ text, x, width, y, look })
  }
  const right = i => (i === 0) !== swap,
    half = (cw - pair.gap) / 2
  // קודם מי שנמשך לעמוד הבא: המקום שלו קובע
  for (const i of goesOn[1] && !goesOn[0] ? [1, 0] : [0, 1]) {
    if (!words[i]) continue
    const wide = goesOn[i] && below?.got[i] && below.bands.some(b => b.kind === 'flow-wide'),
      inPair = below?.bands.some(b => b.kind === 'flow-pair')
    if (wide) put(words[i], 0, cw, floor, styles[i])
    else if (inPair || (!wrap.cols[i] && wrap.crown?.[i]))
      put(words[i], right(i) ? 0 : cw - half, half, floor, styles[i])
    // פירוש שעומד בשני הצדדים נגמר בטור השני, ומי שלא נמצא בעמוד – אין לו טור שהשומר יעמוד מתחתיו
    else if (wrap.solo < 0 || wrap.solo === i) {
      const col = wrap.solo === i && wrap.cols[1 - i] ? 1 - i : i
      put(words[i], right(col) ? 0 : cw - A.sides[col].text, A.sides[col].text, floor, styles[i])
    }
  }
  if (body) {
    // ליד טור שיורד מתחת לגוף, השומר של הגוף עומד בין הטורים
    const near = lastNear(data),
      taken = near.map((on, i) => (on ? outer[i] : 0)),
      [r, l] = swap ? taken.reverse() : taken,
      y = below ? floor - below.h - wrap.base + wrap.low : floor
    put(body, r, cw - r - l, y, bodyLook)
  }
  return out
}
function lastNear(data) {
  const p = data.body.at(-1)?.pieces.at(-1),
    line = p?.block.lines.slice(p.from, p.to).at(-1)
  return p?.near || line?.near || [false, false]
}
