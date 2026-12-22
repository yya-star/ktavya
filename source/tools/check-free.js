// מוצא מזהים שמשתמשים בהם בקובץ בלי שהוגדרו או יובאו (אחרי פירוק קבצים). usage: node check-free.js <file>...
const fs = require('fs'),
  acorn = require('acorn'),
  walk = require('acorn-walk')
const G = new Set(
  Object.getOwnPropertyNames(globalThis).concat([
    'window',
    'document',
    'navigator',
    'location',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'CSS',
    'Node',
    'NodeFilter',
    'Element',
    'HTMLElement',
    'Image',
    'FileReader',
    'Blob',
    'URL',
    'fetch',
    'alert',
    'confirm',
    'prompt',
    'matchMedia',
    'DOMParser',
    'XMLSerializer',
    'MutationObserver',
    'ResizeObserver',
    'IntersectionObserver',
    'KeyboardEvent',
    'MouseEvent',
    'Event',
    'CustomEvent',
    'performance',
    'queueMicrotask',
    'structuredClone',
    'TextEncoder',
    'TextDecoder',
    'crypto',
    'atob',
    'btoa',
    'FontFace',
    'DataTransfer',
    'ClipboardItem',
    'Range',
    'Selection',
    'print',
    'open',
    'close',
    'scrollTo',
    'innerWidth',
    'innerHeight',
    'devicePixelRatio',
    'OffscreenCanvas',
    'HTMLCanvasElement',
    'ShadowRoot',
    'Text',
    'arguments',
    'undefined',
    'console',
    'setTimeout',
    'clearTimeout',
    'setInterval',
    'clearInterval',
    'DOMRect',
    'File',
    'FormData',
    'Headers',
    'AbortController',
    'visualViewport',
    'screen',
    'history',
    'top',
    'self',
    'EventSource',
    'Worker',
    'caches',
    'InputEvent',
    'PointerEvent',
    'WheelEvent',
    'FocusEvent',
    'DragEvent',
    'ClipboardEvent',
    'Notification',
    'HTMLInputElement',
    'HTMLSelectElement',
    'HTMLTextAreaElement',
    'SVGElement',
    'ImageData',
    'Path2D',
    'DOMMatrix',
    'frames',
    'parent',
    'opener',
    'name',
    'status',
    'event'
  ])
)
let bad = 0
for (const f of process.argv.slice(2)) {
  const src = fs.readFileSync(f, 'utf8')
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true })
  const declared = new Set()
  const pat = p => {
    if (!p) return
    if (p.type === 'Identifier') declared.add(p.name)
    else if (p.type === 'ObjectPattern') p.properties.forEach(q => pat(q.type === 'RestElement' ? q.argument : q.value))
    else if (p.type === 'ArrayPattern') p.elements.forEach(pat)
    else if (p.type === 'AssignmentPattern') pat(p.left)
    else if (p.type === 'RestElement') pat(p.argument)
  }
  walk.full(ast, n => {
    if (n.type === 'ImportSpecifier' || n.type === 'ImportDefaultSpecifier' || n.type === 'ImportNamespaceSpecifier')
      declared.add(n.local.name)
    if (n.type === 'VariableDeclarator') pat(n.id)
    if (
      (n.type === 'FunctionDeclaration' ||
        n.type === 'FunctionExpression' ||
        n.type === 'ClassDeclaration' ||
        n.type === 'ClassExpression') &&
      n.id
    )
      declared.add(n.id.name)
    if (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression')
      n.params.forEach(pat)
    if (n.type === 'CatchClause') pat(n.param)
  })
  const miss = new Map()
  walk.fullAncestor(ast, (n, _s, anc) => {
    if (n.type !== 'Identifier') return
    const p = anc[anc.length - 2]
    if (p && p.type === 'MemberExpression' && p.property === n && !p.computed) return
    if (
      p &&
      (p.type === 'Property' || p.type === 'MethodDefinition' || p.type === 'PropertyDefinition') &&
      p.key === n &&
      !p.computed &&
      !p.shorthand
    )
      return
    if (p && (p.type === 'LabeledStatement' || p.type === 'BreakStatement' || p.type === 'ContinueStatement')) return
    if (p && p.type === 'ExportSpecifier') return
    if (!declared.has(n.name) && !G.has(n.name) && !miss.has(n.name)) miss.set(n.name, n.loc.start.line)
  })
  if (miss.size) {
    bad++
    console.log(f, [...miss].map(([k, l]) => k + '@' + l).join(' '))
  }
}
process.exit(bad ? 1 : 0)
