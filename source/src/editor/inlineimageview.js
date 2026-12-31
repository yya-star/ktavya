// תמונה שעומדת בתוך השורה או בתא: אותן ידיות ואותו סרגל כמו תמונה רגילה, והגודל במ״מ.
import { docState } from '../ctx/doc.js'
import { PX_MM, roomFor } from '../doc/picturesize.js'
import { ImageView } from './imageview.js'
import { lineRoom, onlyInline, pictureAttrs } from './pictureplace.js'

export class InlineImageView extends ImageView {
  constructor(node, view, getPos) {
    super(node, view, getPos)
    this.width = this.dom.style.width
  }

  // גרירת ידית: הגובה משתנה יחד עם הרוחב, עד רוחב השורה או התא
  resize(e, h) {
    e.preventDefault()
    e.stopPropagation()
    const { dom, node } = this,
      shown = dom.offsetWidth * PX_MM,
      zoom = dom.getBoundingClientRect().width / dom.offsetWidth || 1,
      // מסגרת וסיבוב מוסיפים למקום שהתמונה תופסת, אבל לא לרוחב שנשמר
      k = node.attrs.w / shown,
      most = Math.max(shown, lineRoom(this.view, this.getPos(), docState.meta)),
      sign = h.includes('e') ? 1 : -1,
      x0 = e.clientX
    let mm = shown
    const move = ev => {
      mm = Math.max(2, Math.min(most, shown + (sign * (ev.clientX - x0) * PX_MM) / zoom))
      dom.style.width = mm + 'mm'
      dom.dataset.size = (Math.round(mm * k) / 10).toFixed(1) + ' ס״מ'
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      delete dom.dataset.size
      if (Math.abs(mm - shown) < 0.2) return void (dom.style.width = this.width)
      this.setWidth((mm * k * 100) / roomFor(docState.meta, {}).w)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  placeButtons(btn, set) {
    if (onlyInline(this.view.state.doc.resolve(this.getPos()))) return
    btn('שורה משלה', 'הוצאת התמונה מהטקסט לשורה משלה', false, () => set({ wrap: 'none' }))
    btn('עטיפה', 'הוצאת התמונה מהשורה, והטקסט יעטוף אותה', false, () => {
      const { align } = pictureAttrs(this.view.state.doc, this.getPos(), docState.meta)
      set({ wrap: 'around', align: align === 'center' ? 'right' : align })
    })
  }
}
