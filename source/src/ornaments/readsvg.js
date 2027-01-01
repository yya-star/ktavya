// @ts-check
// קובץ SVG של המשתמש → ציור של עיטור (format.js): צורות בלבד, במקום מוחלט ובשני גוונים. מה שאינו צורה – סקריפט, קישור,
// תמונה, טקסט – לא נקרא, והקובץ נדחה עם הסיבה. מהקובץ עוברים רק מספרים, ולכן שום דבר אחר ממנו לא מגיע לחיבור
import { hexColor } from '../doc/colors.js'
import { movePath, pathBounds, readPath, writePath } from '../shared/ornaments/path.js'

/** @typedef {import('../shared/ornaments/path.js').Seg} Seg */
/** @typedef {import('../shared/ornaments/path.js').Matrix} Matrix */
/** @typedef {{ segs: Seg[], color: string, w: number, round: boolean }} Ink w – עובי קו, או 0 לשטח מלא */

const MAX_FILE = 1_000_000
const MAX_PATHS = 600
const MAX_TEXT = 250_000 // אורך כל הנתיבים יחד: הציור נכתב בכל מפריד שבחיבור
const SIZE = 1000 // הצד הארוך של הציור אחרי הקריאה
const SVG = 'http://www.w3.org/2000/svg'
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'])
const SKIP = new Set(['title', 'desc', 'metadata', 'defs'])
/** מה כתוב למשתמש על רכיב שאינו צורה @type {Record<string, string>} */
const NAMES = {
  script: 'סקריפט',
  image: 'תמונה',
  text: 'טקסט. בתוכנת הציור אפשר להפוך אותו לצורות',
  a: 'קישור',
  use: 'עותק מקושר של צורה. בתוכנת הציור אפשר להפוך אותו לצורה רגילה',
  foreignObject: 'תוכן שאינו ציור',
  animate: 'הנפשה',
  animateTransform: 'הנפשה',
  set: 'הנפשה'
}
const refuse = what => Error(what)
const has = what => refuse('יש בו ' + what)

/** @param {string} text @returns {{ box: [number, number], paths: import('../shared/ornaments/format.js').Stroke[] }} זורק Error עם הסיבה */
export function readSvg(text) {
  if (text.length > MAX_FILE) throw refuse('הוא גדול מדי')
  if (/<!(?:ENTITY|ELEMENT|ATTLIST)/i.test(text)) throw has('הגדרות שאינן ציור')
  const xml = new DOMParser().parseFromString(text, 'image/svg+xml'),
    root = xml.documentElement
  if (xml.querySelector('parsererror') || root.localName !== 'svg' || root.namespaceURI !== SVG)
    throw refuse('הוא לא קובץ SVG תקין')
  const rules = check(root),
    /** @type {Ink[]} */
    inks = []
  walk(root, rules, { fill: '#000000', stroke: 'none', 'stroke-width': '1' }, [1, 0, 0, 1, 0, 0], inks)
  return drawingOf(withoutPaper(inks))
}

