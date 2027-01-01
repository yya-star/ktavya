// ספריית העיטורים: כל הרשומות תקינות, ומכל רשומה יוצאים ציור SVG וציור Word תקינים שלא חורגים מהמקום שלהם
const { ORNAMENTS, ornament, ornamentsOf, borderFrames } = await import('ky/src/shared/ornaments/registry.js')
const { KINDS, ornamentProblems } = await import('ky/src/shared/ornaments/format.js')
const { openingOf, ornamentShapes, pieceSize } = await import('ky/src/shared/ornaments/compose.js')
const { pathBounds, readPath, writePath } = await import('ky/src/shared/ornaments/path.js')
const { inks, shapesMarkup, svgOf } = await import('ky/src/shared/ornaments/svg.js')
const { artBehind, artInline } = await import('ky/src/io/export/docxart.js')
const { cleanArt, titlePlan } = await import('ky/src/shared/ornaments/titleart.js')
const { BORDER_ORNAMENTS } = await import('ky/src/doc/pagedecor.js')
const o = {}
const parses = xml => !new DOMParser().parseFromString(xml, 'application/xml').querySelector('parsererror')
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'

// ---------- הרשומות ----------
const ids = ORNAMENTS.map(r => r.id)
o.problems = ORNAMENTS.flatMap(ornamentProblems)
o.twice = ids.filter((id, i) => ids.indexOf(id) !== i)
o.kinds = KINDS.filter(([k]) => !ornamentsOf(k).length).map(([k]) => k) // סוג בלי אף עיטור
o.hidden = ornamentsOf(...KINDS.map(([k]) => k)).filter(r => r.hidden).length
o.unknown = [ornament('nothing'), ornament(null)]
o.borders = ['corners', 'flowers', 'diamonds', 'meander', 'vine'].every(id => borderFrames().some(f => f.id === id))
o.borderNames = BORDER_ORNAMENTS.length === borderFrames().length

// ---------- הציור, בכמה יחסים ----------
const bad = []
for (const rec of ORNAMENTS)
  for (const [w, h] of [
    [170, 257],
    [110, 180],
    [250, 170]
  ]) {
    const frame = ['frame', 'gate', 'corner'].includes(rec.kind),
      size = frame ? { w, h } : pieceSize(rec, w, 1),
      thick = frame ? rec.size || 0 : 0,
      rect = { x: 0, y: 0, ...size },
      shapes = ornamentShapes(rec, rect, thick),
      say = why => bad.push(rec.id + ' ' + w + '×' + h + ': ' + why)
    if (!shapes.length) say('אין צורות')
    if (shapes.some(s => s.path.flat().some(v => typeof v === 'number' && !Number.isFinite(v)))) say('מספר לא תקין')
    const all = pathBounds(shapes.flatMap(s => s.path)),
      slack = Math.max(size.w, size.h) * 0.05
    if (all[0] < -slack || all[1] < -slack || all[2] > size.w + slack || all[3] > size.h + slack) say('חורג')
    const svg = svgOf(size.w, size.h, shapesMarkup(shapes, { color: '#123456' }))
    if (!parses(svg) || /NaN|undefined/.test(svg)) say('SVG')
    const art = { shapes, ...size, id: 1000, name: 'בדיקה', color: '#123456' }
    for (const xml of [artBehind(art, { x: 5, y: 5 }), artInline(art)])
      if (!parses(`<w:p ${W}>${xml}</w:p>`) || /NaN|undefined/.test(xml)) say('Word')
    const open = openingOf(rec, rect, thick)
    if (frame && !(open.w > w * 0.3 && open.h > h * 0.4 && open.x >= 0 && open.y >= 0)) say('אין מקום לטקסט')
  }
o.bad = bad

// ---------- נתיבים, צבעים, וניקוי ערכים מקובץ ----------
o.path = [
  writePath(readPath('M0 0H10V5Q12 6 10 8T10 12Z')),
  writePath(readPath('M0 5A5 5 0 0 1 10 5')),
  writePath(readPath('M1 1C2 2 3 3 4 4S6 6 7 7'))
]
o.throws = ['M0', 'm0 0', 'M0 0L5', 'M0 0<script>'].map(d => {
  try {
    readPath(d)
    return 'עבר'
  } catch {
    return 'נדחה'
  }
})
o.inks = [inks({ color: '#000000' }), inks({ color: 'red;x', light: '#ABCDEF' })]
o.clean = [
  cleanArt({ frame: 'laurel', color: 'url(x)', size: 900, place: 'left', extra: 1 }),
  cleanArt({ frame: '"><b>', head: 5, tail: 'tail-spray' }),
  cleanArt({}),
  cleanArt('x'),
  cleanArt({ frame: 'from-the-future', place: 'top' })
]
o.future = titlePlan({ art: { frame: 'from-the-future' } }, { w: 170, h: 257 }, 1).shapes.length
o.wrongKind = titlePlan({ art: { frame: 'tail-spray' } }, { w: 170, h: 257 }, 1).shapes.length
return o
