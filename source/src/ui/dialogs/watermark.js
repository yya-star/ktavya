// חלון "סימן מים", כמו ב־Word: בלי סימן, תמונה או טקסט
import { applyDecor } from '../../commands/pagedecor.js'
import { docState } from '../../ctx/doc.js'
import { MARK_PRESETS, MARK_SIDE, TEXT_MARK, cleanDecor, decorOf } from '../../doc/pagedecor.js'
import { ImageFigure } from '../../editor/figure.js'
import { el } from '../../util.js'
import { dialog } from '../dom.js'
import { stop } from './actionForm.js'
import { chk, fontOptsReq, row, sel, txt } from './controls.js'
import { colorField } from './colorfield.js'
import { decorPreview, withPreview } from './decorpreview.js'

const COLORS = [
  ['#c0c0c0', 'אפור בהיר'],
  ['#7f7f7f', 'אפור'],
  ['#d99694', 'אדום בהיר'],
  ['#95b3d7', 'כחול בהיר'],
  ['#c3d69b', 'ירוק בהיר']
]
const SIZES = [0, 36, 40, 44, 48, 54, 60, 66, 72, 80, 90, 96, 105, 120, 144]
const SCALES = [0, 50, 100, 150, 200, 300, 500]

export function watermarkDialog() {
  const now = decorOf(docState.meta).mark,
    text = { ...TEXT_MARK, ...(now?.kind === 'text' ? now : {}) },
    pic = { kind: 'pic', src: '', w: 0, h: 0, scale: 0, wash: true, ...(now?.kind === 'pic' ? now : {}) }
  /** @type {'none' | 'pic' | 'text'} */
  let kind = now?.kind || 'text'
  const read = () => (kind === 'text' ? text : kind === 'pic' ? pic : null),
    preview = decorPreview(() => ({ mark: read() }))
  const set = (part, change) => {
    Object.assign(part, change)
    preview.draw()
  }
  const chosen = el('span', { class: 'hint' }, pic.src ? 'נבחרה תמונה' : 'לא נבחרה תמונה')
  const file = el('input', {
    type: 'file',
    accept: 'image/*',
    hidden: true,
    onchange: async () => {
      const [f] = file.files
      if (!f) return
      if (!ImageFigure.isImageFile(f)) return stop('יש לבחור קובץ תמונה.')
      try {
        const { src, natW, natH } = await ImageFigure.fromFile(f, MARK_SIDE)
        set(pic, { src, w: natW, h: natH })
        chosen.textContent = f.name
      } catch {
        stop('לא ניתן לקרוא את התמונה.')
      }
    }
  })
  const words = txt(text.text, v => set(text, { text: v }), { list: 'ky-watermarks', maxlength: 120 })
  words.addEventListener('input', () => set(text, { text: words.value }))
  const forms = {
    text: el(
      'div',
      { class: 'frm' },
      ...row('טקסט', words),
      el('datalist', { id: 'ky-watermarks' }, ...MARK_PRESETS.map(([, t]) => el('option', { value: t }))),
      ...row(
        'גופן',
        sel(fontOptsReq, text.font, font => set(text, { font }))
      ),
      ...row(
        'גודל',
        sel(
          SIZES.map(n => [String(n), n ? String(n) : 'אוטומטי']),
          String(text.size),
          v => set(text, { size: +v })
        )
      ),
      ...row(
        'צבע',
        colorField(text.color, color => set(text, { color }), COLORS)
      ),
      ...row(
        'שקוף למחצה',
        chk(text.soft, soft => set(text, { soft }))
      ),
      ...row(
        'כיוון',
        sel(
          [
            ['slant', 'אלכסוני'],
            ['flat', 'אופקי']
          ],
          text.slant ? 'slant' : 'flat',
          v => set(text, { slant: v === 'slant' })
        )
      )
    ),
    pic: el(
      'div',
      { class: 'frm' },
      ...row(
        'תמונה',
        el(
          'div',
          { class: 'dcp-file' },
          el('button', { type: 'button', class: 'btn', onclick: () => file.click() }, 'בחירת תמונה…'),
          chosen,
          file
        )
      ),
      ...row(
        'קנה מידה',
        sel(
          SCALES.map(n => [String(n), n ? n + '%' : 'אוטומטי']),
          String(pic.scale),
          v => set(pic, { scale: +v })
        )
      ),
      ...row(
        'תמונה דהויה',
        chk(pic.wash, wash => set(pic, { wash }))
      )
    )
  }
  const show = value => {
    kind = value
    for (const [k, form] of Object.entries(forms)) form.hidden = k !== kind
    preview.draw()
  }
  const kinds = el(
    'div',
    { class: 'dcp-kinds', role: 'radiogroup', 'aria-label': 'סוג סימן המים' },
    ...[
      ['none', 'ללא סימן מים'],
      ['pic', 'תמונה'],
      ['text', 'טקסט']
    ].map(([k, name]) =>
      el(
        'label',
        {},
        el('input', { type: 'radio', name: 'ky-watermark', value: k, checked: k === kind, onchange: () => show(k) }),
        name
      )
    )
  )
  dialog({
    title: 'סימן מים',
    size: 'office-tools decor-dlg',
    body: withPreview(el('div', {}, kinds, forms.pic, forms.text), preview),
    buttons: [
      {
        label: 'אישור',
        cls: 'pri',
        click: () => {
          const { mark } = cleanDecor({ mark: read() })
          if (!mark && kind !== 'none') return stop(kind === 'pic' ? 'יש לבחור תמונה.' : 'יש לכתוב טקסט לסימן המים.')
          return applyDecor('mark', mark)
        }
      },
      { label: 'ביטול' }
    ]
  })
  show(kind)
}
