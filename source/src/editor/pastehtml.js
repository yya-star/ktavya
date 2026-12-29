// @ts-check
// הדבקה מבחוץ (Word, אתרים): העיצוב שבתוך הטקסט מגיע ב־style, ומנתח הסכמה מכיר רק את הסימון של רושם
// (data-font, data-size, mark עם data-color). כאן הוא מתורגם – כדי ש"שמירת העיצוב המקורי" תשמור גופן, גודל והדגשת רקע.
// "התאמה לעיצוב היעד" מסירה אותם אחר כך (PasteFilters.matchStyle), כך שאין כאן החלטה על מה נשאר.

const INLINE = new Set(['SPAN', 'FONT', 'B', 'STRONG', 'I', 'EM', 'U', 'A', 'SUP', 'SUB', 'SMALL', 'BIG'])
const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'inherit', 'initial'])

// ערך של מאפיין מתוך מחרוזת ה־style כמו שהיא – גם מאפייני Word שהדפדפן לא מכיר (mso-bidi-font-family)
const raw = (style, prop) => {
  const m = new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*([^;]+)', 'i').exec(style)
  return m ? m[1].trim() : ''
}

const family = v => {
  for (const f of v.split(',')) {
    const name = f.trim().replace(/^["']|["']$/g, '')
    if (name && !GENERIC.has(name.toLowerCase())) return name
  }
  return ''
}

// נקודות, מעוגל לחצי; יחידות יחסיות (%, em) – לא, הן תלויות בטקסט שמסביב
const points = v => {
  const m = /^([\d.]+)\s*(pt|px)$/i.exec(v)
  if (!m) return 0
  const pt = m[2].toLowerCase() === 'px' ? +m[1] * 0.75 : +m[1]
  return pt >= 4 && pt <= 200 ? Math.round(pt * 2) / 2 : 0
}

// צבע כ־#rrggbb (הייצוא ל־Word מחפש לפי הערך הזה); שמות כמו yellow – דרך הדפדפן
let probe = null
const hex = v => {
  if (!v || v === 'transparent' || /^rgba\(.*,\s*0\)$/.test(v)) return ''
  probe = probe || document.createElement('canvas').getContext('2d')
  if (!probe) return ''
  probe.fillStyle = '#000001'
  probe.fillStyle = v
  const c = String(probe.fillStyle)
  return c === '#000001' || !c.startsWith('#') ? '' : c
}

/** @param {string} html */
export function externalPasteHTML(html) {
  if (!html || html.includes('data-pm-slice')) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  for (const el of /** @type {HTMLElement[]} */ ([...doc.body.querySelectorAll('[style], font[face], font[size]')])) {
    if (!INLINE.has(el.tagName)) continue
    const style = el.getAttribute('style') || ''
    // בטקסט עברי מ־Word הגופן והגודל של העברית נמצאים ב־mso-bidi-*
    const fam = family(raw(style, 'mso-bidi-font-family') || raw(style, 'font-family') || el.getAttribute('face') || '')
    const pt = points(raw(style, 'mso-bidi-font-size')) || points(raw(style, 'font-size'))
    const bg = hex(el.style.backgroundColor || '')
    // כל עיצוב באלמנט משלו: לכל אלמנט מתאים רק כלל פענוח אחד של הסכמה
    const wrap = (tag, attr, value) => {
      const w = doc.createElement(tag)
      w.setAttribute(attr, value)
      w.append(...el.childNodes)
      el.append(w)
    }
    if (fam) wrap('span', 'data-font', fam)
    if (pt) wrap('span', 'data-size', String(pt))
    if (bg && !/^#f{3}(f{3})?$/i.test(bg)) wrap('mark', 'data-color', bg)
  }
  return doc.body.innerHTML
}
