// כללי המראה (layout/rules.js): כל העדפה משנה רק את הכלל שלה, והעימוד הבסיסי ו"מילוי עמודים" של התבנית נכללים בהם
const { app } = await import('ky/src/ctx.js')
const { lookRules, engineOptions } = await import('ky/src/layout/rules.js')
const { newDocMeta, readyLayout } = await import('ky/src/doc/model.js')
const was = { ...app.prefs }
const DEFAULTS = {
  layoutEngine: 'lines',
  linesSides: 'on',
  isolateMeasure: true,
  longBlocks: true,
  lineAtoms: true,
  longParts: 'on',
  notesRunIn: 'on',
  bookColAlign: true,
  colGrid: 'on',
  colLines: 'on',
  spaceShrink: 'off',
  soloNotes: 'cols',
  bookFill: 'on',
  bookPair: 'on',
  noteGaps: 'on',
  bookSides: 'on',
  printedParity: true
}
const OTHER = { layoutEngine: 'book', soloNotes: 'wide', spaceShrink: 'on' }
const metaOf = (tpl, settings = {}, layout = {}) => {
  const meta = newDocMeta('בדיקה')
  meta.layout = { ...readyLayout(tpl, meta.systems), ...layout }
  Object.assign(meta.settings, settings)
  return meta
}
const all = meta => ({ ...lookRules(meta), ...engineOptions() })
const diff = (a, b) =>
  Object.keys(a)
    .filter(k => a[k] !== b[k])
    .map(k => k + ': ' + a[k] + ' ← ' + b[k])
const o = {}
try {
  Object.assign(app.prefs, DEFAULTS)
  const sa = metaOf('sa'),
    base = all(sa)
  o.base = base
  o.prefs = {}
  for (const k of Object.keys(DEFAULTS)) {
    app.prefs[k] = k in OTHER ? OTHER[k] : DEFAULTS[k] === true ? false : 'off'
    o.prefs[k] = diff(all(sa), base)
    app.prefs[k] = DEFAULTS[k]
  }
  o.doc = {
    mb: diff(all(metaOf('mb')), base),
    fillPage: diff(all(metaOf('sa', {}, { fillPage: false })), base),
    afterAlign: diff(all(metaOf('sa', { colsFull: true })), base),
    basic: diff(all(metaOf('sa', { printLayout: true, plPaginate: 'basic' })), base)
  }
} finally {
  for (const k of Object.keys(DEFAULTS)) delete app.prefs[k]
  Object.assign(app.prefs, was)
}
return o
