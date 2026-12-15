// רשימת הגופנים – המוטמעים למעלה, אחריהם גופנים שתומכים בעברית, ואחריהם כל הגופנים המותקנים במחשב.
// מקור הגופנים המותקנים: fonts.js שהמפעיל של Windows כותב ליד התוכנה (windows-exe-go/fonts.go),
// או – כשהתוכנה רצה בדפדפן רגיל – Local Font Access (queryLocalFonts, באישור המשתמש).
import { FONTS } from './model.js'
import { services } from '../ctx/services.js'
import { el } from '../util.js'

let system = null // [{ f, he, n }]
let installed = new Map() // שם (אותיות קטנות) -> תומך עברית, כולל גופנים שכבר ברשימה הקבועה
const listeners = new Set()
let pickerHook = null // ui/fontpicker.js נרשם כאן (בורר עם תצוגה מקדימה)
export const setFontPicker = fn => {
  pickerHook = fn
}

export const embeddedFonts = () => FONTS.filter(f => /מוטמע/.test(f.name))
export const systemFonts = () => system || []
export function onFontsChanged(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function setSystem(list) {
  const seen = new Set(FONTS.map(f => f.id.toLowerCase()))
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
  for (const fn of listeners)
    try {
      fn()
    } catch (e) {
      services.logError?.(e, 'fonts')
    }
}

// בדיקה בדפדפן: גופן שיש בו אותיות עבריות נותן אותו רוחב עם שני גופני גיבוי שונים
let canvas
export function hasHebrew(family) {
  try {
    canvas = canvas || document.createElement('canvas')
    const c = canvas.getContext('2d'),
      s = 'אבגדהוזחטיכלמנסעפצקרשת'
    c.font = `40px "${family}", monospace`
    const a = c.measureText(s).width
    c.font = `40px "${family}", serif`
    const b = c.measureText(s).width
    c.font = '40px monospace'
    const m = c.measureText(s).width
    c.font = '40px serif'
    const r = c.measureText(s).width
    return Math.abs(a - b) < 0.5 && !(Math.abs(a - m) < 0.5 && Math.abs(b - r) < 0.5)
  } catch {
    return false
  }
}

// טעינה מקובץ המפעיל (‎fonts.js ליד ה־HTML)
export function loadSystemFonts() {
  // התוכנה נפתחת דרך השרת המקומי של המפעיל (http://127.0.0.1), שמגיש את fonts.js – קודם נבדק רק file:,
  // ולכן הגופנים המותקנים לא נטענו
  const local =
    location.protocol === 'file:' ||
    (location.protocol === 'http:' && /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname))
  if (!local) return Promise.resolve(false)
  return new Promise(res => {
    const s = document.createElement('script')
    s.src = 'fonts.js?t=' + Date.now()
    s.onload = () => {
      s.remove()
      const l = window.__kySysFonts
      window.__kySysFonts = null
      if (Array.isArray(l)) {
        setSystem(l)
        res(true)
      } else res(false)
    }
    s.onerror = () => {
      s.remove()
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
  for (const f of embeddedFonts()) g1.append(opt(f.id, f.name))
  s.append(g1)
  const he = systemFonts().filter(f => f.he),
    other = systemFonts().filter(f => !f.he)
  const known = FONTS.filter(f => !/מוטמע/.test(f.name))
  const g2 = el('optgroup', { label: 'גופנים בעברית' + (system ? ' (מותקנים במחשב)' : '') })
  for (const f of known)
    if (!system || installed.get(f.id.toLowerCase()) || (!installed.has(f.id.toLowerCase()) && hasHebrew(f.id)))
      g2.append(opt(f.id, f.name.replace(/ \((אם מותקן|Windows)\)/, '')))
  for (const f of he)
    if (!known.some(k => k.id.toLowerCase() === f.f.toLowerCase())) g2.append(opt(f.f, f.n ? f.f + ' – ' + f.n : f.f))
  s.append(g2)
  if (other.length) {
    const g3 = el('optgroup', { label: 'כל השפות (בלי אותיות עבריות)' })
    for (const f of other) g3.append(opt(f.f, f.f, false))
    s.append(g3)
  }
  if (v && ![...s.options].some(o => o.value === v))
    s.insertBefore(opt(v, v + ' (לא מותקן)'), s.firstChild?.nextSibling || null)
  s.value = v || ''
  return s
}

export function fontSelect(opts = {}, onChange) {
  const s = el('select', opts.attrs || {})
  fillFontSelect(s, opts)
  if (onChange) s.addEventListener('change', () => onChange(s.value))
  pickerHook?.(s)
  const off = onFontsChanged(() => {
    if (!s.isConnected) {
      off()
      return
    }
    fillFontSelect(s, { empty: opts.empty, current: s.value })
  })
  return s
}

// כל שמות הגופנים (לשימוש בייצוא/בדיקות)
export const allFontIds = () => [...FONTS.map(f => f.id), ...systemFonts().map(f => f.f)]
