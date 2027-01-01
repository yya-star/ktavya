// @ts-check
// ציור של פקודות GDI על canvas. emf.js ו־wmf.js קוראים את הרשומות, וכאן המצב שלהן (עט, מכחול, גופן, מידות) והציור עצמו
import { IDENTITY, apply, multiply } from './matrix.js'
import { clusters, isRtl } from './gditext.js'
/** @typedef {import('./matrix.js').Matrix} Matrix */
/** @typedef {import('./dib.js').Bitmap} Bitmap */
/** @typedef {[number, number]} Point */
/** @typedef {{ kind: 'pen', style: number, width: number, color: string, geometric?: boolean, cap?: number, join?: number, dashes?: number[] }} Pen */
/** @typedef {{ kind: 'brush', color?: string, hatch?: number, bitmap?: HTMLCanvasElement }} Brush */
/** @typedef {{ kind: 'font', height: number, width: number, angle: number, weight: number, italic: boolean, underline: boolean, strike: boolean, charset: number, face: string }} Font */

/** @param {number} c COLORREF: 0x00bbggrr */
export const color = c => `rgb(${c & 255}, ${(c >> 8) & 255}, ${(c >> 16) & 255})`

/** עצמים מוכנים של Windows, שרשומות בוחרות בלי ליצור @type {Record<number, Pen | Brush | Font>} */
export const STOCK = {
  ...Object.fromEntries(
    ['#fff', '#c0c0c0', '#808080', '#404040', '#000'].map((c, i) => [i, { kind: 'brush', color: c }])
  ),
  5: { kind: 'brush' },
  6: { kind: 'pen', style: 0, width: 0, color: '#fff' },
  7: { kind: 'pen', style: 0, width: 0, color: '#000' },
  8: { kind: 'pen', style: 5, width: 0, color: '#000' }
}
/** @type {Font} */
const PLAIN_FONT = {
  ...{ kind: 'font', height: 16, width: 0, angle: 0, weight: 400 },
  ...{ italic: false, underline: false, strike: false, charset: 1, face: 'Arial' }
}

const start = () => ({
  /** @type {Matrix} */ world: IDENTITY,
  ...{ mode: 1, wx: 0, wy: 0, ww: 1, wh: 1, vx: 0, vy: 0, vw: 1, vh: 1 },
  pen: /** @type {Pen} */ (STOCK[7]),
  brush: /** @type {Brush} */ (STOCK[0]),
  font: PLAIN_FONT,
  ...{ textColor: '#000', back: '#fff', opaque: true, align: 0, rule: /** @type {CanvasFillRule} */ ('evenodd') },
  ...{ rop: 13, miter: 10, x: 0, y: 0, clockwise: false },
  /** @type {{ path: Path2D, rule: CanvasFillRule }[]} */ clips: []
})
/** @typedef {ReturnType<typeof start>} State */

/** הקווים של מכחול מקווקו, במשבצת של 8 על 8 */
const HATCHES = ['M0 4H8', 'M4 0V8', 'M0 0L8 8', 'M8 0L0 8', 'M0 4H8M4 0V8', 'M0 0L8 8M8 0L0 8']
const DASHES = [[], [18, 6], [3, 3], [9, 6, 3, 6], [9, 3, 3, 3, 3, 3]]
const PEN_NULL = 5

/** @param {Bitmap} b */
export function bitmapCanvas({ w, h, data }) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const at = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'))
  at.putImageData(new ImageData(/** @type {any} */ (data), w, h), 0, 0)
  return c
}

export class Gdi {
  /** @param {CanvasRenderingContext2D} ctx @param {Matrix} base מיחידות ההתקן לפיקסלים של ה־canvas
   * @param {{ x: number, y: number }} perMm כמה יחידות התקן במילימטר */
  constructor(ctx, base, perMm) {
    this.ctx = ctx
    this.base = base
    this.perMm = perMm
    this.now = start()
    /** @type {State[]} */
    this.saved = []
    /** @type {Path2D | null} נתיב שנבנה בין BeginPath ל־EndPath */
    this.path = null
    this.building = false
    /** רשומות שציירו משהו, ורשומות ציור שאין להן תמיכה */
    this.drawn = 0
    this.skipped = 0
  }

  save() {
    this.saved.push({ ...this.now, clips: [...this.now.clips] })
  }
  /** @param {number} n שלילי – יחסית לשמירה האחרונה */
  restore(n) {
    const at = n < 0 ? this.saved.length + n : n - 1
    if (!this.saved[at]) return
    this.now = this.saved[at]
    this.saved.length = at
  }

