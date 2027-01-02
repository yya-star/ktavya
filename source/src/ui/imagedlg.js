// מאפייני תמונה: גודל, מיקום, כיתוב וטקסט חלופי, מסגרת וצל, צבע וחיתוך – עם תצוגה מקדימה.
// כל נושא במודול משלו (ui/pictures); כאן החיבור ביניהם, ההחלפה וההחלה על החיבור.
import { DOMSerializer } from 'prosemirror-model'
import { el } from '../util.js'
import { dialog, toast } from './dom.js'
import { docState } from '../ctx/doc.js'
import { ImageFigure } from '../editor/figure.js'
import { ImageView } from '../editor/imageview.js'
import { cleanPicture } from '../editor/picturefx.js'
import { isEditablePicture, onlyInline, pictureAttrs } from '../editor/pictureplace.js'
import { INLINE_PICTURE } from '../doc/inlinepicture.js'
import { roomFor } from '../doc/picturesize.js'
import { chk, row, sel } from './dialogs/controls.js'
import { innerTabs } from './dialogs/innertabs.js'
import { field, sizeFields } from './pictures/sizefields.js'
import { colorFields, frameFields } from './pictures/lookfields.js'
import { cropFields, NO_CROP } from './pictures/cropfields.js'
import { pickPicture } from './pictures/files.js'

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
  /** focus – הנושא שנפתח: size, place, text, frame, color, crop */
  static async open(view, pos, focus = null) {
    const tab = docState.tab
    const node = currentImage(view, pos, tab)
    if (!isEditablePicture(node)) return
    // בתמונות ישנות ובתמונות מ־Word המידות הטבעיות לא נשמרו
    if (!node.attrs.natW) await ImageFigure.natSize(node.attrs.src)
    const attrs = pictureAttrs(view.state.doc, pos, docState.meta),
      a = { ...attrs, ...cleanPicture(attrs) }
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
    this.before = JSON.stringify(a)
    this.replacing = false
    this.out = el('div', { class: 'imgd-prev ky-doc' })
    const d = {
      a,
      room: () => roomFor(docState.meta, a),
      ratio: () => ImageFigure.ratio(a) || 1,
      changed: () => this.changed()
    }
    const size = sizeFields(d),
      frame = frameFields(d),
      color = colorFields(d),
      crop = cropFields(d)
    // בצורה, בתיבת טקסט ובתרשים הקו, הצבע והחיתוך נקבעים בחלון שלהם
    const pages = /** @type {Array<[string, string, any[], { sync: () => void }?]>} */ ([
      ['size', 'גודל', size.rows, size],
      ['place', 'מיקום', this.placeRows()],
      ['text', 'כיתוב', this.textRows()],
      ...(a.shape
        ? []
        : [
            ['frame', 'מסגרת וצל', frame.rows, frame],
            ['color', 'צבע', color.rows, color],
            ['crop', 'חיתוך', crop.rows, crop]
          ])
    ])
    this.parts = pages.map(p => p[3]).filter(Boolean)
    const tabs = innerTabs(pages.map(([, name, rows]) => [name, rows]))
    this.dlg = dialog({
      title: 'מאפייני תמונה',
      size: 'wide',
      body: el(
        'div',
        { class: 'imgd' },
        el('div', { class: 'imgd-side' }, tabs),
        el('div', { class: 'imgd-main' }, el('div', { class: 'hint' }, 'תצוגה מקדימה'), this.out)
      ),
      buttons: [
        { label: 'אישור', cls: 'pri', click: () => this.apply() },
        ...(a.shape ? [] : [{ label: 'החלפת התמונה…', close: false, click: () => this.replace() }]),
        { label: 'ביטול' }
      ]
    })
    const at = pages.findIndex(p => p[0] === focus)
    if (at > 0) tabs.querySelectorAll('[role=tabpanel]')[at].dispatchEvent(new Event('show-panel'))
    this.changed()
  }

  placeRows() {
    const { a } = this
    const pick = (key, options) =>
      sel(options, a[key], value => {
        a[key] = value
        this.changed()
      })
    const own = field('המרחק מהטקסט', 'מ״מ', { min: 0, max: 50, step: 0.5 }, v => {
      a.gap = v
      this.changed()
    })
    own.input.value = String(a.gap ?? 4)
    own.input.disabled = a.gap == null
    const usual = chk(
      a.gap == null,
      on => {
        own.input.disabled = on
        a.gap = on ? null : own.input.valueAsNumber || 0
        this.changed()
      },
      'כרגיל'
    )
    return [
      ...row(
        'יישור',
        pick('align', [
          ['right', 'ימין'],
          ['center', 'מרכז'],
          ['left', 'שמאל']
        ])
      ),
      // הגלישה שנקבעה לציור במסמך Word נמצאת ברשימה שלה (commands/objectwrap.js)
      ...(this.a.place?.wrap
        ? []
        : row(
            'עטיפת טקסט',
            pick('wrap', [
              ['inline', 'בשורה עם הטקסט'],
              ...(onlyInline(this.view.state.doc.resolve(this.pos))
                ? []
                : [
                    ['none', 'בלי (התמונה בשורה משלה)'],
                    ['around', 'הטקסט שאחריה זורם לצידה']
                  ])
            ])
          )),
      ...row('המרחק מהטקסט', el('span', { class: 'pic-line' }, own.line, usual)),
      ...row(
        'עיגון',
        pick('anchor', [
          ['para', 'עם הפסקה (זורמת עם הטקסט)'],
          ['top', 'בראש העמוד'],
          ['bottom', 'בתחתית העמוד']
        ])
      ),
      el(
        'div',
        { class: 'hint pic-wide' },
        'עיגון לראש או לתחתית העמוד פועל בתבנית הרגילה ובמשנה ברורה. אם אין מקום בעמוד, התמונה עוברת לראש העמוד הבא והטקסט ממשיך.'
      )
    ]
  }

  textRows() {
    const { a } = this
    const line = (key, placeholder) => {
      const input = el('input', { type: 'text', class: 'inp', value: a[key] || '', placeholder })
      input.oninput = () => {
        a[key] = input.value
        this.changed()
      }
      return input
    }
    return [
      ...row('כיתוב', line('caption', 'למשל: מפת ארץ ישראל')),
      ...row('טקסט חלופי', line('alt', 'תיאור קצר של מה שרואים בתמונה')),
      el(
        'div',
        { class: 'hint pic-wide' },
        'הכיתוב מודפס מתחת לתמונה. הטקסט החלופי לא מודפס: הוא נקרא בקול למי שלא רואה את התמונה, ונשמר גם ב־Word.'
      )
    ]
  }

  changed() {
    for (const part of this.parts) part.sync()
    const { a } = this,
      inline = a.wrap === 'inline',
      room = roomFor(docState.meta, a).w,
      node = { attrs: { ...a, w: (a.width / 100) * room } },
      [tag, ...parts] = inline ? INLINE_PICTURE.toDOM(node) : ImageFigure.spec(a),
      { dom } = DOMSerializer.renderSpec(document, [String(tag), ...parts])
    // בתצוגה הקטנה הרוחב הוא החלק מרוחב הטקסט, ולא במ״מ
    if (inline) dom.style.width = a.width + '%'
    const text = 'טקסט לדוגמה שמראה איך הפסקה נראית ליד התמונה. '
    if (inline) this.out.replaceChildren(el('p', {}, text, dom, ' ' + text.repeat(3)))
    else this.out.replaceChildren(dom, el('p', {}, text.repeat(4)))
  }

  async replace() {
    if (this.replacing) return
    this.replacing = true
    try {
      const image = await pickPicture()
      if (!image || !this.out.isConnected) return
      Object.assign(this.a, image, NO_CROP)
      this.changed()
    } catch {
      toast('טעינת התמונה נכשלה. התמונה המקורית נשמרה.')
    } finally {
      this.replacing = false
    }
  }

  async apply() {
    if (!this.original || currentImage(this.view, this.pos, this.tab) !== this.original) {
      targetChanged()
      return
    }
    const a = this.a
    // בלי שינוי התמונה נשארת כמו שהיא; תמונה ממסמך Word נשמרת כך עם כל מה שהיה בה
    if (JSON.stringify(a) === this.before) return
    if (a.wrap === 'around' && a.align === 'center') a.align = 'right'
    Object.assign(a, { caption: (a.caption || '').trim(), alt: (a.alt || '').trim() })
    if (!a.shape) return void ImageView.setAttrs(this.view, this.pos, a)
    const { resizeObject } = await import('../objects/node.js')
    const next = { ...a, ...(await resizeObject(a, docState.meta)) }
    if (currentImage(this.view, this.pos, this.tab) !== this.original) return targetChanged()
    ImageView.setAttrs(this.view, this.pos, next)
  }
}
