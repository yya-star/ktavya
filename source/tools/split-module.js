// מפרק קובץ JS גדול לכמה קבצים לפי טווחי שורות, בלי לשנות קוד:
// כל חלק מקבל רק את ה־import שהוא צריך, שמות שמוגדרים בחלק אחר מיובאים ממנו (ומיוצאים שם),
// והקובץ המקורי נשאר כחזית שמייצאת הכול מחדש (כך שאף קובץ אחר לא צריך להשתנות).
// usage: node split-module.js <file.js> <outDir> <plan.json>
//   plan.json: [{ "name": "registry", "from": 1, "to": 44, "desc": "..." }, ...]  (טווחים רציפים שמכסים את כל הקובץ)
// דורש acorn + acorn-walk (NODE_PATH).
const fs = require('fs'),
  path = require('path')
const acorn = require('acorn'),
  walk = require('acorn-walk')
const [file, outDir, planFile] = process.argv.slice(2)
const src = fs.readFileSync(file, 'utf8')
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'))
const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true })
const lineOf = pos => src.slice(0, pos).split('\n').length
const chunkOf = line => plan.findIndex(c => line >= c.from && line <= c.to)

// שמות שמוגדרים ברמה העליונה
function patternNames(p, out = []) {
  if (!p) return out
  if (p.type === 'Identifier') out.push(p.name)
  else if (p.type === 'ObjectPattern')
    p.properties.forEach(q => patternNames(q.type === 'RestElement' ? q.argument : q.value, out))
  else if (p.type === 'ArrayPattern') p.elements.forEach(e => patternNames(e, out))
  else if (p.type === 'AssignmentPattern') patternNames(p.left, out)
  else if (p.type === 'RestElement') patternNames(p.argument, out)
  return out
}
function declNames(d) {
  if (!d) return []
  if (d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') return [d.id.name]
  if (d.type === 'VariableDeclaration') return d.declarations.flatMap(x => patternNames(x.id))
  return []
}
const imports = [] // {node, specs:[{local, text}]}
const owner = new Map() // name -> chunk index
const exported = new Set()
const stmts = []
for (const n of ast.body) {
  const ci = chunkOf(lineOf(n.start)),
    ce = chunkOf(lineOf(n.end))
  if (n.type === 'ImportDeclaration') {
    imports.push(n)
    continue
  }
  if (ci < 0 || ci !== ce) throw Error(`statement at line ${lineOf(n.start)}-${lineOf(n.end)} crosses chunks`)
  let d = n,
    isExp = false
  if (n.type === 'ExportNamedDeclaration' && n.declaration) {
    d = n.declaration
    isExp = true
  }
  if (n.type === 'ExportNamedDeclaration' && !n.declaration)
    throw Error('export { } list not supported at line ' + lineOf(n.start))
  if (n.type === 'ExportDefaultDeclaration') throw Error('export default not supported')
  for (const nm of declNames(d)) {
    owner.set(nm, ci)
    if (isExp) exported.add(nm)
  }
  stmts.push({ n, d, ci, isExp })
}
// שמות שכל חלק משתמש בהם (מזהים שאינם שם מאפיין)
const uses = plan.map(() => new Set())
const assigns = []
for (const s of stmts) {
  walk.fullAncestor(s.n, (node, _st, anc) => {
    if (node.type !== 'Identifier') return
    const p = anc[anc.length - 2]
    if (p && p.type === 'MemberExpression' && p.property === node && !p.computed) return
    if (
      p &&
      (p.type === 'Property' || p.type === 'MethodDefinition' || p.type === 'PropertyDefinition') &&
      p.key === node &&
      !p.computed &&
      !p.shorthand
    )
      return
    if (p && (p.type === 'LabeledStatement' || p.type === 'BreakStatement' || p.type === 'ContinueStatement')) return
    uses[s.ci].add(node.name)
  })
  walk.simple(s.n, {
    AssignmentExpression(a) {
      for (const nm of patternNames(a.left)) assigns.push([nm, s.ci, lineOf(a.start)])
    },
    UpdateExpression(u) {
      if (u.argument.type === 'Identifier') assigns.push([u.argument.name, s.ci, lineOf(u.start)])
    }
  })
}
// השמה למשתנה של חלק אחר אסורה (import הוא לקריאה בלבד)
const bad = assigns.filter(([nm, ci]) => owner.has(nm) && owner.get(nm) !== ci)
if (bad.length) throw Error('cross-chunk assignment: ' + bad.map(b => b.join('@')).join(', '))

const rel = spec => (spec.startsWith('.') ? (spec.startsWith('./') ? '.' + spec : '../' + spec) : spec)
const needExport = new Set()
const out = plan.map(() => ({ imp: [], from: new Map() }))
plan.forEach((c, ci) => {
  for (const im of imports) {
    const keep = im.specifiers.filter(sp => uses[ci].has(sp.local.name))
    if (!keep.length) continue
    const def = keep.find(sp => sp.type === 'ImportDefaultSpecifier'),
      ns = keep.find(sp => sp.type === 'ImportNamespaceSpecifier')
    const named = keep
      .filter(sp => sp.type === 'ImportSpecifier')
      .map(sp => (sp.imported.name === sp.local.name ? sp.local.name : sp.imported.name + ' as ' + sp.local.name))
    const parts = []
    if (def) parts.push(def.local.name)
    if (ns) parts.push('* as ' + ns.local.name)
    if (named.length) parts.push('{ ' + named.join(', ') + ' }')
    out[ci].imp.push(`import ${parts.join(', ')} from '${rel(im.source.value)}'`)
  }
  for (const nm of uses[ci]) {
    const o = owner.get(nm)
    if (o == null || o === ci) continue
    if (!out[ci].from.has(o)) out[ci].from.set(o, new Set())
    out[ci].from.get(o).add(nm)
    needExport.add(nm)
  }
})
// טקסט כל חלק: השורות שלו, בלי ה־import, עם export לשמות שחלק אחר צריך
const lines = src.split('\n')
const edits = [] // [pos, text] insert
for (const s of stmts) if (!s.isExp && declNames(s.d).some(nm => needExport.has(nm))) edits.push([s.n.start, 'export '])
const removed = imports.map(im => [im.start, im.end])
// import דינמי עם נתיב יחסי – הקובץ החדש נמצא בתת־תיקייה, ולכן הנתיב מתעדכן
walk.simple(ast, {
  ImportExpression(ie) {
    const l = ie.source
    if (l.type === 'Literal' && typeof l.value === 'string' && l.value.startsWith('.'))
      edits.push([l.start, null, l.end, "'" + rel(l.value) + "'"])
  }
})
let text = ''
{
  // מחיל עריכות על המקור
  const ev = [
    ...edits.map(([p, t, end, rep]) => (end != null ? { p, del: end, rep } : { p, t })),
    ...removed.map(([a, b]) => ({ p: a, del: b, rep: '' }))
  ].sort((x, y) => y.p - x.p)
  text = src
  for (const e of ev)
    text = e.del != null ? text.slice(0, e.p) + e.rep + text.slice(e.del) : text.slice(0, e.p) + e.t + text.slice(e.p)
}
// מיפוי שורות מקוריות אחרי עריכה: העריכות לא מוסיפות שורות; מחיקת import משאירה שורה ריקה
const tl = text.split('\n')
if (tl.length !== lines.length) throw Error('line count changed')
fs.mkdirSync(outDir, { recursive: true })
const base = path.basename(file, '.js')
plan.forEach((c, ci) => {
  const body = tl
    .slice(c.from - 1, c.to)
    .join('\n')
    .replace(/^\s*\n/, '')
    .replace(/\n{3,}/g, '\n\n')
  const head = [
    `// ${c.desc}`,
    `// (חלק מ־${base}.js; פורק ב־3.12 בלי שינוי קוד – tools/split-module.js)`,
    ...out[ci].imp,
    ...[...out[ci].from]
      .sort((a, b) => a[0] - b[0])
      .map(([o, set]) => `import { ${[...set].sort().join(', ')} } from './${plan[o].name}.js'`)
  ]
  fs.writeFileSync(path.join(outDir, c.name + '.js'), head.join('\n') + '\n\n' + body.trimEnd() + '\n')
})
const facadeExports = [...exported]
console.log(
  JSON.stringify({
    chunks: plan.map((c, ci) => ({
      name: c.name,
      imports: [...out[ci].from].map(([o, s]) => plan[o].name + ':' + s.size)
    })),
    exported: facadeExports.length
  })
)
