// @ts-check
// תמונה בחיבור: צורת התצוגה המשותפת לעורך, לעמודים ולייצוא HTML,
// וקריאת קובץ תמונה (הקטנה של תמונה גדולה מאוד, ומידות טבעיות לחיתוך).
import { cleanCap } from '../doc/captions.js'
import { placedAttrs, placeLook } from '../doc/placelook.js'
import { cleanPicture, describe, hasLook, pictureBox, usedLook } from './picturefx.js'

export const IMAGE_DEFAULTS = {
  width: 60,
  align: 'center',
  caption: '',
  cropT: 0,
  cropR: 0,
  cropB: 0,
  cropL: 0,
  natW: null,
  natH: null,
  wrap: 'none',
  anchor: 'para'
}
const MAX_SIDE = 3000
const SIZE_DATA = ['cropT', 'cropR', 'cropB', 'cropL', 'natW', 'natH']

export class ImageFigure {
  // מידות טבעיות של תמונות שנטענו לעימוד (לתמונות ישנות בלי natW/natH)
  static sizes = new Map()
  static sizeOf(a) {
    return a.natW && a.natH ? [a.natW, a.natH] : ImageFigure.sizes.get(a.src) || []
  }
  static hasCrop(a) {
    const [w, h] = ImageFigure.sizeOf(a)
    return !!(w && h && (a.cropT || a.cropR || a.cropB || a.cropL))
  }
  /** רוחב חלקי גובה של החלק שנשאר אחרי החיתוך (בלי מתיחה וסיבוב) */
  static ratio(a) {
    const [w, h] = ImageFigure.sizeOf(a)
    if (!w || !h) return null
    return (w * (100 - (+a.cropL || 0) - (+a.cropR || 0))) / (h * (100 - (+a.cropT || 0) - (+a.cropB || 0)))
  }

  /** החיתוך והמידות הטבעיות כמאפייני data, ובחזרה */
  static sizeData(a) {
    const out = {}
    for (const k of SIZE_DATA) if (a[k]) out['data-' + k.toLowerCase()] = String(a[k])
    return out
  }
  static parseSize(dom) {
    const n = k => +dom.getAttribute('data-' + k.toLowerCase()) || 0
    return Object.fromEntries(SIZE_DATA.map(k => [k, n(k) || (k.startsWith('nat') ? null : 0)]))
  }

  // DOMOutputSpec של ProseMirror
  static spec(own) {
    const a = placedAttrs(own),
      look = usedLook(a),
      placed = placeLook(a.place, true)
    const cls = ['img', 'al-' + (a.align || 'center')]
    if (a.wrap === 'around') cls.push('wrap')
    if (a.anchor === 'top' || a.anchor === 'bottom') cls.push('anc-' + a.anchor)
    const w = Math.max(5, Math.min(100, +a.width || 60))
    const attrs = {
      'data-bid': a.id || undefined,
      class: cls.join(' ') + placed.cls,
      style: 'width:' + w + '%' + placed.style
    }
    Object.assign(attrs, ImageFigure.sizeData(a))
    // הגלישה שבמאפיינים, ולא זו שנקבעה ב־Word: לפיהם התמונה נקראת בחזרה מהדף
    if (own.wrap && own.wrap !== 'none') attrs['data-wrap'] = own.wrap
    if (own.anchor && own.anchor !== 'para') attrs['data-anchor'] = own.anchor
    const alt = a.alt || describe(a)
    if (look) attrs['data-pic'] = JSON.stringify(look)
    if (look?.gap != null && a.wrap === 'around')
      attrs.style += `;margin:.15em ${a.align === 'left' ? look.gap : 0}mm ${look.gap}mm ${a.align === 'left' ? 0 : look.gap}mm`
    // יחס הממדים ידוע מראש, כדי שגובה התמונה יהיה נכון כבר במדידה הראשונה (בלי לחכות לפענוח התמונה)
    const ratio = ImageFigure.ratio(a)
    let box
    if (ratio && hasLook(a)) {
      const made = pictureBox(a, w, ratio, style => [
        'img',
        { src: a.src, alt, style: ImageFigure.cropStyle(a) + (style && ';' + style), draggable: 'false' }
      ])
      attrs['data-w'] = String(w)
      attrs.style = attrs.style.replace(
        /^width:[^;]+/,
        'width:' + made.width + (made.inset ? ';display:flow-root' : '')
      )
      box = made.box
    } else if (ImageFigure.hasCrop(a)) {
      box = [
        'div',
        { class: 'imgbox crop', style: 'aspect-ratio:' + ratio.toFixed(5) },
        ['img', { src: a.src, alt, style: ImageFigure.cropStyle(a), draggable: 'false' }]
      ]
    } else {
      box = [
        'div',
        { class: 'imgbox', style: ratio ? 'aspect-ratio:' + ratio.toFixed(5) : null },
        ['img', { src: a.src, alt, draggable: 'false' }]
      ]
    }
    if (!a.caption) return ['figure', attrs, box]
    if (!a.cap) return ['figure', attrs, box, ['figcaption', {}, a.caption]]
    const caption = ['figcaption', { class: 'doc-font' }, a.caption]
    attrs['data-cap'] = JSON.stringify(a.cap)
    if (!a.cap.above) return ['figure', attrs, box, caption]
    attrs.class += ' cap-above'
    return ['figure', attrs, caption, box]
  }

