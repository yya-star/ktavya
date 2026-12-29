// מאפייני תמונה וחיתוך
import { DOMSerializer } from 'prosemirror-model'
import { el } from '../util.js'
import { dialog, toast } from './dom.js'
import { docState } from '../ctx/doc.js'
import { ImageFigure } from '../editor/figure.js'
import { ImageView } from '../editor/imageview.js'

const SIDES = [
  ['cropT', 'למעלה'],
  ['cropB', 'למטה'],
  ['cropR', 'מימין'],
  ['cropL', 'משמאל']
]

function currentImage(view, pos, tab) {
  if (
    tab !== docState.tab ||
    view.isDestroyed ||
    !Number.isInteger(pos) ||
    pos < 0 ||
    pos >= view.state.doc.content.size
  )
    return null
  return view.state.doc.nodeAt(pos)
}
function targetChanged() {
  toast('התמונה או החיבור השתנו. פתחו מחדש את מאפייני התמונה.')
}

export class ImageDialog {
  static async open(view, pos, focus = null) {
    const tab = docState.tab
    const node = currentImage(view, pos, tab)
    if (!node || node.type.name !== 'image') return
    const a = { ...node.attrs }
    if (!a.natW || !a.natH) {
      const [w, h] = await ImageFigure.natSize(a.src)
      a.natW = w
      a.natH = h
    }
    if (currentImage(view, pos, tab) !== node) return targetChanged()
    new ImageDialog(view, pos, a, focus)
  }

  constructor(view, pos, a, focus) {
    this.view = view
    this.pos = pos
    this.a = a
    this.tab = docState.tab
    this.original = currentImage(view, pos, this.tab)
    this.replacing = false
    const row = (label, ...x) => el('label', { class: 'imgd-row' }, el('span', {}, label), ...x)
    const sel = (key, opts) => {
      const s = el('select', { class: 'inp' })
      for (const [v, n] of opts) s.append(el('option', { value: v }, n))
      s.value = a[key]
      s.onchange = () => {
        a[key] = s.value
        this.preview()
      }
      return s
    }
    const width = el('input', { type: 'range', min: 5, max: 100, step: 0.5, value: a.width })
    const widthN = el('input', {
      type: 'number',
      class: 'inp',
      min: 5,
      max: 100,
      step: 0.5,
      value: a.width,
      style: { width: '70px' }
    })
    width.oninput = () => {
      a.width = +width.value
      widthN.value = width.value
      this.preview()
    }
    widthN.oninput = () => {
      a.width = Math.max(5, Math.min(100, +widthN.value || 60))
      width.value = a.width
      this.preview()
    }
    const cap = el('input', {
      type: 'text',
      class: 'inp',
      value: a.caption || '',
      style: { width: '100%' },
      placeholder: 'למשל: מפת ארץ ישראל'
    })
    cap.oninput = () => {
      a.caption = cap.value
      this.preview()
    }
    this.crop = el('div', { class: 'imgd-crop' })
    this.cropInputs = {}
    const cropRow = el('div', { class: 'imgd-cropn' })
    for (const [k, n] of SIDES) {
      const i = el('input', {
        type: 'number',
        class: 'inp',
        min: 0,
        max: 90,
        step: 0.5,
        value: a[k] || 0,
        style: { width: '64px' }
      })
      i.oninput = () => {
        a[k] = Math.max(0, Math.min(90, +i.value || 0))
        this.fixCrop(k)
        this.drawCrop()
        this.preview()
      }
      this.cropInputs[k] = i
      cropRow.append(el('label', {}, n + ' ', i, '%'))
    }
    this.out = el('div', { class: 'imgd-prev ky-doc' })
    const body = el(
      'div',
      { class: 'imgd' },
      el(
        'div',
        { class: 'imgd-side' },
        row('רוחב (אחוז מרוחב הטקסט)', width, widthN),
        row(
          'יישור',
          sel('align', [
            ['right', 'ימין'],
            ['center', 'מרכז'],
            ['left', 'שמאל']
          ])
        ),
        row(
          'עטיפת טקסט',
          sel('wrap', [
            ['none', 'בלי (התמונה בשורה משלה)'],
            ['around', 'הטקסט שאחריה זורם לצידה']
          ])
        ),
        row(
          'עיגון',
          sel('anchor', [
            ['para', 'עם הפסקה (זורמת עם הטקסט)'],
            ['top', 'בראש העמוד'],
            ['bottom', 'בתחתית העמוד']
          ])
        ),
        el(
          'div',
          { class: 'hint' },
          'עיגון לראש או לתחתית העמוד פועל בתבנית הרגילה ובמשנה ברורה. אם אין מקום בעמוד, התמונה עוברת לראש העמוד הבא והטקסט ממשיך.'
        ),
        row('כיתוב'),
        cap,
        el('h4', {}, 'חיתוך'),
        el('div', { class: 'hint' }, 'גוררים את קצוות המסגרת, או כותבים כמה אחוזים לחתוך מכל צד.'),
        this.crop,
        cropRow,
        el(
          'div',
          { style: { display: 'flex', gap: '6px', marginTop: '6px' } },
          el(
            'button',
            {
              class: 'btn',
              onclick: () => {
                for (const [k] of SIDES) {
                  a[k] = 0
                  this.cropInputs[k].value = 0
                }
                this.drawCrop()
                this.preview()
              }
            },
            'ביטול החיתוך'
          ),
          el('button', { class: 'btn', onclick: () => this.replace() }, 'החלפת התמונה…')
        )
      ),
      el('div', { class: 'imgd-main' }, el('div', { class: 'hint' }, 'תצוגה מקדימה'), this.out)
    )
    this.dlg = dialog({
      title: 'מאפייני תמונה',
      size: 'wide',
      body,
      buttons: [{ label: 'אישור', cls: 'pri', click: () => this.apply() }, { label: 'ביטול' }]
    })
    this.buildCrop()
    this.preview()
    if (focus === 'crop') setTimeout(() => this.crop.scrollIntoView({ block: 'center' }), 50)
  }

