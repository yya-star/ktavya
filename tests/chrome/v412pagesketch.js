// ההמחשות של הדף: בכל מקום אזורים עם שם וצבע, לפי המקום שבו העימוד מציב כל חלק.
// "שני עמודים זה מול זה" (ui/dialogs/layoutsketch.js), והכרטיסים ומפת המדורים (ui/shell/pageshapes.js)
const { layoutSketch } = await import('ky/src/ui/dialogs/layoutsketch.js')
const { PAGE_SHAPES, pageFigure, templateFigure, unnamed } = await import('ky/src/ui/shell/pageshapes.js')
const { newDocMeta, templateLayout, applyBookPreset } = await import('ky/src/doc/model.js')
const { startGroups, splitPair } = await import('ky/src/doc/notegroups.js')
const host = document.createElement('div')
host.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:9999'
document.body.append(host)
const meta = newDocMeta('ציור')

// כל אזור לפי הפינות שלו, באחוזים מהשטח; name – מקום השם
const areas = root =>
  [...root.querySelectorAll('.psh-named')].map(cell => {
    const r = cell.getBoundingClientRect(),
      points = cell
        .querySelector('polygon')
        .getAttribute('points')
        .split(' ')
        .map(p => p.split(',').map(Number))
    return {
      name: cell.textContent,
      cell,
      r,
      text: cell.querySelector('strong, span').getBoundingClientRect(),
      points: points.map(([x, y]) => [r.left + (x * r.width) / 100, r.top + (y * r.height) / 100])
    }
  })
// האם נקודה בתוך המצולע
const holds = (points, x, y) =>
  points.reduce((inside, [x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length]
    return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !inside : inside
  }, false)
// כל שם עומד כולו בתוך האזור שלו, ואין אזור שמכסה אזור אחר
const check = list => ({
  names: list.every(a =>
    [
      [a.text.left + 1, a.text.top + 1],
      [a.text.right - 1, a.text.top + 1],
      [a.text.left + 1, a.text.bottom - 2],
      [a.text.right - 1, a.text.bottom - 2]
    ].every(([x, y]) => holds(a.points, x, y))
  ),
  apart: list.every(a => {
    const x = a.text.left + a.text.width / 2,
      y = a.text.top + a.text.height / 2
    return list.every(b => b === a || !holds(b.points, x, y))
  })
})
const draw = L => {
  host.replaceChildren(layoutSketch(L, s => s.title || s.id))
  return [...host.querySelectorAll('.ls-sheet')].map(areas)
}
const out = { sketches: {}, cards: {} }

// בכל תבנית: סדר החלקים, השמות בתוך האזורים, והעמודים זה מול זה הפוכים בצדדים
for (const id of ['regular', 'classic', 'mb', 'sa', 'gemara', 'nehardea', 'friedman', 'parallel']) {
  const m = newDocMeta('ציור')
  if (id === 'parallel') m.layout = templateLayout(id, m.systems)
  else applyBookPreset(m, id)
  out.sketches[id] = draw(m.layout).map(list => ({
    parts: list.map(a => a.name + (a.points.length > 4 ? ' ⌐' : '') + (a.cell.querySelector('line') ? ' ║' : '')),
    ...check(list)
  }))
}

// דף גמרא שיש בו רק פירוש אחד: הוא עומד משני צדי הטקסט
{
  const m = newDocMeta('ציור')
  applyBookPreset(m, 'nehardea')
  m.layout.sections.find(s => s.id === 'x2').systems = []
  const [list] = draw(m.layout),
    [note, body] = list,
    gap = side => Math.abs(note.r[side] - body.r[side])
  out.single = {
    parts: list.map(a => a.name),
    wide: note.points.length === 8,
    middle: Math.abs(gap('left') - gap('right')) < 1,
    ...check(list)
  }
}

// משנה ברורה: שני הביאורים זה לצד זה, והשני ממשיך מתחת לראשון לרוחב העמוד
const pair = L => {
  const [list] = draw(L),
    [main, ext, gate] = ['משנה ברורה', 'ביאור הלכה', 'שער הציון'].map(n => list.find(a => a.name === n))
  return {
    beside: !!ext && Math.abs(main.r.top - ext.r.top) < 1 && main.text.left > ext.text.right,
    flows:
      !!ext && ext.points.length > 4 && ext.r.bottom > main.r.bottom + 5 && Math.abs(ext.r.right - main.r.right) < 1,
    share: +(main.r.width / main.cell.parentElement.clientWidth).toFixed(1),
    gateUnder: gate.r.top > Math.max(main.r.bottom, ext?.r.bottom || 0)
  }
}
const change = f => {
  const L = templateLayout('mb', meta.systems)
  f(L)
  return pair(L)
}
out.mb = {
  fresh: change(() => {}),
  groups: change(startGroups),
  split: change(L => {
    startGroups(L)
    splitPair(L, 'x1')
  }),
  ratio: change(L => (L.body.pairRatio = 0.7)),
  noExpand: change(L => (L.body.expand = false)),
  alone: change(L => (L.sections.find(s => s.id === 'x2').systems = []))
}

for (const shape of PAGE_SHAPES) {
  host.replaceChildren(pageFigure(shape))
  const list = areas(host)
  out.cards[shape.id] = { parts: list.map(a => a.name), ...check(list) }
}
out.templates = {}
for (const id of ['regular', 'classic', 'nehardea', 'friedman', 'mb', 'sa', 'gemara']) {
  host.replaceChildren(templateFigure(id))
  const list = areas(host)
  out.templates[id] = {
    parts: list.map(a => a.name + (a.points.length > 4 ? ' ⌐' : '') + (a.cell.querySelector('line') ? ' ║' : '')),
    ...check(list)
  }
}

// בציור הקטן אין שמות, ומה שמבדיל בין שולחן ערוך לדף גמרא הוא השורה שמעל כל פירוש
out.titles = ['friedman', 'nehardea', 'sa'].map(id => templateFigure(id, unnamed).querySelectorAll('.psh-title').length)

// מפת המדורים: לחיצה על ההמשך היא של הארוך
const cells = {}
host.replaceChildren(
  pageFigure(
    PAGE_SHAPES.find(s => s.id === 'mb'),
    role => {
      const b = (cells[role] = document.createElement('button'))
      b.className = 'psh-named'
      b.append(Object.assign(document.createElement('strong'), { textContent: role }))
      return b
    }
  )
)
const main = cells.main.getBoundingClientRect(),
  ext = cells.ext.getBoundingClientRect(),
  hit = y => document.elementFromPoint(main.left + main.width / 2, y)?.closest('button')
out.map = { main: hit(main.top + 5) === cells.main, more: hit(ext.bottom - 4) === cells.ext }
host.remove()

// גם בתוך החלונות עצמם השמות נשארים בתוך האזורים, והעיצוב של הכרטיס לא חל עליהם
const wait = ms => new Promise(r => setTimeout(r, ms))
const { services } = await import('ky/src/ctx/services.js')
services.ui.newDoc()
await wait(400)
out.newDoc = [...document.querySelectorAll('.newdoc-card .psh')].map(f => Object.values(check(areas(f))).every(Boolean))
document.querySelector('.dlg-x').click()
return out
