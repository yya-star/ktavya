// שפת הממשק: מילון (en.json) שמוחל על הטקסטים שבמסך, בלי לגעת בקוד שמייצר אותם.
// כך המילון עומד בפני עצמו – אפשר להשלים ולתקן אותו בלי לשנות את התוכנה, וטקסט שאינו בו נשאר בעברית.
// החיבור עצמו לא מתורגם: העורך, הדפים, תוכן העניינים ושמות הלשוניות (SKIP), ושטחי המדידה (aria-hidden).
import en from './en.json'

const DICTS = { en }
const SKIP = [
  '.ProseMirror',
  '.paper',
  '.page',
  '.sheet-shell',
  '.flow-stage',
  '.ol-body',
  '.doctab',
  '[translate="no"]',
  '[aria-hidden="true"]',
  'script',
  'style',
  'textarea'
].join(',')
// data-sub, data-area – שורות המשנה בתפריט ההגדרות, שה־CSS מציג מהתכונה (content: attr())
const ATTRS = ['title', 'placeholder', 'aria-label', 'data-sub', 'data-area']
const HEB = /[֐-׿]/
// התרגום מבודד בכיוון משמאל לימין, כדי שסימני פיסוק (… : ?) יישארו בצד הנכון בתוך ממשק מימין לשמאל
const LRI = '⁦',
  PDI = '⁩'

let words = null // טקסט עברי → תרגום
let patterns = [] // [ביטוי, תבנית התרגום] – מפתחות עם {…}, למשל "{n} עמודים"
let observer = null
const back = new Map() // תרגום שהוצג → המקור, לחזרה לעברית
const cache = new Map() // טקסט → תרגום (או null), כדי לא לחשב שוב רמזים מורכבים

const TAIL_KEY = /\s*\((?:[^()]*?(?:Ctrl|Alt|Shift|F\d|¶)[^()]*?)\)\s*$/
const norm = s => s.replace(/\s+/g, ' ').trim()

function load(lang) {
  const dict = DICTS[lang]
  if (!dict) return false
  words = new Map()
  patterns = []
  cache.clear()
  for (const [k, v] of Object.entries(dict)) {
    if (!v || k.startsWith('$')) continue
    if (k.includes('{')) {
      const names = []
      const src = k
        .split(/(\{\w+\})/)
        .map(part => {
          const m = part.match(/^\{(\w+)\}$/)
          if (!m) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          names.push(m[1])
          // {n}, {a}, {b}, {v} – מספר או ערך בלי עברית; {x}, {name} – כל טקסט (מתורגם בעצמו אם אפשר)
          return /^[nabv]$/.test(m[1]) ? '([^\u0590-\u05FF]+?)' : '(.+?)'
        })
        .join('')
      patterns.push([new RegExp('^' + src + '$'), names, v])
    } else {
      words.set(norm(k), v)
      // אותו טקסט בלי קיצור המקשים שבסופו – כשהרמז מרכיב אותו עם קיצור אחר
      const bare = k.replace(TAIL_KEY, ''),
        bareV = v.replace(TAIL_KEY, '')
      if (bare !== k && !words.has(norm(bare))) words.set(norm(bare), bareV)
    }
  }
  return true
}

// מילה או משפט שלם מהמילון, או לפי תבנית ("{n} עמודים")
function lookup(key) {
  const out = words.get(key)
  if (out != null) return out
  for (const [re, names, tpl] of patterns) {
    const m = key.match(re)
    if (!m) continue
    const vals = Object.fromEntries(names.map((n, i) => [n, m[i + 1]]))
    // ערך בתבנית יכול להיות בעצמו טקסט מתורגם ("סגנון {name}")
    return tpl.replace(/\{(\w+)\}/g, (_, n) => (vals[n] == null ? '' : (lookupNested(norm(vals[n])) ?? vals[n])))
  }
  return null
}
// ערך בתוך תבנית – מילה מהמילון או תבנית אחרת, בעומק מוגבל
let depth = 0
function lookupNested(s) {
  if (depth > 3 || !HEB.test(s)) return null
  depth++
  try {
    return lookup(s) ?? compose(s)
  } finally {
    depth--
  }
}
// קטע בלי עברית (קיצור מקשים, מספר, שם גופן) נשאר כמו שהוא
const piece = s => (HEB.test(s) ? lookupNested(norm(s)) : s)
// רמזים מורכבים מכמה חלקים: "שם (Ctrl+B) הסבר", "מדור 1 · Ctrl+1 · …", או שם והסבר ברווח ביניהם.
// מתרגמים כל חלק בנפרד, ורק אם כל החלקים העבריים מוכרים
const KEYS = /(\s*[·›—]\s*|\s*\((?:[^()]*?(?:Ctrl|Alt|Shift|F\d|Esc|Enter|¶)[^()]*?)\)\s*)/
// מפריד עם עברית, למשל "(גם Ctrl+H)" – מתורגם כמו כל קטע
const sep = s => {
  if (!HEB.test(s)) return s
  const m = s.match(/^(\s*\()(.*)(\)\s*)$/)
  const inner = m && lookup(norm(m[2]))
  return inner == null ? null : m[1] + inner + m[3]
}
function compose(key) {
  const parts = key.split(KEYS)
  if (parts.length > 1) {
    const out = parts.map((s, i) => (i % 2 ? sep(s) : s.trim() ? piece(s) : s))
    if (!out.includes(null)) return out.join('')
  }
  // שם והסבר שהודבקו ברווח – החלוקה הראשונה שבה שני הצדדים מוכרים
  const sp = [...key.matchAll(/ /g)].map(m => m.index)
  for (const i of sp) {
    const a = piece(key.slice(0, i)),
      b = a != null && piece(key.slice(i + 1))
    // שני חלקים בעברית (שם והסבר) – מפרידים בקו; חלק בלי עברית (שם גופן, ▾) – ברווח
    if (a != null && b) return a + (HEB.test(key.slice(i + 1)) && HEB.test(key.slice(0, i)) ? ' – ' : ' ') + b
  }
  return null
}