/** כל הרכיבים והמאפיינים, גם במה שלא מצויר @param {Element} root @returns {Map<string, string>} הסגנונות של המחלקות */
function check(root) {
  const rules = new Map()
  for (const e of [root, ...root.querySelectorAll('*')]) {
    const name = e.localName
    if (name.toLowerCase() === 'script') throw has(NAMES.script)
    for (const { localName, value } of e.attributes) {
      if (/^on/i.test(localName)) throw has(NAMES.script)
      if (localName === 'href' && !e.closest('metadata')) throw has(NAMES[name] || NAMES.a)
      if (/url\(/i.test(value)) throw has('צבע מדורג, דוגמת מילוי, חיתוך או מסכה')
    }
    if (e.namespaceURI !== SVG || e.closest('metadata')) continue
    if (name === 'style') for (const [k, v] of classRules(e.textContent || '')) rules.set(k, (rules.get(k) || '') + v)
    else if (e !== root && name !== 'g' && !SHAPES.has(name) && !SKIP.has(name) && !e.closest('defs'))
      throw has(NAMES[name] || `רכיב שאינו צורה (${name})`)
  }
  return rules
}
/** גיליון סגנונות של מחלקות בלבד, כמו שתוכנות ציור שומרות @param {string} css @returns {[string, string][]} */
function classRules(css) {
  const rest = css.replace(/\/\*[^]*?\*\/|<!\[CDATA\[|\]\]>/g, ''),
    out = /** @type {[string, string][]} */ ([])
  if (/@|url\(/i.test(rest)) throw has('גיליון סגנונות')
  const left = rest.replace(/([^{}]+)\{([^{}]*)\}/g, (_, names, body) => {
    for (const n of names.split(',').map(s => s.trim())) {
      if (!/^\.[\w-]+$/.test(n)) throw has('גיליון סגנונות שאי אפשר לקרוא')
      out.push([n.slice(1), body + ';'])
    }
    return ''
  })
  if (left.trim()) throw has('גיליון סגנונות שאי אפשר לקרוא')
  return out
}

const LOOK = ['fill', 'stroke', 'stroke-width', 'fill-rule', 'stroke-linecap', 'display', 'visibility', 'opacity']
/** @param {Element} e @param {Map<string, string>} rules @param {Record<string, string>} up */
function lookOf(e, rules, up) {
  // שקיפות והסתרה חלות על מה שבתוך הרכיב, ולא עוברות בירושה כערך
  const look = { ...up },
    css = [...e.classList].map(c => rules.get(c) || '').join('') + (e.getAttribute('style') || ''),
    put = (k, v) => {
      if (LOOK.includes(k) && v && v !== 'inherit') look[k] = v
    }
  for (const k of LOOK) put(k, e.getAttribute(k)?.trim())
  for (const part of css.split(';')) {
    const at = part.indexOf(':')
    if (at > 0)
      put(
        part.slice(0, at).trim(),
        part
          .slice(at + 1)
          .replace('!important', '')
          .trim()
      )
  }
  return look
}
const num = v => {
  const n = parseFloat(v || '')
  return Number.isFinite(n) ? n : 0
}
/** @param {Element} e @param {Map<string, string>} rules @param {Record<string, string>} up @param {Matrix} m @param {Ink[]} out */
function walk(e, rules, up, m, out) {
  const look = lookOf(e, rules, up),
    at = multiply(m, transformOf(e.getAttribute('transform') || ''))
  if (look.display === 'none' || look.opacity === '0') return
  if (!SHAPES.has(e.localName)) {
    for (const c of e.children)
      if (c.namespaceURI === SVG && !SKIP.has(c.localName) && c.localName !== 'style') walk(c, rules, look, at, out)
    return
  }
  if (look.visibility === 'hidden') return
  const d = absolute(outline(e))
  if (!d) return
  const segs = movePath(readPath(d), at),
    fill = paint(look.fill),
    stroke = paint(look.stroke),
    w = num(look['stroke-width']) * Math.sqrt(Math.abs(at[0] * at[3] - at[1] * at[2]))
  if (fill && e.localName !== 'line')
    for (const part of look['fill-rule'] === 'evenodd' ? [segs] : apart(segs))
      out.push({ segs: part, color: fill, w: 0, round: false })
  if (stroke && w > 0) out.push({ segs, color: stroke, w, round: look['stroke-linecap'] === 'round' })
  if (out.length > MAX_PATHS) throw refuse('יש בו יותר מדי צורות')
}
const paint = value =>
  /^(none|transparent)$/.test(value) ? '' : value === 'currentColor' ? '#000000' : hexColor(value)

// ---------- מצורה לנתיב ----------
/** @param {Element} e */
function outline(e) {
  const g = k => num(e.getAttribute(k))
  if (e.localName === 'path') return e.getAttribute('d') || ''
  if (e.localName === 'line') return `M${g('x1')} ${g('y1')}L${g('x2')} ${g('y2')}`
  if (e.localName === 'rect') {
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(g)
    if (!(w > 0 && h > 0)) return ''
    const rx = Math.min(w / 2, e.hasAttribute('rx') ? g('rx') : g('ry')),
      ry = Math.min(h / 2, e.hasAttribute('ry') ? g('ry') : g('rx'))
    if (!(rx > 0 && ry > 0)) return `M${x} ${y}h${w}v${h}h${-w}z`
    const turn = (dx, dy) => `a${rx} ${ry} 0 0 1 ${dx} ${dy}`
    return (
      `M${x + rx} ${y}h${w - 2 * rx}${turn(rx, ry)}v${h - 2 * ry}${turn(-rx, ry)}` +
      `h${2 * rx - w}${turn(-rx, -ry)}v${2 * ry - h}${turn(rx, -ry)}z`
    )
  }
  if (e.localName === 'circle' || e.localName === 'ellipse') {
    const rx = e.localName === 'circle' ? g('r') : g('rx'),
      ry = e.localName === 'circle' ? g('r') : g('ry')
    if (!(rx > 0 && ry > 0)) return ''
    return `M${g('cx') - rx} ${g('cy')}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`
  }
  const points = (e.getAttribute('points') || '').trim()
  return points ? 'M' + points + (e.localName === 'polygon' ? 'z' : '') : ''
}

const ARGS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 }
const NUMBER = /[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/y
const FLAG = /[\s,]*([01])/y
/** הנתיב כמו ש־path.js קורא: אותיות גדולות, מיקום מוחלט ומספרים פשוטים @param {string} d */
function absolute(d) {
  let out = '',
    i = 0,
    x = 0,
    y = 0,
    x0 = 0,
    y0 = 0
  const bad = () => refuse('אחד הנתיבים בו פגום')
  const read = re => {
    re.lastIndex = i
    const m = re.exec(d)
    if (!m) return null
    i = re.lastIndex
    return +m[1]
  }
  const plain = v => {
    if (Math.abs(v) > 1e6) throw bad()
    return String(+v.toFixed(3))
  }
  while (/\S/.test(d.slice(i, i + 40)) || d.slice(i).trim()) {
    const m = /^[\s,]*([a-zA-Z])/.exec(d.slice(i, i + 200))
    if (!m) throw bad()
    i += m[0].length
    const cmd = m[1].toLowerCase(),
      near = m[1] === cmd,
      n = ARGS[cmd]
    if (n === undefined || (!out && cmd !== 'm')) throw bad()
    if (!n) {
      out += 'Z'
      x = x0
      y = y0
      continue
    }
    for (let round = 0; ; round++) {
      const from = i,
        v = []
      for (let k = 0; k < n; k++) {
        const got = read(cmd === 'a' && (k === 3 || k === 4) ? FLAG : NUMBER)
        if (got === null) break
        v.push(got)
      }
      if (v.length < n) {
        if (v.length || !round) throw bad()
        i = from
        break
      }
      if (near) {
        if (cmd === 'h') v[0] += x
        else if (cmd === 'v') v[0] += y
        else if (cmd === 'a') {
          v[5] += x
          v[6] += y
        } else for (let k = 0; k < n; k += 2) ((v[k] += x), (v[k + 1] += y))
      }
      if (cmd === 'h') x = v[0]
      else if (cmd === 'v') y = v[0]
      else [x, y] = v.slice(-2)
      // אחרי M ראשון, זוגות נוספים הם קווים
      const letter = cmd === 'm' && round ? 'L' : cmd.toUpperCase()
      if (letter === 'M') [x0, y0] = [x, y]
      out += letter + v.map(plain).join(' ')
      if (out.length > MAX_TEXT * 2) throw refuse('הוא מורכב מדי')
    }
  }
  return out
}

/** @param {Matrix} a @param {Matrix} b @returns {Matrix} */
const multiply = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [
  a * g + c * h,
  b * g + d * h,
  a * i + c * j,
  b * i + d * j,
  a * k + c * l + e,
  b * k + d * l + f
]
/** @param {string} text @returns {Matrix} */
function transformOf(text) {
  /** @type {Matrix} */
  let m = [1, 0, 0, 1, 0, 0]
  for (const [, name, list] of text.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = (list.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || []).map(Number),
      turn = ((v[0] || 0) * Math.PI) / 180,
      /** @type {Record<string, () => Matrix>} */
      kinds = {
        matrix: () => /** @type {Matrix} */ (v.length === 6 ? v : [1, 0, 0, 1, 0, 0]),
        translate: () => [1, 0, 0, 1, v[0] || 0, v[1] || 0],
        scale: () => [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0],
        rotate: () => {
          const [cos, sin, x, y] = [Math.cos(turn), Math.sin(turn), v[1] || 0, v[2] || 0]
          return [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y]
        },
        skewX: () => [1, 0, Math.tan(turn), 1, 0, 0],
        skewY: () => [1, Math.tan(turn), 0, 1, 0, 0]
      }
    if (!Object.hasOwn(kinds, name)) throw refuse('יש בו הזזה או סיבוב שאי אפשר לקרוא')
    m = multiply(m, kinds[name]())
  }
  return m
}

// ---------- שטחים ----------
/** הנקודות שלאורך הצורה, בלי נקודות הבקרה @param {Seg[]} segs @returns {[number, number][]} */
function along(segs) {
  const out = /** @type {[number, number][]} */ ([])
  let x = 0,
    y = 0
  for (const [cmd, ...v] of segs) {
    if (cmd === 'Z') continue
    if (cmd === 'C')
      for (let k = 1; k < 8; k++) {
        const t = k / 8,
          u = 1 - t,
          at = i => u * u * u * [x, y][i] + 3 * u * u * t * v[i] + 3 * u * t * t * v[2 + i] + t * t * t * v[4 + i]
        out.push([at(0), at(1)])
      }
    ;[x, y] = v.slice(-2)
    out.push([x, y])
  }
  return out
}
const area = points =>
  points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length]
    return sum + (x * ny - nx * y) / 2
  }, 0)
