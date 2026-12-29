// ספירת שורות בגובה שורה 'normal' – לפי גודל הגופן ולא 16px. שורה אחת בגופן גדול עם ציון מוגבה = שורה אחת.
const { countLines } = await import('ky/src/layout/flow/stream.js')
const box = document.createElement('div')
box.style.cssText = 'position:absolute;top:0;right:0;width:900px;direction:rtl'
document.body.append(box)
const make = (html, css) => {
  const f = document.createElement('div')
  const p = document.createElement('p')
  p.style.cssText = css
  p.innerHTML = html
  f.append(p)
  box.append(f)
  return f
}
const o = {}
o.oneBigSup = countLines(
  make(
    'אבג דהו<sup style="font-size:60%;vertical-align:super">א</sup> זחט',
    'font-size:40px;line-height:normal;margin:0'
  )
)
o.twoLines = countLines(make('אבג דהו<br>זחט יכל', 'font-size:40px;line-height:normal;margin:0'))
o.fixed = countLines(make('אבג<br>דהו<br>זחט', 'font-size:16px;line-height:20px;margin:0'))
box.remove()
return o