  // ---------- מידות ----------
  /** מיחידות הרשומה ליחידות ההתקן, בלי המטריצה של SetWorldTransform @returns {Matrix} */
  pageMatrix() {
    const { mode, wx, wy, vx, vy } = this.now,
      { x: mx, y: my } = this.perMm
    let { ww, wh, vw, vh } = this.now
    // יחידות קבועות: עשירית מ"מ, מאית מ"מ, מאית אינץ', אלפית אינץ' וטוויפ. הציר עולה כלפי מעלה
    const unit = { 2: 0.1, 3: 0.01, 4: 0.254, 5: 0.0254, 6: 25.4 / 1440 }[mode]
    if (unit) return [unit * mx, 0, 0, -unit * my, vx - wx * unit * mx, vy + wy * unit * my]
    if (mode === 1) ww = wh = vw = vh = 1
    let sx = vw / (ww || 1),
      sy = vh / (wh || 1)
    if (mode === 7) {
      const k = Math.min(Math.abs(sx), Math.abs(sy))
      sx = Math.sign(sx) * k
      sy = Math.sign(sy) * k
    }
    return [sx, 0, 0, sy, vx - wx * sx, vy - wy * sy]
  }
  /** מיחידות הרשומה לפיקסלים של ה־canvas */
  matrix() {
    return multiply(multiply(this.now.world, this.pageMatrix()), this.base)
  }

  // ---------- נתיבים ----------
  /** @param {(add: { move: (x: number, y: number) => void, line: (x: number, y: number) => void, curve: (...p: number[]) => void, close: () => void }) => void} build */
  shape(build) {
    const m = this.matrix(),
      path = new Path2D()
    build({
      move: (x, y) => path.moveTo(...apply(m, x, y)),
      line: (x, y) => path.lineTo(...apply(m, x, y)),
      curve: (a, b, c, d, e, f) =>
        path.bezierCurveTo(
          .../** @type {[...Point, ...Point, ...Point]} */ ([...apply(m, a, b), ...apply(m, c, d), ...apply(m, e, f)])
        ),
      close: () => path.closePath()
    })
    return path
  }
  /** צורה שנבנתה: לתוך הנתיב הפתוח, או ישר לציור @param {Path2D} path @param {boolean} fill @param {boolean} [stroke] */
  put(path, fill, stroke = true) {
    if (this.building && this.path) return this.path.addPath(path)
    if (fill) this.fill(path)
    if (stroke) this.stroke(path)
  }
  /** @param {Point[][]} lines @param {boolean} closed */
  lines(lines, closed) {
    this.put(
      this.shape(to => {
        for (const points of lines) {
          points.forEach(([x, y], i) => (i ? to.line(x, y) : to.move(x, y)))
          if (closed) to.close()
        }
      }),
      closed
    )
  }
  /** המשך מהמקום הנוכחי: קו, קווים או עקומות @param {Point[]} points @param {boolean} [curves] */
  lineTo(points, curves = false) {
    const { x, y } = this.now,
      m = this.matrix(),
      path = this.building && this.path ? this.path : new Path2D()
    if (path !== this.path) path.moveTo(...apply(m, x, y))
    if (curves)
      for (let i = 0; i + 2 < points.length; i += 3)
        path.bezierCurveTo(
          .../** @type {[...Point, ...Point, ...Point]} */ (points.slice(i, i + 3).flatMap(p => apply(m, ...p)))
        )
    else for (const p of points) path.lineTo(...apply(m, ...p))
    const last = points.at(-1)
    if (last) [this.now.x, this.now.y] = last
    if (path !== this.path) this.stroke(path)
  }
  /** @param {number} x @param {number} y */
  moveTo(x, y) {
    this.now.x = x
    this.now.y = y
    if (this.building && this.path) this.path.moveTo(...apply(this.matrix(), x, y))
  }
  /** @param {Point[]} points */
  bezier(points) {
    this.put(
      this.shape(to => {
        to.move(...points[0])
        for (let i = 1; i + 2 < points.length; i += 3) to.curve(...points.slice(i, i + 3).flat())
      }),
      false
    )
  }
  /** מלבן, גם בפינות מעוגלות @param {number[]} box @param {number} [rw] @param {number} [rh] רוחב וגובה של אליפסת הפינה */
  rect([l, t, r, b], rw = 0, rh = 0) {
    const x = Math.min(Math.abs(r - l), Math.abs(rw)) / 2,
      y = Math.min(Math.abs(b - t), Math.abs(rh)) / 2
    if (r < l) [l, r] = [r, l]
    if (b < t) [t, b] = [b, t]
    const k = 0.4477 // 1 פחות 0.5523, הקירוב של רבע עיגול
    return this.shape(to => {
      to.move(l + x, t)
      to.line(r - x, t)
      if (x) to.curve(r - x * k, t, r, t + y * k, r, t + y)
      to.line(r, b - y)
      if (x) to.curve(r, b - y * k, r - x * k, b, r - x, b)
      to.line(l + x, b)
      if (x) to.curve(l + x * k, b, l, b - y * k, l, b - y)
      to.line(l, t + y)
      if (x) to.curve(l, t + y * k, l + x * k, t, l + x, t)
      to.close()
    })
  }
  /** @param {number[]} box */
  ellipse([l, t, r, b]) {
    return this.rect([l, t, r, b], Math.abs(r - l), Math.abs(b - t))
  }
  /** קשת בין שתי קרניים מהמרכז. kind: קשת פתוחה, מיתר, פלח, או המשך מהמקום הנוכחי
   * @param {number[]} box @param {Point} from @param {Point} to @param {'arc' | 'chord' | 'pie' | 'arcTo'} kind */
  arc([l, t, r, b], from, to, kind) {
    const cx = (l + r) / 2,
      cy = (t + b) / 2,
      rx = Math.abs(r - l) / 2 || 1,
      ry = Math.abs(b - t) / 2 || 1
    const angle = ([x, y]) => Math.atan2((y - cy) / ry, (x - cx) / rx)
    const a = angle(from)
    let sweep = angle(to) - a
    // נגד כיוון השעון על המסך, שבו y יורד
    if (this.now.clockwise) while (sweep <= 0) sweep += 2 * Math.PI
    else while (sweep >= 0) sweep -= 2 * Math.PI
    const points = arcPoints(cx, cy, rx, ry, a, sweep)
    if (kind === 'arcTo') {
      this.lineTo([points[0]])
      return this.lineTo(points.slice(1), true)
    }
    this.put(
      this.shape(add => {
        if (kind === 'pie') {
          add.move(cx, cy)
          add.line(...points[0])
        } else add.move(...points[0])
        for (let i = 1; i < points.length; i += 3) add.curve(...points.slice(i, i + 3).flat())
        if (kind !== 'arc') add.close()
      }),
      kind !== 'arc'
    )
  }