  fixCrop(k) {
    const a = this.a,
      pair = { cropT: 'cropB', cropB: 'cropT', cropR: 'cropL', cropL: 'cropR' }[k]
    if (a[k] + a[pair] > 90) {
      a[k] = 90 - a[pair]
      this.cropInputs[k].value = a[k]
    }
  }

  // מסגרת חיתוך על התמונה המלאה, עם קצוות נגררים
  buildCrop() {
    const a = this.a
    const img = el('img', { src: a.src, draggable: 'false' })
    this.rect = el('div', { class: 'crop-rect' })
    for (const [k] of SIDES) {
      const h = el('span', { class: 'crop-h crop-' + k })
      h.addEventListener('pointerdown', e => {
        e.preventDefault()
        const box = img.getBoundingClientRect()
        const move = ev => {
          let v
          if (k === 'cropT') v = ((ev.clientY - box.top) / box.height) * 100
          else if (k === 'cropB') v = ((box.bottom - ev.clientY) / box.height) * 100
          else if (k === 'cropL') v = ((ev.clientX - box.left) / box.width) * 100
          else v = ((box.right - ev.clientX) / box.width) * 100
          a[k] = Math.max(0, Math.min(90, Math.round(v * 2) / 2))
          this.fixCrop(k)
          this.cropInputs[k].value = a[k]
          this.drawCrop()
          this.preview()
        }
        const up = () => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
      })
      this.rect.append(h)
    }
    this.crop.replaceChildren(img, this.rect)
    this.drawCrop()
  }
  drawCrop() {
    const a = this.a
    Object.assign(this.rect.style, {
      top: a.cropT + '%',
      bottom: a.cropB + '%',
      right: a.cropR + '%',
      left: a.cropL + '%'
    })
  }

  preview() {
    const [tag, ...parts] = ImageFigure.spec(this.a)
    if (typeof tag !== 'string') throw new Error('Invalid image preview tag')
    const f = DOMSerializer.renderSpec(document, [tag, ...parts]).dom
    const p = el('p', {}, 'טקסט לדוגמה שמראה איך הפסקה שאחרי התמונה נראית לידה. '.repeat(4))
    this.out.replaceChildren(f, p)
  }

  async replace() {
    const inp = el('input', { type: 'file', accept: 'image/*' })
    inp.onchange = async () => {
      const f = inp.files[0]
      if (!f) return
      if (this.replacing) return
      this.replacing = true
      try {
        const image = await ImageFigure.fromFile(f)
        if (!this.out.isConnected) return
        if (!image.natW || !image.natH) {
          toast('קובץ התמונה אינו קריא. התמונה המקורית נשמרה.')
          return
        }
        Object.assign(this.a, image, { cropT: 0, cropR: 0, cropB: 0, cropL: 0 })
        for (const [k] of SIDES) this.cropInputs[k].value = 0
        this.buildCrop()
        this.preview()
      } catch (error) {
        toast('טעינת התמונה נכשלה. נסו קובץ תמונה אחר.')
      } finally {
        this.replacing = false
      }
    }
    inp.click()
  }

  apply() {
    if (this.replacing) {
      toast('התמונה עדיין נטענת. המתינו לסיום הטעינה.')
      return false
    }
    if (!this.original || currentImage(this.view, this.pos, this.tab) !== this.original) return targetChanged()
    const a = this.a
    if (a.wrap === 'around' && a.align === 'center') a.align = 'right'
    ImageView.setAttrs(this.view, this.pos, { ...a, caption: (a.caption || '').trim() })
  }
}
