// רוחב של מילים לפי סגנון. מילה עברית נמדדת בקנבס פעם אחת לכל סגנון, ונשמרת בין עימוד לעימוד
const ctx = document.createElement('canvas').getContext('2d')
const LIMIT = 300000

// אותיות, ניקוד, טעמים ופיסוק – רוחב שלא תלוי במה שמסביב. ספרות ולועזית נמדדות בתוך המשפט (measure.js):
// בגופנים שמגיעים בכמה קבצים צורת הספרה, ולכן הרוחב, תלויים באות שלפניה
const PLAIN = /^[\u0591-\u05f4\u00a0 .,:;'"()[\]!?־–]*$/

export class Style {
  /** @param {CSSStyleDeclaration} cs @param {boolean} inline הטקסט בתוך אלמנט בשורה, ולא ישר בפסקה */
  constructor(cs, inline) {
    this.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
    this.letter = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing
    // הקנבס לא מוסיף ריווח מילים לרווח שבראש הטקסט, ולכן הוא מחושב כאן
    this.word = parseFloat(cs.wordSpacing) || 0
    this.nowrap = cs.whiteSpace === 'nowrap'
    // עיצוב שהקנבס לא מכיר – נמדד בדף
    this.odd =
      cs.textTransform !== 'none' ||
      cs.fontVariantCaps !== 'normal' ||
      cs.fontFeatureSettings !== 'normal' ||
      cs.fontStretch !== '100%' ||
      (inline && cs.display !== 'inline')
    this.cache = Style.cacheFor([this.font, this.letter, this.word].join('|'))
  }

  static caches = new Map()
  static size = 0
  static cacheFor(key) {
    let m = Style.caches.get(key)
    if (!m) Style.caches.set(key, (m = new Map()))
    return m
  }
  static reset() {
    for (const m of Style.caches.values()) m.clear()
    Style.size = 0
  }

  // מה שנמדד בדף נשמר לפי המילה והכתב שלפניה (עברי או לועזי)
  seen(text, script) {
    return this.cache.get(script + '\n' + text)
  }
  keep(text, script, w) {
    const key = script + '\n' + text
    // Widths that vary within a measurement batch must be measured in place next time.
    if (this.cache.has(key) && this.cache.get(key) !== w) {
      this.cache.set(key, undefined)
      return
    }
    this.remember(key, w)
  }
  remember(key, w) {
    if (!this.cache.has(key)) {
      if (Style.size >= LIMIT) Style.reset()
      Style.size++
    }
    this.cache.set(key, w)
  }
  plain(text) {
    return !this.odd && PLAIN.test(text)
  }
  width(text) {
    let w = this.cache.get(text)
    if (w === undefined) {
      ctx.font = this.font
      ctx.letterSpacing = this.letter
      w = ctx.measureText(text).width
      if (this.word) w += this.word * (text.split(/[ \u00a0]/).length - 1)
      this.remember(text, w)
    }
    return w
  }
}

// גופן שנטען אחרי המדידה – המידות שנלקחו בגופן החלופי לא נכונות
document.fonts?.addEventListener?.('loadingdone', () => Style.reset())
