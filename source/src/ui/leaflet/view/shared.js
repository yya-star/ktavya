// עזרים משותפים לחלון העלון. הועברו כמות שהם מ־leafview.js
import { MM, newId } from '../../../util.js'
import { schema } from '../../../doc/schema.js'
import { storyRanges, chainOf } from '../../../leaflet/model.js'

// closeHistory של prosemirror-history (המפתח שלו: 'closeHistory$'); הפונקציה עצמה לא נכללת בחבילה
export const closeHistory = tr => tr.setMeta('closeHistory$', true)
export const px = mm => mm * MM
export const ASSETS = '__assets'

// ---------- עזרים ----------
export const round = v => Math.round(v * 10) / 10
export const type0 = f => f.type === 'shape' && f.shape === 'line'

export function renumber(meta, story) {
  if (story)
    chainOf(meta, story).forEach((x, k) => {
      x.seq = k
    })
}

export function insertStory(tr, id, name) {
  tr.insert(tr.doc.content.size, [
    schema.nodes.page_break.create({ id: newId(), story: id, name }),
    schema.nodes.paragraph.create({ id: newId() })
  ])
}

// מספר המילים בסיפור (לאזהרת מחיקה)
export function storyWords(doc, r) {
  const t = doc.textBetween(r.from, r.to, ' ', ' ').trim()
  return t ? t.split(/\s+/).length : 0
}

// תמונה שאף מסגרת כבר לא משתמשת בה יוצאת מהקובץ (בתוך אותה עסקה – הביטול מחזיר אותה)
export function pruneAssets(tr, L) {
  const r = storyRanges(tr.doc).get(ASSETS)
  if (!r) return
  const used = new Set(L.frames.map(f => f.img).filter(Boolean)),
    del = []
  tr.doc.nodesBetween(r.from, r.to, (n, pos) => {
    if (n.type.name === 'image') {
      if (!used.has(n.attrs.id)) del.push([pos, pos + n.nodeSize])
      return false
    }
  })
  for (const [a, b] of del.reverse()) tr.delete(a, b)
}

export function addAsset(tr, id, src) {
  let r = storyRanges(tr.doc).get(ASSETS)
  if (!r) {
    tr.insert(tr.doc.content.size, schema.nodes.page_break.create({ id: newId(), story: ASSETS, name: 'תמונות העלון' }))
    r = storyRanges(tr.doc).get(ASSETS)
  }
  tr.insert(r.to, schema.nodes.image.create({ id, src }))
}

export function shapeSVG(f) {
  const w = px(f.w),
    h = Math.max(1, px(f.h)),
    sw = ((f.strokeW ?? 0.6) * 96) / 72,
    ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', '100%')
  svg.setAttribute('height', '100%')
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
  svg.setAttribute('preserveAspectRatio', 'none')
  let s
  if (f.shape === 'ellipse') {
    s = document.createElementNS(ns, 'ellipse')
    Object.entries({ cx: w / 2, cy: h / 2, rx: Math.max(0, w / 2 - sw / 2), ry: Math.max(0, h / 2 - sw / 2) }).forEach(
      ([k, v]) => s.setAttribute(k, v)
    )
  } else if (f.shape === 'line') {
    s = document.createElementNS(ns, 'line')
    Object.entries({ x1: 0, y1: h / 2, x2: w, y2: h / 2 }).forEach(([k, v]) => s.setAttribute(k, v))
    svg.style.overflow = 'visible'
  } else {
    s = document.createElementNS(ns, 'rect')
    Object.entries({
      x: sw / 2,
      y: sw / 2,
      width: Math.max(0, w - sw),
      height: Math.max(0, h - sw),
      rx: f.shape === 'roundrect' ? Math.min(w, h) * 0.08 : 0
    }).forEach(([k, v]) => s.setAttribute(k, v))
  }
  s.setAttribute('fill', f.shape === 'line' ? 'none' : f.fill || 'transparent')
  s.setAttribute('stroke', f.stroke || 'transparent')
  s.setAttribute('stroke-width', String(sw))
  svg.append(s)
  return svg
}

// תמונה גדולה מוקטנת ל־2000 פיקסלים לכל היותר (כדי שהקובץ לא יתנפח)
export async function shrinkImage(file) {
  const url = await new Promise(r => {
    const fr = new FileReader()
    fr.onload = () => r(fr.result)
    fr.readAsDataURL(file)
  })
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = url
    })
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight))
    if (k >= 1 && file.size < 1.5e6) return url
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k)
    c.height = Math.round(img.naturalHeight * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return /png|gif|webp/.test(file.type) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.88)
  } catch (e) {
    return url
  }
}
