// רשימת הגופנים – המוטמעים למעלה, אחריהם גופנים שתומכים בעברית, ואחריהם כל הגופנים המותקנים במחשב.
// מקור הגופנים המותקנים: fonts.js שהמפעיל של Windows כותב ליד התוכנה (windows-exe-go/fonts.go),
// או – כשהתוכנה רצה בדפדפן רגיל – Local Font Access (queryLocalFonts, באישור המשתמש).
import { FONTS } from './model.js'
import { services } from '../ctx/services.js'
import { el } from '../util.js'

let system = null // [{ f, he, n }]
const installed = new Map() // שם (אותיות קטנות) -> תומך עברית, כולל גופנים שכבר ברשימה הקבועה
const listeners = new Set()
let pickerHook = null // ui/fontpicker.js נרשם כאן (בורר עם תצוגה מקדימה)
export const setFontPicker = fn => {
  pickerHook = fn
}

export const embeddedFonts = () => FONTS.filter(f => /מוטמע/.test(f.name))

// גופן של Windows שאינו מותקן מוצג בגופן המוטמע הדומה לו (חיבור שנכתב במחשב אחר, הדפסה) – רק כשהוא חסר,
// כדי שמי שהגופן מותקן אצלו יראה את המקורי
export const STAND_IN = {
  FrankRuehl: 'Frank Ruhl Libre',
  David: 'David Libre',
  'Guttman Rashi': 'Noto Rashi Hebrew'
}
const missing = new Set() // גופנים מהרשימה הקבועה שאינם מותקנים במחשב (אותיות קטנות)
// לפי רשימת המפעיל, ואם הגופן לא בה – מדידה בדפדפן
const isInstalled = id => installed.has(id.toLowerCase()) || hasHebrew(id)

