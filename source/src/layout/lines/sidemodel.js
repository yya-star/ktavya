// המידות של דף עם שני פירושים (around.js): הרוחב של כל טור צד ומה שהוא תופס מהשורה, שורות הפתיחה, השמות, וההמשך
// שמתחת לגוף. כל פירוש קובע את שלו (content.js lookOf); מה שלא נקבע – כמו בתבנית
import { make } from './content.js'
import { band, sideBox, headRow } from './draw.js'
import { MM } from '../../util.js'
import { PAIR_BELOW } from '../../doc/notelook.js'

const PT = 96 / 72,
  SIDE_GAP = 3, // מ״מ בין הגוף לפירוש שבצדו, כמו במנוע הקודם
  SIDE_MOST = 0.44, // פירוש והרווח שלידו לא תופסים יותר מזה, כדי שיישאר מקום לגוף
  CATCH_LINE = 1.3

export const gapOf = (v, body, cw) => (body.gapUnit === 'pct' ? (v / 100) * cw : v * MM)

export function aroundModel(model, lanes, cw, L, opts) {
  const { body } = L,
    looks = lanes.slice(0, 2).map(l => l.look),
    sides = looks.map(look => measureSide(model, look, body, cw))
  lanes.slice(0, 2).forEach((l, i) => (l.width = sides[i].text))
  const own = looks.map(l => (l.titleAt && l.name) || ''),
    names = lanes.slice(0, 2).map((l, i) => (opts.sideTitles && !looks[i].titleAt && l.title) || ''),
    titles = band([1, 1], 'flow-titles'),
    flat = { first: 0, after: 0 }
  for (const h of titles.hosts) h.textContent = 'א'
  model.body.replaceChildren(titles.row)
  const pair = {
    lanes: [{}, {}],
    widths: [0.5, 0.5],
    gap: body.crownGap == null ? SIDE_GAP * MM : gapOf(body.crownGap, body, cw),
    below: opts.noteGaps ? (body.pairBelow ?? PAIR_BELOW) * MM : 0,
    titles: ['', ''],
    title: titles.row.getBoundingClientRect().height,
    tops: { 'flow-pair': flat, 'flow-wide': flat, 'flow-bottom flow-ncols': flat },
    expand: true,
    solo: 'wide',
    align: opts.alignCols
  }
  model.body.replaceChildren()
  const lines = L.template === 'gemara' ? Math.max(0, body.crownLines ?? 4) : 0,
    equal = Math.abs(sides[0].outer - sides[1].outer) < 0.5 && Math.abs(sides[0].text - sides[1].text) < 0.5
  return {
    sides,
    outer: sides.map(s => s.outer),
    cw,
    pair,
    title: Math.max(...sides.map(s => s.title)),
    titles: names,
    named: names.some(Boolean) ? { ...pair, titles: names } : null,
    heads: own.some(Boolean) ? headsModel(model, own, looks, sides) : null,
    crown: looks.map(l => l.crown ?? lines),
    crownAfter: body.crownAfter || 0,
    solo: looks.map(l => !!l.soloWrap && equal),
    catching: catchSizes(looks, body, opts.bodySize)
  }
}

function measureSide(model, look, body, cw) {
  const part = Math.min(0.42, look.sideW || body.sideWidth || 0.26),
    size = { width: 0, space: null, line: look.sideLine !== false, look: look.title }
  if (look.sideGap == null) size.width = Math.round(Math.max(40, (cw - 2 * SIDE_GAP * MM) * part))
  else {
    // הרווח נקבע במדויק, ולכן הרוחב הוא של הטקסט עצמו
    const gap = Math.max(2, Math.min(gapOf(look.sideGap, body, cw), cw * 0.1))
    size.space = gap / 2
    size.width = Math.max(40, Math.min(cw * part, cw * SIDE_MOST - gap)) + gap / 2
  }
  const wrap = make('div', 'flow-wrap'),
    { side, host } = sideBox(true, size, 'א')
  wrap.append(side)
  model.body.replaceChildren(wrap)
  const text = host.getBoundingClientRect().width,
    title = side.firstElementChild.getBoundingClientRect().height,
    outer = size.width + (parseFloat(getComputedStyle(side).marginLeft) || 0)
  model.body.replaceChildren()
  return { ...size, text, title, outer }
}

// שמות הפירושים בראש העמוד, מעל שורות הפתיחה. wide – במרכז הטור עם הרווח שלידו
function headsModel(model, names, looks, sides) {
  const spec = names.map((name, i) => ({
    name,
    size: looks[i].titleSize || 0,
    font: looks[i].titleFont || '',
    width: looks[i].titleAt === 'gap' ? sides[i].outer + (sides[i].outer - sides[i].width) : sides[i].text
  }))
  const row = headRow(spec, false)
  model.body.replaceChildren(row)
  const h = Math.max(...[...row.children].map(e => e.getBoundingClientRect().height))
  model.body.replaceChildren()
  return { spec, h }
}

// המקום של שומרי הדף: שורה אחת מתחת לתוכן, בגובה של הגדול שבהם
function catchSizes(looks, body, bodySize) {
  const own = [body.catchword ? bodySize : 0, ...looks.map(l => (l.catchword ? l.fontSize || 10 : 0))].map(
    v => v * PT * CATCH_LINE
  )
  // letter – הגובה הקטן ביותר שהשומר של הגוף נכנס בו
  return { body: own[0], letter: own[0] / CATCH_LINE, sides: own.slice(1), h: Math.max(...own) }
}
