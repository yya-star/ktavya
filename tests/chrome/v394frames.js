// ספריית המסגרות, הפינות והשערים: מבחר, עובי קו שנדפס היטב, פינות שמתחברות לצדדים בלי רווח בכל מידות הדף, ומקום לטקסט
const { ornament, ornamentsOf, borderFrames } = await import('ky/src/shared/ornaments/registry.js')
const { openingOf, ornamentShapes } = await import('ky/src/shared/ornaments/compose.js')
const { shapesMarkup, svgOf } = await import('ky/src/shared/ornaments/svg.js')
const { titlePlan } = await import('ky/src/shared/ornaments/titleart.js')
const { BORDER, cleanDecor } = await import('ky/src/doc/pagedecor.js')
const { borderSvg } = await import('ky/src/layout/decor/border.js')
const o = {}
const frames = ornamentsOf('frame'),
  corners = ornamentsOf('corner'),
  gates = ornamentsOf('gate')

// ---------- המבחר ----------
o.enough = [frames.length >= 19, corners.length >= 12, gates.length >= 7]
o.groups = [...new Set(frames.map(f => f.group))].sort()
o.kept = [
  'corners',
  'flowers',
  'diamonds',
  'meander',
  'vine',
  'laurel',
  'crown-rule',
  'gate-arch',
  'gate-twisted'
].every(id => ornament(id))

// ---------- עובי הקווים, במ״מ, בגודל הרגיל ----------
const strokes = rec =>
  rec.kind === 'frame'
    ? [rec.corner, rec.edge, rec.side, rec.middle].flatMap(p => p?.paths || []).concat(rec.lines || [], rec.rules || [])
    : rec.paths
o.thin = [...frames, ...corners, ...gates].flatMap(rec => {
  const mm = rec.kind === 'frame' ? rec.size / rec.band : rec.kind === 'corner' ? rec.size / rec.box[0] : 0.8, // שער ב־A6
    thinnest = Math.min(...strokes(rec).flatMap(s => (s.w ? [s.w * mm] : [])))
  return thinnest < 0.17 ? [rec.id + ' ' + thinnest.toFixed(2)] : []
})

// ---------- החיבור של הפינה לצד ----------
const PX = 8 // פיקסלים במ״מ
const SIZES = [
  [80, 115],
  [113, 175],
  [170, 257],
  [250, 170]
]
async function paint(rec, w, h) {
  const shapes = ornamentShapes(rec, { x: 2, y: 2, w: w - 4, h: h - 4 }, rec.size),
    img = new Image()
  img.src =
    'data:image/svg+xml,' +
    encodeURIComponent(svgOf(w, h, shapesMarkup(shapes, { color: '#000000', light: '#000000' })))
  await img.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: w * PX, height: h * PX }),
    pen = canvas.getContext('2d', { willReadFrequently: true })
  pen.drawImage(img, 0, 0, canvas.width, canvas.height)
  return pen
}
/** הכהות לאורך חתך של הרצועה, במרחק at מקצה המסגרת; side – חתך של הצד השמאלי */
function cut(pen, at, deep, side) {
  const [a, b] = [Math.round((2 + at) * PX), Math.ceil((2 + deep) * PX)],
    d = side ? pen.getImageData(0, a, b, 1).data : pen.getImageData(a, 0, 1, b).data
  return Array.from({ length: d.length / 4 }, (_, i) => d[i * 4 + 3])
}
const gaps = []
for (const rec of frames.filter(f => f.corner))
  for (const [w, h] of SIZES) {
    const pen = await paint(rec, w, h),
      k = rec.size / rec.band,
      deep = Math.max(rec.band, rec.corner.box[1]) * k
    for (const side of [false, true]) {
      const seam = rec.corner.box[side ? 1 : 0] * k,
        near = [-3, 3].map(d => cut(pen, seam + d / PX, deep, side)),
        mid = [-1, 0, 1].map(d => cut(pen, seam + d / PX, deep, side)),
        // דיו משני צידי החיבור, ורווח בתוכו. קווים שמצטלבים בחיבור צרים שם, ולכן מחפשים גם בשורות הסמוכות
        open = near[0].filter(
          (v, i) => v > 200 && near[1][i] > 200 && mid.some(m => Math.max(...m.slice(Math.max(0, i - 4), i + 5)) < 200)
        ).length
      if (open) gaps.push(`${rec.id} ${w}×${h} ${side ? 'צד' : 'למעלה'}: ${open}`)
      for (const l of rec.lines || []) {
        if (!(l.sides || 'trbl').includes(side ? 'l' : 't')) continue
        // כל קו של הצד ממשיך לתוך הפינה
        const row = Math.floor((2 + l.at * k) * PX)
        if (Math.max(near[0][row - 1], near[0][row], near[0][row + 1]) < 120)
          gaps.push(`${rec.id} ${w}×${h} ${side ? 'צד' : 'למעלה'}: קו ${l.at} נקטע`)
      }
    }
  }
o.gaps = gaps

// ---------- מקום לטקסט, ועמוד קטן ----------
o.narrow = gates.flatMap(rec =>
  [...SIZES].flatMap(([w, h]) => {
    const open = openingOf(rec, { x: 0, y: 0, w, h }, 0)
    return open.w >= Math.min(w, h) * 0.38 && open.h >= h * 0.5 ? [] : [`${rec.id} ${w}×${h}`]
  })
)
// מסגרת בגודל הרגיל דקה יותר ב־A6, וגודל שנבחר ביד לא משתנה
const inset = (art, w, h) => Math.round(titlePlan({ art }, { w, h }, 1).inset.top * 10) / 10
o.small = [
  inset({ frame: 'laurel' }, 80, 115),
  inset({ frame: 'laurel' }, 130, 190),
  inset({ frame: 'laurel', size: 9 }, 80, 115)
]
// שער בעמוד לרוחב לא נמתח בלי גבול
const wide = ornamentShapes(ornament('gate-stones'), { x: 0, y: 0, w: 250, h: 170 }).flatMap(s =>
  s.path.flatMap(([, ...v]) => v.filter((_, i) => !(i % 2)))
)
o.wide = [Math.min(...wide) > 45, Math.max(...wide) < 205]

// ---------- גבולות עמוד ----------
const page = { w: 794, h: 1123, top: 80, right: 80, bottom: 80, left: 80, headTop: 80, footBottom: 80 }
o.borders = borderFrames().length === frames.filter(f => f.border).length + corners.length
o.drawn = borderFrames().every(f => {
  const { border } = cleanDecor({ border: { ...BORDER, style: f.id, width: 15 } })
  return border.style === f.id && borderSvg(border, page).includes('<path')
})
o.unknown = cleanDecor({ border: { ...BORDER, style: 'gate-ark' } }).border.style // שער אינו גבול של עמוד
return o