  // התמונה המלאה, מוזזת ומוגדלת כך שרק החלק שלא נחתך נמצא בתיבה
  static cropStyle(a) {
    const l = +a.cropL || 0,
      t = +a.cropT || 0,
      kw = 100 - l - (+a.cropR || 0),
      kh = 100 - t - (+a.cropB || 0)
    return `position:absolute;max-width:none;width:${(1e4 / kw).toFixed(4)}%;height:${(1e4 / kh).toFixed(4)}%;left:${((-l * 100) / kw).toFixed(4)}%;top:${((-t * 100) / kh).toFixed(4)}%`
  }

  static parse(d) {
    const img = d.tagName === 'IMG' ? d : d.querySelector('img')
    if (!img) return false
    const fig = d.tagName === 'FIGURE' ? d : null
    const out = { src: img.getAttribute('src') }
    if (fig) {
      Object.assign(out, ImageFigure.parseSize(fig))
      out.wrap = fig.getAttribute('data-wrap') || 'none'
      out.anchor = fig.getAttribute('data-anchor') || 'para'
      const al = [...fig.classList].find(c => c.startsWith('al-'))
      if (al) out.align = al.slice(3)
      const w = parseFloat(fig.getAttribute('data-w') || fig.style.width)
      if (w) out.width = w
      out.caption = fig.querySelector('figcaption')?.textContent || ''
      try {
        out.cap = cleanCap(JSON.parse(fig.getAttribute('data-cap') || 'null'))
      } catch {}
      try {
        Object.assign(out, cleanPicture(JSON.parse(fig.getAttribute('data-pic') || '{}')))
      } catch {}
    } else {
      const w = parseFloat(img.style.width)
      if (w && /%$/.test(img.style.width)) out.width = w
      out.alt = img.getAttribute('alt') || ''
    }
    return out
  }

  // מידות טבעיות של תמונה
  static natSize(src) {
    return new Promise(res => {
      const i = new Image()
      i.onload = () => {
        ImageFigure.sizes.set(src, [i.naturalWidth, i.naturalHeight])
        res([i.naturalWidth, i.naturalHeight])
      }
      i.onerror = () => res([null, null])
      i.src = src
    })
  }

  // קובץ → מאפייני תמונה. תמונה גדולה מ־3000 פיקסלים בצלע מוקטנת (מספיק לדפוס ברוחב עמוד)
  static async fromFile(file, most = MAX_SIDE) {
    const src = await new Promise((res, rej) => {
      const r = new FileReader()
      r.onload = () => res(r.result)
      r.onerror = rej
      r.readAsDataURL(file)
    })
    return ImageFigure.fromSrc(src, most)
  }
  static async fromSrc(src, most = MAX_SIDE) {
    let [w, h] = await ImageFigure.natSize(src)
    // WebP, BMP ו־SVG הופכים ל־PNG (כדי שיעברו גם ל־Word); תמונה גדולה מאוד מוקטנת
    const odd = !/^data:image\/(png|jpe?g|gif)/.test(src)
    if (w && h && (odd || (Math.max(w, h) > most && !/^data:image\/gif/.test(src)))) {
      const k = Math.min(1, most / Math.max(w, h)),
        c = document.createElement('canvas')
      c.width = Math.round(w * k)
      c.height = Math.round(h * k)
      const i = new Image()
      i.src = src
      await i.decode()
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height)
      src = odd || /^data:image\/png/.test(src) ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9)
      w = c.width
      h = c.height
    }
    return { src, natW: w, natH: h }
  }

  static isImageFile(f) {
    return f && /^image\/(png|jpe?g|gif|webp|bmp|svg\+xml)$/.test(f.type)
  }
}