  // ---------- ציור ----------
  /** ציור אחד, בתוך אזור החיתוך ובדרך שבה הוא מתערבב עם מה שכבר יש @param {(ctx: CanvasRenderingContext2D) => void} draw */
  paint(
    draw,
    mix = /** @type {Record<number, GlobalCompositeOperation>} */ ({ 7: 'difference', 9: 'multiply' })[this.now.rop]
  ) {
    if (this.now.rop === 11) return
    const { ctx } = this
    this.drawn++
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    for (const { path, rule } of this.now.clips) ctx.clip(path, rule)
    if (mix) ctx.globalCompositeOperation = mix
    draw(ctx)
    ctx.restore()
  }
  /** @param {Path2D} path @param {Brush} [brush] @param {CanvasFillRule} [rule] */
  fill(path, brush = this.now.brush, rule = this.now.rule) {
    const style = this.fillStyle(brush)
    if (!style) return
    this.paint(ctx => {
      if (brush.hatch != null && this.now.opaque) {
        ctx.fillStyle = this.now.back
        ctx.fill(path, rule)
      }
      ctx.fillStyle = style
      ctx.fill(path, rule)
    })
  }
  /** @param {Brush} brush */
  fillStyle(brush) {
    if (brush.hatch == null && !brush.bitmap) return brush.color || null
    let tile = brush.bitmap
    if (!tile) {
      tile = document.createElement('canvas')
      tile.width = tile.height = 8
      const at = /** @type {CanvasRenderingContext2D} */ (tile.getContext('2d'))
      at.strokeStyle = brush.color || '#000'
      at.stroke(new Path2D(HATCHES[brush.hatch || 0]))
    }
    const pattern = this.ctx.createPattern(tile, 'repeat')
    // המשבצת נמדדת בפיקסלים של המסך
    pattern?.setTransform(new DOMMatrix().scale(this.hair()))
    return pattern
  }
  /** עובי של פיקסל אחד במסך, ביחידות ה־canvas */
  hair() {
    return Math.max(1, Math.abs(this.base[0]) * (this.perMm.x / (96 / 25.4)))
  }
  /** @param {Path2D} path */
  stroke(path) {
    const { pen, miter } = this.now,
      style = pen.style & 15
    if (style === PEN_NULL) return
    const [a, b, c, d] = pen.geometric === false ? this.base : this.matrix(),
      width = Math.max(this.hair(), pen.width * Math.sqrt(Math.abs(a * d - b * c)))
    this.paint(ctx => {
      ctx.strokeStyle = pen.color
      ctx.lineWidth = width
      ctx.lineCap = /** @type {CanvasLineCap} */ (['round', 'square', 'butt'][pen.cap || 0])
      ctx.lineJoin = /** @type {CanvasLineJoin} */ (['round', 'bevel', 'miter'][pen.join || 0])
      ctx.miterLimit = miter
      const dashes = pen.dashes || DASHES[style]
      if (dashes?.length) {
        ctx.lineCap = 'butt'
        ctx.setLineDash(dashes.map(n => n * (pen.dashes || pen.width <= 1 ? width / (pen.width || 1) : width / 3)))
      }
      ctx.stroke(path)
    })
  }

