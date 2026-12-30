// @ts-check
// מאובייקט לתמונה: ציור ה־SVG כולו, עם הגופן המוטמע, כמחרוזת data: שנשמרת ב־src של צומת התמונה.
import { cleanObject } from './model.js'
import { drawShape, neededHeight } from './drawshape.js'
import { drawArt } from './drawart.js'
import { chartText, drawChart } from './drawchart.js'
import { PT, family, fontCss, round } from './typeset.js'

const PX = 96 / 25.4

const base64 = s => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/**
 * @param {any} input @returns {Promise<{ src: string, natW: number, natH: number, shape: any }>}
 * shape חוזר אחרי בדיקה, עם המידות שנקבעו מהתוכן (כתב מעוצב, תיבה שגדלה עם הטקסט)
 */
export async function renderObject(input) {
  const s = cleanObject(input),
    text = s.kind === 'chart' ? chartText(s) : s.text,
    fonts =
      (await fontCss(s, text)) + (s.kind === 'chart' && s.title ? await fontCss({ ...s, bold: true }, s.title) : '')
  if (s.grow) s.h = Math.max(s.kind === 'text' ? 5 : 2, round(neededHeight(s)) || s.h)
  let w = Math.round(s.w * PX),
    h = Math.round(s.h * PX),
    body
  if (s.kind === 'art') {
    const art = drawArt(s)
    w = Math.ceil(art.w)
    h = Math.ceil(art.h)
    body = art.body
    Object.assign(s, { w: round(w / PX), h: round(h / PX) })
  } else body = s.kind === 'chart' ? drawChart(s, w, h) : drawShape(s, w, h)
  const look = `font-family="${family(s.font)}" font-size="${round(s.size * PT)}" fill="${s.color}"${s.bold ? ' font-weight="700"' : ''}${s.italic ? ' font-style="italic"' : ''}`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${fonts ? `<style>${fonts}</style>` : ''}<g ${look}>${body}</g></svg>`
  return { src: 'data:image/svg+xml;base64,' + base64(svg), natW: w, natH: h, shape: s }
}
