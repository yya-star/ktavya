// שפת הממשק: מילון (en.json) שמוחל על הטקסטים שבמסך, בלי לגעת בקוד שמייצר אותם.
// כך המילון עומד בפני עצמו – אפשר להשלים ולתקן אותו בלי לשנות את התוכנה, וטקסט שאינו בו נשאר בעברית.
// החיבור עצמו לא מתורגם: העורך, הדפים, תוכן העניינים ושמות הלשוניות (skipList), ושטחי המדידה (aria-hidden).
// המילון השני (he-notes.json) הוא עברית לעברית: בממשק המוכר "ביאור" ו"מערכת" נקראים "הערה" ו"סוג הערות".
import en from './en.json'
import heNotes from './he-notes.json'
import { familiarUi } from '../shell/visual-flags.js'

const DICTS = { en }
const OLD_WORDS = /ביאור|מערכ|מפרש|ציון/
const SKIP_ALWAYS = [
  '.ProseMirror',
  '.paper',
  '.page',
  '.sheet-shell',
  '.flow-stage',
  '.doctab',
  '[translate="no"]',
  '[aria-hidden="true"]',
  'script',
  'style',
  'textarea'
].join(',')
// בחלוניות הצד: הכותרות וההערות של החיבור עצמו. בתרגום לשפה אחרת גם שאר מה שנכתב בידי המשתמש ומוצג בהן
const FROM_DOC = ',.ol-item,.ol-note'
const FROM_USER =
  FROM_DOC +
  ',.chg-text,.chg-head strong,.cmt-head strong,.clip-text > span,.vp-preview,.obj-row small,.fb-body,.ol-pages-list'
const skipList = () => SKIP_ALWAYS + (active === 'notes' ? FROM_DOC : FROM_USER)
// data-sub, data-area – שורות המשנה בתפריט ההגדרות, שה־CSS מציג מהתכונה (content: attr())
const ATTRS = ['title', 'placeholder', 'aria-label', 'data-sub', 'data-area']
const HEB = /[֐-׿]/
// התרגום מבודד בכיוון משמאל לימין, כדי שסימני פיסוק (… : ?) יישארו בצד הנכון בתוך ממשק מימין לשמאל
const LRI = '⁦',
  PDI = '⁩'
const SHOWN = /^\s*\u2066[^\u2069]*\u2069\s*$/ // טקסט שכולו תרגום; מידה מבודדת (‎210×297) בתוך משפט אינה תרגום

let words = null // טקסט עברי → תרגום
let onButtons = null // תרגום אחר לאותה מילה על כפתור של חלון: "ביטול" הוא Cancel, והפקודה באותו שם היא Undo
let active = '' // המילון שבשימוש: שפה, 'notes' לנוסח של הממשק המוכר, או ריק
let kept = new WeakMap() // בנוסח העברי אין סימן מבחין בטקסט, ולכן זוכרים מה הוחלף בכל אלמנט: {תכונה: [מוצג, מקור]}
let patterns = [] // [ביטוי, תבנית התרגום] – מפתחות עם {…}, למשל "{n} עמודים"
let observer = null
const back = new Map() // תרגום שהוצג → המקור, לחזרה לעברית
const cache = new Map() // טקסט → תרגום (או null), כדי לא לחשב שוב רמזים מורכבים

const TAIL_KEY = /\s*\((?:[^()]*?(?:Ctrl|Alt|Shift|F\d|¶)[^()]*?)\)\s*$/
const norm = s => s.replace(/\s+/g, ' ').trim()