/** כלל המילוי הרגיל של SVG: צורות שחופפות באותו כיוון הן שטח אחד, ורק כיוון הפוך פותח חור. אצלנו כל חפיפה פותחת
 * חור, ולכן כל צורה עומדת לעצמה, עם החורים שבתוכה @param {Seg[]} segs @returns {Seg[][]} */
function apart(segs) {
  /** @type {Seg[][]} */
  const parts = []
  for (const s of segs) s[0] === 'M' || !parts.length ? parts.push([s]) : parts[parts.length - 1].push(s)
  if (parts.length < 2) return parts
  const all = parts.map(part => ({ part, size: area(along(part)), box: pathBounds(part) })),
    main = Math.sign(all.reduce((a, b) => (Math.abs(b.size) > Math.abs(a.size) ? b : a)).size) || 1,
    solid = all.filter(p => Math.sign(p.size) === main).map(p => ({ ...p, segs: [...p.part] }))
  const lone = []
  for (const hole of all) {
    if (Math.sign(hole.size) === main) continue
    const [x0, y0, x1, y1] = hole.box,
      around = solid
        .filter(({ box: [a, b, c, d] }) => a <= x0 && b <= y0 && c >= x1 && d >= y1)
        .sort((a, b) => Math.abs(a.size) - Math.abs(b.size))[0]
    if (around) around.segs.push(...hole.part)
    else lone.push(hole.part)
  }
  return [...solid.map(p => p.segs), ...lone]
}

