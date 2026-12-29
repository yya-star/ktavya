const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const css = fs.readFileSync(path.join(__dirname, '../../source/src/styles/28-visual-surfaces.css'), 'utf8')
const luminance = hex => [0.2126, 0.7152, 0.0722].reduce((acc, weight, i) => {
  let value = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
  return acc + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
}, 0)
const ratio = (a, b) => {
  const [lo, hi] = [luminance(a), luminance(b)].sort((a, b) => a - b)
  return (hi + 0.05) / (lo + 0.05)
}
const get = selector => Object.fromEntries([...css.slice(css.indexOf(selector) + selector.length).split('}')[0].matchAll(/--v-([\w-]+):\s*(#[\da-f]{3,6});/gi)].map(([, k, v]) => [k, v.length === 4 ? '#' + [...v.slice(1)].map(c => c + c).join('') : v]))
const base = get('body.visual-surfaces {')
const palettes = [
  ['light', base],
  ['sepia/classic', { ...base, ...get('body.visual-surfaces.theme-sepia {') }],
  ['dark', { ...base, ...get('body.visual-surfaces.theme-dark {') }]
]
for (const [name, t] of palettes) {
  for (const field of ['surface', 'raised', 'hover', 'selected']) {
    for (const fg of ['ink', 'muted', 'accent']) {
      assert(ratio(t[fg], t[field]) >= 4.5, name + ' ' + fg + ' on ' + field + ' = ' + ratio(t[fg], t[field]))
    }
  }
  for (const field of ['surface', 'raised']) {
    assert(ratio(t['control-line'], t[field]) >= 3, name + ' control against ' + field)
  }
  for (const field of ['action', 'action-hover']) assert(ratio(t['on-action'], t[field]) >= 4.5)
  console.log(name + ' palette: text, fields, selection, primary action contrast passed')
}
// Intentional named pairs only: computed styles still require browser validation.
assert(!/body\.visual-surfaces\s*\{[^}]*--paper\s*:/.test(css))
assert(css.includes('@media screen'))