  /** צמצום אזור הציור @param {Path2D} path @param {CanvasFillRule} [rule] */
  clip(path, rule = 'nonzero') {
    this.now.clips = [...this.now.clips, { path, rule }]
  }
  /** הכול חוץ מהאזור @param {Path2D} path */
  exclude(path) {
    const all = new Path2D()
    all.rect(-1e5, -1e5, 2e5, 2e5)
    all.addPath(path)
    this.clip(all, 'evenodd')
  }

  // ---------- תמונות ----------
  /**
   * @param {HTMLCanvasElement | ImageBitmap | null} image null – רק צבע, לפי פעולת הסיביות
   * @param {{ to: number[], from?: number[], rop?: number, opacity?: number, along?: Point[] }} at מלבנים של שמאל, למעלה, רוחב וגובה
   */
  picture(image, { to: [x, y, w, h], from, rop = 0xcc0020, opacity = 1, along }) {
    const area = () => this.rect([x, y, x + w, y + h])
    if (rop === 0xaa0029) return // משאיר את מה שיש
    if (rop === 0x42 || rop === 0xff0062)
      return this.fill(area(), { kind: 'brush', color: rop === 0x42 ? '#000' : '#fff' })
    if (rop === 0xf00021) return this.fill(area())
    if (rop === 0x550009)
      return this.paint(ctx => {
        ctx.fillStyle = '#fff'
        ctx.fill(area())
      }, 'difference')
    if (!image) return
    const [sx, sy, sw, sh] = from || [0, 0, image.width, image.height],
      mix = { 0x8800c6: 'multiply', 0xee0086: 'lighter', 0x660046: 'difference' }[rop]
    if (!sw || !sh) return
    // שקיפות ב־Windows נכתבת כמסכה (AND) ואחריה תמונה (OR או XOR): הלבן של המסכה והשחור של התמונה לא מציירים דבר
    const source = rop === 0x8800c6 ? without(image, 255) : mix ? without(image, 0) : image
    const [p, q, r] = along || [
      [x, y],
      [x + w, y],
      [x, y + h]
    ]
    /** @type {Matrix} */
    const place = [q[0] - p[0], q[1] - p[1], r[0] - p[0], r[1] - p[1], p[0], p[1]]
    this.paint(ctx => {
      ctx.globalAlpha = opacity
      ctx.imageSmoothingQuality = 'high'
      // הגדלה של תמונה קטנה בלי לטשטש אותה, כמו ב־Windows
      const m = multiply(place, this.matrix())
      ctx.imageSmoothingEnabled = Math.hypot(m[0], m[1]) < Math.abs(sw) * 4
      ctx.setTransform(...m)
      // רוחב או גובה שלילי במקור הופך את התמונה
      const fx = sw < 0 ? -1 : 1,
        fy = sh < 0 ? -1 : 1
      ctx.scale(fx, fy)
      const l = Math.min(sx, sx + sw),
        t = Math.min(sy, sy + sh)
      ctx.drawImage(source, l, t, Math.abs(sw), Math.abs(sh), fx < 0 ? -1 : 0, fy < 0 ? -1 : 0, 1, 1)
    }, /** @type {GlobalCompositeOperation | undefined} */ (mix))
  }

