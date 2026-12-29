// מעגלי ייבוא בקוד העורך: אין מעגל של יותר משני קבצים, ואין זוגות חדשים
const fs = require('fs'),
  path = require('path')
const root = path.join(__dirname, '../../source/src')
const files = fs
  .readdirSync(root, { recursive: true })
  .filter(f => f.endsWith('.js'))
  .map(f => path.join(root, f))
const known = new Set(files)
const IMPORT = /^\s*(?:import|export)\s[^;'"]*?from\s*'(\.[^']+)'|^import '(\.[^']+)'/gm
const graph = new Map(
  files.map(f => [
    f,
    [...fs.readFileSync(f, 'utf8').matchAll(IMPORT)]
      .map(m => path.resolve(path.dirname(f), m[1] || m[2]))
      .filter(x => known.has(x))
  ])
)
// Tarjan
const order = new Map(),
  low = new Map(),
  stack = [],
  cycles = []
function visit(v) {
  order.set(v, order.size)
  low.set(v, order.get(v))
  stack.push(v)
  for (const w of graph.get(v))
    if (!order.has(w)) {
      visit(w)
      low.set(v, Math.min(low.get(v), low.get(w)))
    } else if (stack.includes(w)) low.set(v, Math.min(low.get(v), order.get(w)))
  if (low.get(v) !== order.get(v)) return
  const part = stack.splice(stack.indexOf(v))
  if (part.length > 1) cycles.push(part.map(f => path.relative(root, f).replace(/\\/g, '/')).sort())
}
for (const f of files) if (!order.has(f)) visit(f)
console.log(JSON.stringify({ read: files.length > 300, cycles: cycles.sort() }))
