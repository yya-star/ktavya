// רשת שורות לטורי הגוף: הרווח שלפני כל פסקה מתעגל, כך שהיא מתחילה במרחק של שורות שלמות מראש הטור, והשורות בטורים
// עומדות זו מול זו. חשבון בלבד; כותרת, טבלה או תמונה תופסות את גובהן, והרווח שאחריהן מחזיר את הטקסט לרשת

const NEAR = 0.05

/** גובה השורה הנפוץ בפסקאות הרגילות שבטורים @param {any[]} items @param {any} band */
function pitchOf(items, band) {
  const count = new Map()
  for (const it of items) {
    if (it.band !== band || !it.lines || it.solid || it.rows || it.heading) continue
    for (const { h } of it.lines) {
      const key = Math.round(h * 100) / 100
      count.set(key, (count.get(key) || 0) + 1)
    }
  }
  let pitch = 0
  for (const [h, n] of count) if (h > 1 && n > (count.get(pitch) || 0)) pitch = h
  return pitch
}

/** גובה השורה בכל רוחב שיש בו טורים @param {any[]} items @returns {Map<any, number>} */
export const pitchesOf = items =>
  new Map([...new Set(items.map(it => it.band))].filter(b => b?.cols > 1).map(b => [b, pitchOf(items, b)]))

/** @param {Map<any, number>} a @param {Map<any, number>} [b] */
export const samePitches = (a, b) => !!b && [...a].every(([band, h]) => !b.has(band) || b.get(band) === h)

export const heightOf = it => it.padTop + it.lines.reduce((a, l) => a + l.h, 0) + it.padBottom

/** טקסט רגיל בגובה שורה אחר: הוא לא עומד על הרשת, ועיגול הרווח שלידו רק היה מוסיף מקום ריק @param {any} it */
export const offGrid = (it, pitch) =>
  !it.solid && !it.rows && !it.heading && it.lines.some(l => Math.abs(l.h - pitch) > NEAR)

/** הרווח הקרוב ביותר ל־natural שמחזיר לרשת אחרי בלוק בגובה above @returns {number} */
export function snap(natural, above, pitch) {
  const over = above % pitch,
    rest = over < NEAR || pitch - over < NEAR ? 0 : pitch - over
  let gap = rest + Math.round((natural - rest) / pitch) * pitch
  // רווח שרואים לא נעלם: כותרת לא נדבקת לטקסט
  if (gap < 0 || (gap < natural / 2 && natural > pitch / 4)) gap += pitch
  return gap
}

const plain = (p, pitch) => {
  const { block: b, from, to } = p
  if (b.solid || b.rows || b.cap || b.fig || b.heading) return false
  for (let l = from; l < to; l++) if (Math.abs(b.lines[l].h - pitch) > NEAR) return false
  return true
}

/** מרווח את כל שורות הרשת באותה מידה, כדי שיישארו זו מול זו @param {any} run @param {number} px בכמה הרצף גדל */
export function spreadRows(run, px) {
  const { pitch } = run,
    step = px / (rowsOf(run) - 1)
  for (const col of run.columns) {
    let y = 0,
      last = 0
    for (const p of col) {
      const { block: b, from, to } = p
      y += p.above + (from ? b.enter : b.padTop)
      const row = Math.round(y / pitch)
      p.lead = (p.lead || 0) + step * (row - last)
      last = row
      for (let l = from; l < to; l++) y += b.lines[l].h + (l + 1 < to ? p.spread || 0 : 0)
      if (plain(p, pitch)) {
        p.spread = (p.spread || 0) + step
        last += to - from - 1
      }
      if (to === b.lines.length) y += b.padBottom
    }
  }
  run.height += px
}
export const rowsOf = run => Math.round(run.height / run.pitch)
