// @ts-check
// נוסחה במסמך Word פתוח (m:oMath, ובשורה משלה m:oMathPara) היא אובייקט אחד: כשהייתה טקסט, אות שנוספה בתוכה או עיצוב של
// חלק ממנה החליפו בקובץ את כל המבנה שלה, השברים והשורשים, בטקסט רגיל. המקור שלה נשמר כמו שהוא, והצומת נושא את התצוגה
import { formulaText } from '../../doc/formula.js'
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'

/** @typedef {import('../../doc/formula.js').Part} Part */
// שני מרחבי השמות: הרגיל, ושל קובץ שנשמר במבנה המחמיר (Strict)
const MATH = /\/math$/
// מה שהעורך מציג בעצמו גם בתוך נוסחה, ולא יהיה מוצג אם היא אובייקט אחד
export const SHOWN = [
  'footnoteReference',
  'endnoteReference',
  'commentRangeStart',
  'commentRangeEnd',
  'drawing',
  'pict'
]

/** @param {Element} node */
export const isFormula = node => /^oMath(?:Para)?$/.test(node.localName) && MATH.test(node.namespaceURI || '')

/** @param {Element} node @param {{ objects: Record<string, string> }} W @param {(node: Element) => string} xmlOf */
export function formulaInline(node, W, xmlOf) {
  if (SHOWN.some(name => node.getElementsByTagNameNS('*', name).length)) return null
  const key = newId('obj'),
    math = readFormula(node)
  W.objects[key] = xmlOf(node)
  return schema.nodes.word_object.create({ key, label: formulaText(math) || 'נוסחה', math })
}

// ---------- המבנה ----------
const isMath = (/** @type {Element} */ el) => MATH.test(el.namespaceURI || '')
const kid = (/** @type {Element | undefined} */ el, /** @type {string} */ name) =>
  el && [...el.children].find(c => c.localName === name)
/** ערך של מאפיין. אלמנט בלי ערך פירושו דולק @param {Element | undefined} props @param {string} name */
function val(props, name) {
  const el = kid(props, name)
  return el ? ([...el.attributes].find(a => a.localName === 'val')?.value ?? '1') : null
}
const isOn = (/** @type {string | null} */ v) => v != null && !['0', 'off', 'false'].includes(v)
const row = (/** @type {Part[]} */ parts) => /** @type {Part} */ (parts.length === 1 ? parts[0] : ['mrow', ...parts])
const op = (/** @type {string} */ text, attrs = {}) => /** @type {Part} */ (['mo', attrs, text])

const HEBREW = /[\u0590-\u05ff]/,
  TOKENS = /\d+(?:[.,]\d+)*|[\u0590-\u05ff]+(?:[ \u00a0]+[\u0590-\u05ff]+)*|\s+|\p{L}\p{M}*|./gsu,
  LETTER = /\p{L}/u
/** @param {Element} r @returns {Part[]} */
function run(r) {
  const text = [...r.children]
      .filter(c => c.localName === 't')
      .map(c => c.textContent)
      .join(''),
    props = [...r.children].find(c => c.localName === 'rPr' && isMath(c)),
    style = val(props, 'sty'),
    face = /** @type {Record<string, string>} */ ({})
  if (!text) return []
  if (style === 'b' || style === 'bi') face.class = 'wo-math-b'
  if (isOn(val(props, 'nor'))) return [['mtext', face, text]]
  const token = (/** @type {string} */ t) => {
    if (/^\d/.test(t)) return ['mn', face, t]
    if (HEBREW.test(t) || !t.trim()) return ['mtext', face, t.replaceAll(' ', '\u00a0')]
    if (!LETTER.test(t)) return op(t, face)
    return ['mi', style === 'p' || style === 'b' ? { ...face, mathvariant: 'normal' } : face, t]
  }
  return (text.match(TOKENS) || []).map(t => /** @type {Part} */ (token(t)))
}

/** @param {Element | undefined} el @returns {Part[]} */
const inside = el => (el ? [...el.children].flatMap(read) : [])
/** @param {Element} el @param {string} name @returns {Part} */
const arg = (el, name) => row(inside(kid(el, name)))