// התרגום של טקסט אחד, או null כשאין לו תרגום
export function translateText(text) {
  // טקסט שכבר תורגם (חלקית) לא מתורגם שוב
  if (!words || !text || !HEB.test(text) || text.includes(LRI) || back.has(text)) return null
  const key = norm(text)
  if (!cache.has(key)) cache.set(key, lookup(key) ?? compose(key))
  const out = cache.get(key)
  if (out == null) return null
  const lead = text.match(/^\s*/)[0],
    trail = text.match(/\s*$/)[0]
  const shown = lead + LRI + out + PDI + trail
  if (back.size < 50000) back.set(shown, text)
  return shown
}

const skipped = node => {
  const e = node.nodeType === 1 ? node : node.parentElement
  return !e || !!e.closest(SKIP)
}

function textNode(n) {
  const t = translateText(n.data)
  if (t != null && t !== n.data) n.data = t
}
function attrs(e) {
  for (const a of ATTRS) {
    const v = e.getAttribute(a)
    if (!v || !HEB.test(v)) continue
    const t = translateText(v)
    if (t != null) e.setAttribute(a, t)
  }
  // ערכי הבחירה ב־<optgroup label> – לא ב־ATTRS, כי הם לא מופיעים כרמז
  if (e.tagName === 'OPTGROUP') {
    const t = translateText(e.label)
    if (t != null) e.label = t
  }
}

function walk(root) {
  if (root.nodeType === 3) {
    if (!skipped(root)) textNode(root)
    return
  }
  if (root.nodeType !== 1 || skipped(root)) return
  attrs(root)
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: n => (n.nodeType === 1 && n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
  })
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? textNode(n) : attrs(n)
}

function onMutations(list) {
  for (const r of list) {
    if (r.type === 'childList') for (const n of r.addedNodes) walk(n)
    else if (r.type === 'characterData') {
      if (!back.has(r.target.data) && !skipped(r.target)) textNode(r.target)
    } else if (r.type === 'attributes') {
      const v = r.target.getAttribute(r.attributeName)
      if (v && !back.has(v) && !skipped(r.target)) attrs(r.target)
    }
  }
}

function restore(root = document.body) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  for (let n = w.currentNode; n; n = w.nextNode()) {
    if (n.nodeType === 3) {
      const o = back.get(n.data)
      if (o != null) n.data = o
      continue
    }
    for (const a of ATTRS) {
      const o = n.getAttribute?.(a) != null && back.get(n.getAttribute(a))
      if (o) n.setAttribute(a, o)
    }
    if (n.tagName === 'OPTGROUP' && back.has(n.label)) n.label = back.get(n.label)
  }
  const t = back.get(document.title)
  if (t) document.title = t
}

// lang: 'he' (בלי תרגום) או שפה שיש לה מילון. אפשר להחליף בזמן ריצה – הטקסטים חוזרים למקור או מתורגמים מיד
export function setLanguage(lang) {
  observer?.disconnect()
  observer = null
  if (!lang || lang === 'he' || !load(lang)) {
    if (words) restore()
    words = null
    document.documentElement.dataset.uiLang = 'he'
    return
  }
  document.documentElement.dataset.uiLang = lang
  walk(document.body)
  const t = translateText(document.title)
  if (t) document.title = t
  observer = new MutationObserver(onMutations)
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS
  })
}

export const uiLanguages = () => [['he', 'עברית'], ...Object.keys(DICTS).map(k => [k, DICTS[k].$name || k])]
