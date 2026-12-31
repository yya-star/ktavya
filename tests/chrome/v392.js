// גופן ששמו ברשימה אינו שם המשפחה שהדפדפן מכיר (משקל או רוחב כחלק מהשם) מוצג בגופן עצמו ולא בגופן ברירת המחדל.
// "Arial Bold" הוא שם מלא כזה, ונמצא בכל Windows
const { loadByFullName } = await import('ky/src/doc/fonts.js')
const o = {}
const c = document.createElement('canvas').getContext('2d')
const width = font => {
  c.font = font
  return c.measureText('אבגדהוז ABCabcWMi 123').width
}
const rules = () =>
  [...document.querySelectorAll('style[data-font-full-name]')].flatMap(s =>
    [...s.sheet.cssRules].map(r => r.style.getPropertyValue('font-family').replace(/["']/g, ''))
  )
const before = width('40px "Arial Bold", monospace') === width('40px monospace')
await loadByFullName(['Arial Bold', 'Arial', 'No Such Font 392'])
await document.fonts.load('40px "Arial Bold"', 'אa')
o.missingBefore = before
o.found = Math.abs(width('40px "Arial Bold", monospace') - width('bold 40px Arial')) < 0.01
o.rules = rules()
// פעם שנייה – בלי כללים כפולים
await loadByFullName(['Arial Bold'])
o.again = rules().length
return o