/** @param {Ink[]} inks @returns {[number, number, number, number]} */
function boundsOf(inks) {
  const box = /** @type {[number, number, number, number]} */ ([Infinity, Infinity, -Infinity, -Infinity])
  for (const { segs, w } of inks)
    for (const [x, y] of along(segs)) {
      box[0] = Math.min(box[0], x - w / 2)
      box[1] = Math.min(box[1], y - w / 2)
      box[2] = Math.max(box[2], x + w / 2)
      box[3] = Math.max(box[3], y + w / 2)
    }
  return box
}
const light = hex =>
  [1, 3, 5].reduce((sum, i, k) => sum + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) / 255

/** רקע לבן שמאחורי הציור כולו אינו חלק ממנו @param {Ink[]} inks */
function withoutPaper(inks) {
  const [first, ...rest] = inks
  if (!rest.length || first.w || light(first.color) < 0.95) return inks
  const [a, b] = [boundsOf([first]), boundsOf(rest)],
    slack = (a[2] - a[0]) * 0.01
  return a[0] <= b[0] + slack && a[1] <= b[1] + slack && a[2] >= b[2] - slack && a[3] >= b[3] - slack ? rest : inks
}

/** @param {Ink[]} inks @returns {{ box: [number, number], paths: import('../shared/ornaments/format.js').Stroke[] }} */
function drawingOf(inks) {
  const [x0, y0, x1, y1] = boundsOf(inks),
    long = Math.max(x1 - x0, y1 - y0)
  if (!inks.length || !(long > 0)) throw refuse('אין בו צורות')
  const k = SIZE / long,
    /** @type {Matrix} */
    fit = [k, 0, 0, k, -x0 * k, -y0 * k],
    size = v => Math.max(1, Math.ceil(v * k - 0.01)),
    dark = Math.min(...inks.map(i => light(i.color))),
    paths = inks.map(({ segs, color, w, round }) => ({
      d: writePath(movePath(segs, fit)),
      ...(w ? { w: Math.max(0.5, Math.round(w * k * 100) / 100) } : { fill: true }),
      // הצבעים של הקובץ לא נשמרים: העיטור נצבע בצבע שבוחרים, והחלקים הבהירים בגוון הבהיר שלו
      ...(light(color) - dark > 0.35 ? { tone: /** @type {'light'} */ ('light') } : {}),
      ...(round ? { round: true } : {})
    }))
  if (paths.reduce((sum, p) => sum + p.d.length, 0) > MAX_TEXT) throw refuse('הוא מורכב מדי')
  return { box: [size(x1 - x0), size(y1 - y0)], paths }
}
