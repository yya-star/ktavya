// גופנים: ברשימה רק מוטמעים ומותקנים; גופן Windows חסר מוצג בגופן המוטמע הדומה לו, ומותקן – במקורי
const { fontMissing, hasHebrew } = await import('ky/src/doc/fonts.js')
await new Promise(r => setTimeout(r, 800))
await document.fonts.ready
const width = family => {
  const c = document.createElement('canvas').getContext('2d')
  c.font = `40px "${family}", monospace`
  return Math.round(c.measureText('שלום עולם ומלואו').width)
}
const o = {}
const sel = document.querySelector('select.rsel[data-font-picker], select[data-font-picker]')
const listed = sel ? [...sel.options].map(x => x.value) : []
for (const f of ['David', 'FrankRuehl', 'Guttman Rashi']) {
  const like = {
    David: 'David Libre',
    FrankRuehl: 'Frank Ruhl Libre',
    'Guttman Rashi': 'Noto Rashi Hebrew'
  }[f]
  o[f] = fontMissing(f)
    ? { missing: true, listed: listed.includes(f), standIn: width(f) === width(like) }
    : { missing: false, listed: listed.includes(f), original: width(f) !== width(like) }
}
const embedded = [
  'Frank Ruhl Libre',
  'David Libre',
  'Noto Serif Hebrew',
  'Noto Rashi Hebrew',
  'Mekorot',
  'Taamey Frank CLM'
]
o.embeddedListed = embedded.every(f => listed.includes(f))
// הגופנים המוטמעים החדשים נטענים בכתב רגיל ומודגש
const fresh = ['Mekorot', 'Taamey Frank CLM']
await Promise.all(['400', '700'].flatMap(w => fresh.map(f => document.fonts.load(`${w} 20px "${f}"`, 'שלום'))))
o.newLoaded = fresh.map(f =>
  [...document.fonts].filter(x => x.family.replace(/"/g, '') === f && x.status === 'loaded').map(x => x.weight)
)
o.styleTag = !!document.querySelector('style[data-font-stand-in]')
return o
