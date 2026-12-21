// @ts-check
// מצב Word מלא (prefs.wordFull): קובץ ששמר רושם נפתח במצב Word עם הסגנונות של Word, ומעליהם מה שרק רושם יודע
// מסגנון הגוף שלו – דיבור המתחיל, הזחת שורה שנייה, שורה אחרונה במרכז, סיום בצורת כוס – ועיצוב התווים של רושם
// (המילה הפותחת, מקור, ציטוט…). בייצוא הם נכתבו ל־Word רק כקירוב, ולכן בקריאה הם באים מההגדרות הנסתרות.
const PARA_KEYS = ['lead', 'leadEnd', 'leadFmt', 'indent2', 'lastCenter', 'ending']

/** @param {any} meta הגדרות מצב Word (wordMeta) @param {any} ktMeta ההגדרות הנסתרות של רושם בקובץ */
export function roshemStyleLayer(meta, ktMeta) {
  const src = ktMeta?.styles?.para
  if (!src) return
  const from = src[ktMeta.settings?.defaultStyle || 'body'] || src.body
  const to = meta.styles.para[meta.settings.defaultStyle]
  if (from && to) for (const k of PARA_KEYS) if (from[k] != null) to[k] = from[k]
  const chars = ktMeta.styles.chars
  if (chars) meta.styles.chars = { ...meta.styles.chars, ...chars }
}