/** @type {Record<string, (el: Element, props: Element | undefined) => Part[]>} */
const KINDS = {
  r: run,
  f(el, props) {
    const type = val(props, 'type'),
      parts = [arg(el, 'num'), arg(el, 'den')]
    if (type === 'lin' || type === 'skw') return [parts[0], op('/'), parts[1]]
    return [['mfrac', ...(type === 'noBar' ? [{ linethickness: '0' }] : []), ...parts]]
  },
  rad(el, props) {
    const degree = inside(kid(el, 'deg'))
    if (isOn(val(props, 'degHide')) || !degree.length) return [['msqrt', ...inside(kid(el, 'e'))]]
    return [['mroot', arg(el, 'e'), row(degree)]]
  },
  sSup: el => [['msup', arg(el, 'e'), arg(el, 'sup')]],
  sSub: el => [['msub', arg(el, 'e'), arg(el, 'sub')]],
  sSubSup: el => [['msubsup', arg(el, 'e'), arg(el, 'sub'), arg(el, 'sup')]],
  sPre: el => [['mmultiscripts', arg(el, 'e'), ['mprescripts'], arg(el, 'sub'), arg(el, 'sup')]],
  nary(el, props) {
    const sign = op(val(props, 'chr') || '∫', { movablelimits: 'false' }),
      sub = isOn(val(props, 'subHide')) ? null : arg(el, 'sub'),
      sup = isOn(val(props, 'supHide')) ? null : arg(el, 'sup'),
      beside = val(props, 'limLoc') !== 'undOvr',
      name = beside ? ['msub', 'msup', 'msubsup'] : ['munder', 'mover', 'munderover'],
      whole = /** @type {Part} */ (
        sub && sup ? [name[2], sign, sub, sup] : sub ? [name[0], sign, sub] : sup ? [name[1], sign, sup] : sign
      )
    return [whole, ...inside(kid(el, 'e'))]
  },
  d(el, props) {
    const between = val(props, 'sepChr') ?? '|',
      side = (/** @type {string | null} */ given, /** @type {string} */ usual, /** @type {string} */ form) =>
        given === '' ? [] : [op(given ?? usual, { fence: 'true', stretchy: 'true', form })],
      parts = [...el.children].filter(c => c.localName === 'e').map(c => row(inside(c)))
    return [
      [
        'mrow',
        ...side(val(props, 'begChr'), '(', 'prefix'),
        ...parts.flatMap((part, i) => (i && between ? [op(between, { stretchy: 'true' }), part] : [part])),
        ...side(val(props, 'endChr'), ')', 'postfix')
      ]
    ]
  },
  func: el => [arg(el, 'fName'), op('\u2061'), ...inside(kid(el, 'e'))],
  limLow: el => [['munder', arg(el, 'e'), arg(el, 'lim')]],
  limUpp: el => [['mover', arg(el, 'e'), arg(el, 'lim')]],
  acc: (el, props) => [['mover', { accent: 'true' }, arg(el, 'e'), op(val(props, 'chr') || '\u0302')]],
  bar: (el, props) => [
    val(props, 'pos') === 'top'
      ? ['mover', { accent: 'true' }, arg(el, 'e'), op('\u00af', { stretchy: 'true' })]
      : ['munder', { accentunder: 'true' }, arg(el, 'e'), op('_', { stretchy: 'true' })]
  ],
  groupChr: (el, props) => [
    [val(props, 'pos') === 'top' ? 'mover' : 'munder', arg(el, 'e'), op(val(props, 'chr') || '⏟', { stretchy: 'true' })]
  ],
  borderBox: el => [['mrow', { class: 'wo-math-box' }, ...inside(kid(el, 'e'))]],
  phant: (el, props) => [[isOn(val(props, 'show') ?? '1') ? 'mrow' : 'mphantom', ...inside(kid(el, 'e'))]],
  m: el => [
    [
      'mtable',
      ...[...el.children]
        .filter(c => c.localName === 'mr')
        .map(r => ['mtr', ...[...r.children].filter(c => c.localName === 'e').map(c => ['mtd', ...inside(c)])])
    ]
  ],
  // כל e הוא שורה, ו־& מסמן רק את מקום היישור
  eqArr: el => [
    [
      'mtable',
      { class: 'wo-math-lines' },
      ...[...el.children]
        .filter(c => c.localName === 'e')
        .map(c => ['mtr', ['mtd', ...inside(c).filter(x => !(x[0] === 'mo' && x.at(-1) === '&'))]])
    ]
  ]
}

/** @param {Element} el @returns {Part[]} */
function read(el) {
  const name = el.localName
  if (name === 'del' || name === 'moveFrom' || (/Pr$/.test(name) && name !== 'sPr')) return []
  const own = isMath(el) && Object.hasOwn(KINDS, name) && KINDS[name]
  return own ? own(el, kid(el, name + 'Pr')) : inside(el)
}

const LONG = 50 // תווים. הדפדפן לא שובר נוסחה, ולכן ארוכה ממנה מתחלקת לפני הסימנים שבין האיברים
const BETWEEN = /^[=<>≤≥≈≡≠∼≅→⇒⇔+\u2212\-±]$/
/** @param {Part[]} parts @returns {Part[][]} */
function cut(parts) {
  if (formulaText({ parts: [parts] }).length <= LONG) return [parts]
  /** @type {Part[][]} */
  const out = [[]]
  for (const part of parts) {
    const splits = part[0] === 'mo' && BETWEEN.test(part.at(-1)) && out[out.length - 1].length > 1
    if (splits) out.push([['mo', { ...part[1], form: 'infix' }, part.at(-1)]])
    else out[out.length - 1].push(part)
  }
  return out
}

/** @param {Element} node @returns {import('../../doc/formula.js').Formula} */
export function readFormula(node) {
  const para = node.localName === 'oMathPara',
    each = para ? [...node.children].filter(c => c.localName === 'oMath') : [node],
    side = val(kid(node, 'oMathParaPr'), 'jc'),
    size = node.getElementsByTagNameNS('*', 'sz')[0],
    half = size ? +([...size.attributes].find(a => a.localName === 'val')?.value || 0) : 0
  return {
    parts: each.flatMap(el => cut(inside(el))).filter(parts => parts.length),
    ...(para ? { own: side === 'left' || side === 'right' ? side : 'center' } : {}),
    ...(half ? { size: half / 2 } : {})
  }
}
