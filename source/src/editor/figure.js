// @ts-check
// תמונה בחיבור: צורת התצוגה המשותפת לעורך, לעמודים ולייצוא HTML,
// וקריאת קובץ תמונה (הקטנה של תמונה גדולה מאוד, ומידות טבעיות לחיתוך).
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

export class ImageFigure {
  // מידות טבעיות של תמונות שנטענו לעימוד (לתמונות ישנות בלי natW/natH)
  static sizes = new Map()
  static hasCrop(a) {
    const [w, h] = a.natW && a.natH ? [a.natW, a.natH] : ImageFigure.sizes.get(a.src) || []
    return !!(w && h && (a.cropT || a.cropR || a.cropB || a.cropL))
  }

  // DOMOutputSpec של ProseMirror
  static spec(a) {
    const cls = ['img', 'al-' + (a.align || 'center')]
    if (a.wrap === 'around') cls.push('wrap')
    if (a.anchor === 'top' || a.anchor === 'bottom') cls.push('anc-' + a.anchor)
    const w = Math.max(5, Math.min(100, +a.width || 60))
    const attrs = { 'data-bid': a.id || undefined, class: cls.join(' '), style: 'width:' + w + '%' }
    for (const k of ['cropT', 'cropR', 'cropB', 'cropL']) if (a[k]) attrs['data-' + k.toLowerCase()] = String(a[k])
    if (a.natW) attrs['data-natw'] = String(a.natW)
    if (a.natH) attrs['data-nath'] = String(a.natH)
    if (a.wrap && a.wrap !== 'none') attrs['data-wrap'] = a.wrap
    if (a.anchor && a.anchor !== 'para') attrs['data-anchor'] = a.anchor
    let box
    if (ImageFigure.hasCrop(a)) {
      const l = +a.cropL || 0,
        r = +a.cropR || 0,
        t = +a.cropT || 0,
        b = +a.cropB || 0
      const kw = 100 - l - r,
        kh = 100 - t - b
      const [nw, nh] = a.natW && a.natH ? [a.natW, a.natH] : ImageFigure.sizes.get(a.src)
      const ratio = (nw * kw) / (nh * kh)
      const img = `position:absolute;max-width:none;width:${(1e4 / kw).toFixed(4)}%;height:${(1e4 / kh).toFixed(4)}%;left:${((-l * 100) / kw).toFixed(4)}%;top:${((-t * 100) / kh).toFixed(4)}%`
      box = [
        'div',
        { class: 'imgbox crop', style: 'aspect-ratio:' + ratio.toFixed(5) },
        ['img', { src: a.src, alt: a.caption || '', style: img, draggable: 'false' }]
      ]
    } else {
      // יחס הממדים ידוע מראש, כדי שגובה התמונה יהיה נכון כבר במדידה הראשונה (בלי לחכות לפענוח התמונה)
      const [w, h] = a.natW && a.natH ? [a.natW, a.natH] : ImageFigure.sizes.get(a.src) || []
      box = [
        'div',
        { class: 'imgbox', style: w && h ? 'aspect-ratio:' + (w / h).toFixed(5) : null },
        ['img', { src: a.src, alt: a.caption || '', draggable: 'false' }]
      ]
    }
    return a.caption ? ['figure', attrs, box, ['figcaption', {}, a.caption]] : ['figure', attrs, box]
  }

  static parse(d) {
    const img = d.tagName === 'IMG' ? d : d.querySelector('img')
    if (!img) return false
    const fig = d.tagName === 'FIGURE' ? d : null
    const out = { src: img.getAttribute('src') }
    if (fig) {
      const n = k => {
        const v = fig.getAttribute('data-' + k)
        return v == null ? undefined : +v
      }
      out.cropT = n('cropt') || 0
      out.cropR = n('cropr') || 0
      out.cropB = n('cropb') || 0
      out.cropL = n('cropl') || 0
      out.natW = n('natw') || null
      out.natH = n('nath') || null
      out.wrap = fig.getAttribute('data-wrap') || 'none'
      out.anchor = fig.getAttribute('data-anchor') || 'para'
      const al = [...fig.classList].find(c => c.startsWith('al-'))
      if (al) out.align = al.slice(3)
      const w = parseFloat(fig.style.width)
      if (w) out.width = w
      out.caption = fig.querySelector('figcaption')?.textContent || ''
    } else {
      const w = parseFloat(img.style.width)
      if (w && /%$/.test(img.style.width)) out.width = w
    }
    return out
  }

  // מידות טבעיות של תמונה
  static natSize(src) {
    return new Promise(res => {
      const i = new Image()
      i.onload = () => res([i.naturalWidth, i.naturalHeight])
      i.onerror = () => res([null, null])
      i.src = src
    })
  }

  // קובץ → מאפייני תמונה. תמונה גדולה מ־3000 פיקסלים בצלע מוקטנת (מספיק לדפוס ברוחב עמוד)
  static async fromFile(file) {
    const src = await new Promise((res, rej) => {
      const r = new FileReader()
      r.onload = () => res(r.result)
      r.onerror = rej
      r.readAsDataURL(file)
    })
    return ImageFigure.fromSrc(src)
  }
  static async fromSrc(src) {
    let [w, h] = await ImageFigure.natSize(src)
    // WebP, BMP ו־SVG הופכים ל־PNG (כדי שיעברו גם ל־Word); תמונה גדולה מאוד מוקטנת
    const odd = !/^data:image\/(png|jpe?g|gif)/.test(src)
    if (w && h && (odd || (Math.max(w, h) > MAX_SIDE && !/^data:image\/gif/.test(src)))) {
      const k = Math.min(1, MAX_SIDE / Math.max(w, h)),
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