function coverMissing() {
  let css = ''
  for (const f of FONTS) {
    if (/מוטמע/.test(f.name) || missing.has(f.id.toLowerCase()) || isInstalled(f.id)) continue
    missing.add(f.id.toLowerCase())
    const like = STAND_IN[f.id]
    if (!like) continue
    for (const sheet of document.styleSheets) {
      let rules
      try {
        rules = sheet.cssRules
      } catch {
        continue
      }
      for (const r of rules)
        if (r instanceof CSSFontFaceRule && r.style.getPropertyValue('font-family').replace(/["']/g, '') === like)
          css += r.cssText.replace(/font-family:\s*("[^"]*"|'[^']*'|[^;]+);/, `font-family: "${f.id}";`) + '\n'
    }
  }
  if (css) document.head.append(el('style', { 'data-font-stand-in': '' }, css))
}
// Windows מקבץ משקלים ורוחבים למשפחה אחת, והדפדפן מכיר רק את שם המשפחה: "BA Franknatan Bold" הוא אצלו
// "BA Franknatan" במשקל עבה, והשם שברשימה (וב־Word) לא נמצא. גופן כזה נטען לפי שמו המלא.
const fullNamed = new Set()
/** @param {string[]} families */
export async function loadByFullName(families) {
  const face = async (family, names, weight) => {
    const src = names.map(n => `local(${JSON.stringify(n)})`).join(', ')
    try {
      await new FontFace(family, src).load()
    } catch {
      return ''
    }
    return `@font-face { font-family: ${JSON.stringify(family)}; src: ${src}; font-weight: ${weight}; }\n`
  }
  const rules = await Promise.all(
    families.map(async f => {
      if (fullNamed.has(f) || drawn(f, 'אבגדהוז ABCabcWMi 123')) return ''
      fullNamed.add(f)
      const regular = await face(f, [f, f + ' Regular'], 400)
      return regular ? regular + (await face(f, [f + ' Bold'], 700)) : face(f, [f + ' Bold', f + ' Italic'], 400)
    })
  )
  const css = rules.join('')
  if (css) document.head.append(el('style', { 'data-font-full-name': '' }, css))
}
/** האם גופן מהרשימה הקבועה חסר במחשב (ומוצג בגופן חלופי) */
export const fontMissing = id => missing.has(String(id).toLowerCase())
export const systemFonts = () => system || []
export function onFontsChanged(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function setSystem(list) {
  const seen = new Set(FONTS.map(f => f.id.toLowerCase()))
  installed.clear()
  system = []
  for (const x of list) {
    if (!x || typeof x.f !== 'string' || !x.f.trim()) continue
    const k = x.f.toLowerCase()
    if (!installed.has(k)) installed.set(k, x.he !== false)
    if (seen.has(k)) continue
    seen.add(k)
    system.push({ f: x.f, he: x.he === true ? true : x.he === false ? false : hasHebrew(x.f), n: x.n || '' })
  }
  system.sort((a, b) => a.f.localeCompare(b.f))
  coverMissing()
  for (const fn of listeners)
    try {
      fn()
    } catch (e) {
      services.logError?.(e, 'fonts')
    }
}

// בדיקה בדפדפן: גופן שיש בו אותיות עבריות משנה את רוחב הטקסט לעומת לפחות אחד מגופני הגיבוי
// (מול גיבוי אחד בלבד גופן שהוא עצמו ברירת המחדל, כמו Times New Roman, נראה חסר)
export const hasHebrew = family => drawn(family, 'אבגדהוזחטיכלמנסעפצקרשת')
let canvas
function drawn(family, s) {
  try {
    canvas = canvas || document.createElement('canvas')
    const c = canvas.getContext('2d')
    return ['monospace', 'serif', 'sans-serif'].some(base => {
      c.font = `40px ${base}`
      const plain = c.measureText(s).width
      c.font = `40px "${family}", ${base}`
      return Math.abs(c.measureText(s).width - plain) >= 0.5
    })
  } catch {
    return false
  }
}

// טעינה מקובץ המפעיל (‎fonts.js ליד ה־HTML)
export function loadSystemFonts() {
  // התוכנה נפתחת דרך השרת המקומי של המפעיל (http://127.0.0.1), שמגיש את fonts.js, או מקובץ מקומי
  const local =
    location.protocol === 'file:' ||
    (location.protocol === 'http:' && /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname))
  if (!local) {
    coverMissing()
    return Promise.resolve(false)
  }
  return new Promise(res => {
    const s = document.createElement('script')
    s.src = 'fonts.js?t=' + Date.now()
    s.onload = () => {
      s.remove()
      const l = window.__kySysFonts
      window.__kySysFonts = null
      if (Array.isArray(l)) {
        setSystem(l)
        loadByFullName(system.map(f => f.f)).then(() => res(true))
      } else {
        coverMissing()
        res(false)
      }
    }
    s.onerror = () => {
      s.remove()
      coverMissing()
      res(false)
    }
    document.head.append(s)
  })
}

export const canQueryLocal = () => typeof window.queryLocalFonts === 'function'
export async function queryLocal() {
  const fonts = await window.queryLocalFonts()
  const fams = [...new Set(fonts.map(f => f.family))]
  setSystem([...(system || []), ...fams.map(f => ({ f }))])
  return fams.length
}

// מילוי select בקבוצות. current: הערך הנוכחי (גופן שאינו ברשימה נוסף בראש, כדי שלא יאבד)
export function fillFontSelect(s, { empty = null, current = null } = {}) {
  const v = current ?? s.value
  s.textContent = ''
  if (empty != null) s.append(el('option', { value: '' }, empty))
  const opt = (id, name, he) =>
    el(
      'option',
      { value: id, style: { fontFamily: `"${id}"` }, title: he === false ? 'בגופן הזה אין אותיות עבריות' : null },
      name
    )
  const g1 = el('optgroup', { label: 'מוטמעים בתוכנה (תמיד זמינים, גם בהדפסה)' })
  for (const f of embeddedFonts()) {
    const item = opt(f.id, f.name)
    if (s.dataset.k === 'font') {
      item.dataset.fullName = f.name
      item.textContent = f.name.replace(/ \(מוטמע\)$/, '')
      item.title = f.name
    }
    g1.append(item)
  }
  s.append(g1)
  const he = systemFonts().filter(f => f.he),
    other = systemFonts().filter(f => !f.he)
  const known = FONTS.filter(f => !/מוטמע/.test(f.name))
  const g2 = el('optgroup', { label: 'גופנים בעברית' + (system ? ' (מותקנים במחשב)' : '') })
  // רק גופנים שמותקנים במחשב הזה
  for (const f of known)
    if (
      !fontMissing(f.id) &&
      (installed.get(f.id.toLowerCase()) || (!installed.has(f.id.toLowerCase()) && hasHebrew(f.id)))
    )
      g2.append(opt(f.id, f.name.replace(/ \((אם מותקן|Windows)\)/, '')))
  for (const f of he)
    if (!known.some(k => k.id.toLowerCase() === f.f.toLowerCase())) g2.append(opt(f.f, f.n ? f.f + ' – ' + f.n : f.f))
  s.append(g2)
  if (other.length) {
    const g3 = el('optgroup', { label: 'כל השפות (בלי אותיות עבריות)' })
    for (const f of other) g3.append(opt(f.f, f.f, false))
    s.append(g3)
  }
  // הגופן הנוכחי שאינו מותקן נשאר גלוי (אחרת לא רואים מה נבחר), עם הגופן שבו הוא מוצג
  if (v && ![...s.options].some(o => o.value === v)) {
    const like = fontMissing(v) && STAND_IN[v] && FONTS.find(f => f.id === STAND_IN[v])
    const label = v + (like ? ' (לא מותקן – מוצג כ' + like.name.replace(/ \(מוטמע\)/, '') + ')' : ' (לא מותקן)')
    s.insertBefore(opt(v, label), s.firstChild?.nextSibling || null)
  }
  s.value = v || ''
  return s
}

// Only live controls are refreshed. A detached dialog should be collectable
// even when the operating system never sends another font notification.
const emptyLabels = new WeakMap()
onFontsChanged(() => {
  for (const select of document.querySelectorAll('select[data-font-picker]')) {
    if (select instanceof HTMLSelectElement && emptyLabels.has(select))
      fillFontSelect(select, { empty: emptyLabels.get(select), current: select.value })
  }
})

export function fontSelect(opts = {}, onChange) {
  const s = el('select', opts.attrs || {})
  fillFontSelect(s, opts)
  if (onChange) s.addEventListener('change', () => onChange(s.value))
  pickerHook?.(s)
  s.dataset.fontPicker = ''
  emptyLabels.set(s, opts.empty)
  return s
}

// כל שמות הגופנים (לשימוש בייצוא/בדיקות)
export const allFontIds = () => [...FONTS.map(f => f.id), ...systemFonts().map(f => f.f)]
