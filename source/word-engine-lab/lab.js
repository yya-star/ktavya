// The page of the engine lab: lays out the document that the add-in read, shows it next to the add-in's own pages
// and sends the measurements to the program that opened it.
import { schema } from './src/doc/schema.js'
import { normalizeMeta } from './src/io/storage.js'
import { userPrefs } from './src/ctx/prefs.js'
import { layoutDocument, engineLog } from './src/layout/choose.js'

const $ = id => document.getElementById(id),
  bare = text => text.replace(/[\s\u200e\u200f\u2060]/g, '')
userPrefs.prefs = { layoutEngine: 'lines' }

// A family that the browser lacks takes the width of whatever stands after it.
function known(family) {
  const pen = document.createElement('canvas').getContext('2d'),
    wide = rest => ((pen.font = `40px "${family}",${rest}`), pen.measureText('שלום עולם abc 123').width)
  return wide('monospace') === wide('serif') && wide('serif') === wide('cursive')
}

function linesOf(page, box) {
  const host = page.querySelector(box),
    top = page.getBoundingClientRect().top
  if (!host) return []
  // A heading is drawn whole, without boxes for its lines.
  const whole = [...host.querySelectorAll('.flow-piece')].filter(
      piece => !piece.querySelector('.ln') && !piece.closest('.ln')
    ),
    boxes = [...host.querySelectorAll('.ln'), ...whole]
  boxes.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
  return boxes.map(ln => {
    const r = ln.getBoundingClientRect()
    return {
      t: bare(ln.textContent),
      y: r.top - top,
      x: r.right,
      w: r.width,
      h: r.height,
      whole: !ln.matches('.ln'),
      id: ln.closest('[data-flow-id]')?.dataset.flowId
    }
  })
}

const input = await (await fetch('input.json')).json(),
  book = JSON.parse(input.ktav)
// A letter of another font does not make its line higher.
document.head.append(
  Object.assign(document.createElement('style'), {
    textContent: '.pv .blk span,.pv .blk sup,.pv .flow-note span{line-height:0}'
  })
)
const doc = schema.nodeFromJSON(book.doc),
  meta = normalizeMeta(book.meta)
doc.check()
await document.fonts.ready
const stage = document.createElement('div'),
  run = async (d, opts) => {
    const start = performance.now()
    const r = await layoutDocument(d, meta, $('measure'), stage, opts)
    return { r, ms: Math.round(performance.now() - start) }
  }
const reuse = {},
  near = i => i < 3
const first = await run(doc, { reuse, lazy: near })
// One letter is added in the middle, as typing would.
let at = 0,
  edited = doc
doc.descendants((node, pos) => {
  if (!at && pos > doc.content.size / 2 && node.isText && node.text.length > 5) at = pos + 3
})
if (at) edited = doc.replace(at, at, doc.slice(at - 1, at))
const typed = await run(edited, { reuse, lazy: near })
const all = await run(doc, {})
const pages = all.r.pages,
  rows = $('rows')
rows.append(all.r.style.cloneNode(true))
pages.forEach((page, i) => {
  const pair = document.createElement('div'),
    own = document.createElement('div'),
    old = document.createElement('div')
  pair.className = 'pair'
  own.append(page)
  if (i < input.images) {
    const img = new Image(page.offsetWidth)
    img.src = `page-${i + 1}.png`
    old.append(img)
  }
  pair.append(own, old)
  rows.append(pair)
  if (old.firstChild) old.firstChild.style.width = page.offsetWidth + 'px'
})
await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
const report = {
  first: first.ms,
  typed: typed.ms,
  all: all.ms,
  engine: { lines: engineLog.lines, book: engineLog.book, why: engineLog.why },
  heap: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576),
  fonts: Object.fromEntries(input.fonts.map(f => [f, known(f)])),
  notes: (all.r.warnings || []).slice(0, 10).map(w => w.text || w.msg || String(w)),
  pages: pages.map(p => ({ body: linesOf(p, '.flow-bodybox'), notes: linesOf(p, '.flow-notesbox') }))
}
$('state').textContent = 'מימין: המנוע של רושם. משמאל: המנוע של התוסף.'
const facts = [
  ['', 'רושם', 'תוסף'],
  ['עמודים', pages.length, input.pages.length],
  ['עימוד ראשון', first.ms + ' מ״ש', input.ms + ' מ״ש'],
  ['אחרי הקלדת אות', typed.ms + ' מ״ש', input.typed + ' מ״ש']
]
const table = document.createElement('table')
for (const [i, fact] of facts.entries()) {
  const tr = table.insertRow()
  for (const cell of fact) tr.appendChild(document.createElement(i ? 'td' : 'th')).textContent = cell
}
$('facts').append(table)
await fetch('report', { method: 'POST', body: JSON.stringify(report) })