  // ---------- טקסט ----------
  /**
   * @param {string} text @param {number} x @param {number} y
   * @param {{ dx?: number[] | null, box?: number[] | null, opaque?: boolean, clipped?: boolean, rtl?: boolean, visual?: boolean }} [how]
   * visual – התווים כבר מסודרים משמאל לימין כמו שהם נראים
   */
  text(text, x, y, { dx, box, opaque, clipped, rtl, visual } = {}) {
    const { font, align, textColor, back } = this.now,
      follow = !!(align & 1)
    if (follow) ({ x, y } = this.now)
    if (box && opaque) this.fill(this.rect(box), { kind: 'brush', color: back })
    if (!text) return
    const m = this.matrix(),
      [ox, oy] = apply(m, x, y),
      kx = Math.hypot(m[0], m[1]),
      ky = Math.hypot(m[2], m[3])
    // גובה שלילי הוא גובה האות; חיובי הוא גובה השורה, וכולל את הרווח שמעליה
    const size = (font.height < 0 ? -font.height : font.height / 1.15 || 12) * ky,
      // הטקסט נשאר ישר גם כשהציר עולה כלפי מעלה או כשהתמונה הפוכה
      turn = (-font.angle * Math.PI) / 1800 + Math.atan2(m[1], Math.abs(m[0])),
      total = dx?.length ? dx.reduce((a, b) => a + b, 0) * kx : 0
    const saved = this.now.clips
    if (clipped && box) this.clip(this.rect(box))
    this.paint(ctx => {
      const family = `"${font.face.replace(/["\\]/g, '')}", "Times New Roman", serif`
      ctx.font = `${font.italic ? 'italic ' : ''}${Math.min(900, Math.max(100, font.weight || 400))} ${size}px ${family}`
      ctx.direction = rtl || isRtl(text) ? 'rtl' : 'ltr'
      const measured = ctx.measureText(text),
        width = total || measured.width * (font.width ? (font.width * kx) / (ctx.measureText('x').width || 1) : 1),
        up = measured.fontBoundingBoxAscent,
        down = measured.fontBoundingBoxDescent,
        left = (align & 6) === 6 ? -width / 2 : (align & 6) === 2 ? -width : 0,
        base = (align & 24) === 24 ? 0 : align & 8 ? -down : up
      ctx.translate(ox, oy)
      ctx.rotate(turn)
      if (!box && this.now.opaque) {
        ctx.fillStyle = back
        ctx.fillRect(left, base - up, width, up + down)
      }
      ctx.fillStyle = textColor
      ctx.textAlign = 'left'
      if (dx?.length && (visual || !isRtl(text))) {
        let at = left,
          i = 0
        for (const c of clusters(text)) {
          ctx.fillText(c.text, at, base)
          for (let k = 0; k < c.len; k++) at += (dx[i++] || 0) * kx
        }
      } else {
        // בעברית הרווחים של הרשומה הם לפי סדר הקריאה. השורה נכתבת שלמה, ברוחב שלהם
        ctx.save()
        ctx.translate(left, base)
        ctx.scale(width / (measured.width || 1), 1)
        ctx.fillText(text, 0, 0)
        ctx.restore()
      }
      for (const [on, shift] of /** @type {[boolean, number][]} */ ([
        [font.underline, size * 0.12],
        [font.strike, -size * 0.28]
      ]))
        if (on) ctx.fillRect(left, base + shift, width, Math.max(1, size * 0.06))
      if (follow) this.now.x += width / (kx || 1)
    })
    this.now.clips = saved
  }
}

/** עותק של תמונה שבו צבע אחד שקוף: 255 – לבן, 0 – שחור @param {HTMLCanvasElement | ImageBitmap} image @param {number} value */
function without(image, value) {
  const c = document.createElement('canvas')
  c.width = image.width
  c.height = image.height
  const at = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }))
  at.drawImage(image, 0, 0)
  const got = at.getImageData(0, 0, c.width, c.height),
    d = got.data
  for (let i = 0; i < d.length; i += 4) if (d[i] === value && d[i + 1] === value && d[i + 2] === value) d[i + 3] = 0
  at.putImageData(got, 0, 0)
  return c
}

/** קשת של אליפסה כעקומות: נקודת ההתחלה, ואחריה שלוש לכל עקומה
 * @param {number} cx @param {number} cy @param {number} rx @param {number} ry @param {number} from @param {number} sweep @returns {Point[]} */
export function arcPoints(cx, cy, rx, ry, from, sweep) {
  const parts = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2))),
    step = sweep / parts,
    k = (4 / 3) * Math.tan(step / 4)
  /** @type {Point[]} */
  const out = [[cx + rx * Math.cos(from), cy + ry * Math.sin(from)]]
  for (let i = 0; i < parts; i++) {
    const a = from + i * step,
      b = a + step
    out.push(
      [cx + rx * (Math.cos(a) - k * Math.sin(a)), cy + ry * (Math.sin(a) + k * Math.cos(a))],
      [cx + rx * (Math.cos(b) + k * Math.sin(b)), cy + ry * (Math.sin(b) - k * Math.cos(b))],
      [cx + rx * Math.cos(b), cy + ry * Math.sin(b)]
    )
  }
  return out
}