function load(name) {
  const dict = name === 'notes' ? heNotes : DICTS[name]
  words = new Map()
  patterns = []
  onButtons = dict.$buttons || {}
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
const nested = new Map() // עומק וטקסט → תרגום; בלי הזיכרון משפט ארוך שאין לו תרגום נבדק שוב ושוב, והחלון נעצר לשניות
function lookupNested(s) {
  if (depth > 3 || !HEB.test(s)) return null
  const id = depth + s
  if (nested.has(id)) return nested.get(id)
  depth++
  try {
    const out = lookup(s) ?? compose(s)
    nested.set(id, out)
    return out
  } finally {
    depth--
  }
}
// קטע בלי עברית (קיצור מקשים, מספר, שם גופן) נשאר כמו שהוא
const piece = s => (HEB.test(s) ? lookupNested(norm(s)) : s)
// רמזים מורכבים מכמה חלקים: "שם (Ctrl+B) הסבר", "מדור 1 · Ctrl+1 · …", או שם והסבר ברווח ביניהם.
// מתרגמים כל חלק בנפרד, ורק אם כל החלקים העבריים מוכרים
const TAIL_MARK = /\s*▾$/ // החץ של כפתור שפותח תפריט
const KEYS = /(\s*[·›—]\s*|\s*\((?:[^()]*?(?:Ctrl|Alt|Shift|F\d|Esc|Enter|¶)[^()]*?)\)\s*)/
const NAME_END = /(:\s+)/ // "שם: הסבר" או "צבע טקסט: אדום"
// מפריד עם עברית, למשל "(גם Ctrl+H)" – מתורגם כמו כל קטע
const sep = s => {
  if (!HEB.test(s)) return s
  const m = s.match(/^(\s*\()(.*)(\)\s*)$/)
  const inner = m && lookup(norm(m[2]))
  return inner == null ? null : m[1] + inner + m[3]
}
function compose(key) {
  const arrow = key.match(TAIL_MARK)?.[0]
  if (arrow) {
    const out = lookupNested(key.slice(0, -arrow.length))
    return out && out + arrow
  }
  for (const marks of [KEYS, NAME_END]) {
    const parts = key.split(marks)
    if (parts.length < 2) continue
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

/** התרגום של טקסט אחד, או null כשאין לו תרגום. button – הטקסט על כפתור של חלון
 * @param {string} text @param {boolean} [button] */
export function translateText(text, button = false) {
  if (active === 'notes') return reword(text)
  // טקסט שכבר תורגם (חלקית) לא מתורגם שוב
  if (!words || !text || !HEB.test(text) || SHOWN.test(text) || back.has(text)) return null
  const key = norm(text)
  if (!cache.has(key)) {
    nested.clear()
    cache.set(key, lookup(key) ?? compose(key))
  }
  const out = (button && onButtons[key]) || cache.get(key)
  if (out == null) return null
  const lead = text.match(/^\s*/)[0],
    trail = text.match(/\s*$/)[0]
  const shown = lead + LRI + out + PDI + trail
  if (back.size < 50000) back.set(shown, text)
  return shown
}

const skipped = node => {
  const e = node.nodeType === 1 ? node : node.parentElement
  return !e || !!e.closest(skipList())
}

// הנוסח של הממשק המוכר: כל חלק מוכר מוחלף, והשאר (שמות, קיצורים) נשאר כמו שהוא
function reword(text) {
  if (!text || !OLD_WORDS.test(text)) return null
  if (!cache.has(text)) {
    // סימנים שלפני הכיתוב ואחריו (＋, ▾) אינם חלק מהמפתח
    const part = s => {
      if (!OLD_WORDS.test(s)) return null
      const exact = lookup(norm(s)),
        [, lead, core, trail] = exact
          ? ['', s.match(/^\s*/)[0], s, s.match(/\s*$/)[0]]
          : s.match(/^([^א-ת]*)(.*?)([\s▾▸:…]*)$/),
        out = exact ?? lookup(norm(core))
      return out && lead + out + trail
    }
    const line = s =>
      part(s) ??
      s
        .split(KEYS)
        .map(x => part(x) ?? x)
        .join('')
    const out = text.split('\n').map(line).join('\n')
    cache.set(text, out === text ? null : out)
  }
  return cache.get(text)
}

/** השם כפי שהוא מוצג עכשיו; בלי החלפה – הטקסט עצמו
 * @param {string} text */
export const shownText = text => (active === 'notes' && reword(text)) || text

function keep(node, key, shown, source) {
  if (active !== 'notes') return
  if (!kept.has(node)) kept.set(node, {})
  kept.get(node)[key] = [shown, source]
}

function textNode(n) {
  const source = n.data,
    t = translateText(source, !!n.parentElement?.closest('.btn'))
  if (t == null || t === source) return
  n.data = t
  keep(n, 'text', t, source)
}
function attrs(e) {
  for (const a of ATTRS) {
    const v = e.getAttribute(a)
    if (!v || !HEB.test(v)) continue
    const t = translateText(v)
    if (t == null) continue
    e.setAttribute(a, t)
    keep(e, a, t, v)
  }
  // ערכי הבחירה ב־<optgroup label> – לא ב־ATTRS, כי הם לא מופיעים כרמז
  if (e.tagName === 'OPTGROUP') {
    const v = e.label,
      t = translateText(v)
    if (t != null) {
      e.label = t
      keep(e, 'label', t, v)
    }
  }
}

function walk(root) {
  if (root.nodeType === 3) {
    if (!skipped(root)) textNode(root)
    return
  }
  if (root.nodeType !== 1 || skipped(root)) return
  attrs(root)
  const skip = skipList()
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: n => (n.nodeType === 1 && n.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
  })
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? textNode(n) : attrs(n)
}

/** תרגום מיד, בלי לחכות למעקב אחרי השינויים בדף
 * @param {HTMLElement} root */
export function translateNow(root) {
  if (active) walk(root)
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

// המקור של טקסט מוצג, או undefined כשהוא לא הוחלף
function sourceOf(node, key, shown) {
  if (active !== 'notes') return back.get(shown)
  const k = kept.get(node)?.[key]
  return k?.[0] === shown ? k[1] : undefined
}

function restore(root = document.body) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  for (let n = w.currentNode; n; n = w.nextNode()) {
    if (n.nodeType === 3) {
      const o = sourceOf(n, 'text', n.data)
      if (o != null) n.data = o
      continue
    }
    for (const a of ATTRS) {
      const o = n.getAttribute?.(a) != null && sourceOf(n, a, n.getAttribute(a))
      if (o) n.setAttribute(a, o)
    }
    const label = n.tagName === 'OPTGROUP' && sourceOf(n, 'label', n.label)
    if (label) n.label = label
  }
  const t = back.get(document.title)
  if (t) document.title = t
}

// lang: 'he' או שפה שיש לה מילון. אפשר להחליף בזמן ריצה – הטקסטים חוזרים למקור או מתורגמים מיד
export function setLanguage(lang) {
  const next = lang && DICTS[lang] ? lang : familiarUi() ? 'notes' : ''
  observer?.disconnect()
  observer = null
  if (words) restore()
  words = null
  kept = new WeakMap()
  active = next
  document.documentElement.dataset.uiLang = DICTS[next] ? next : 'he'
  if (!next) return
  load(next)
  walk(document.body)
  const t = next !== 'notes' && translateText(document.title)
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

/** המתג "ממשק מוכר" מחליף גם את הנוסח. לפני ההפעלה הראשונה של setLanguage אין מה להחליף */
export function syncWording(lang) {
  if (document.documentElement.dataset.uiLang !== 'he') return
  if ((active === 'notes') !== familiarUi()) setLanguage(lang)
}

export const uiLanguages = () => [['he', 'עברית'], ...Object.keys(DICTS).map(k => [k, DICTS[k].$name || k])]
