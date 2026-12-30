// @ts-check
// דף שער מעוטר בעורך: אותו אלמנט כמו תמיד, והציור שלו מתעדכן כשהמידות משתנות (גודל הדף, תצוגת דפים או רציף)
import { DOMSerializer } from 'prosemirror-model'
import { docState } from '../ctx/doc.js'
import { dressTitle, titleRoom } from '../layout/decor/title.js'

export class TitleView {
  /** @param {import('prosemirror-model').Node} node */
  constructor(node) {
    this.node = node
    const { dom, contentDOM } = DOMSerializer.renderSpec(document, node.type.spec.toDOM(node))
    this.dom = /** @type {HTMLElement} */ (dom)
    this.contentDOM = contentDOM
    this.drawn = ''
    if (!node.attrs.art) return
    // לפי הגדרות העמוד מיד, כדי שהעימוד הראשון כבר ימדוד את הגובה הנכון
    if (docState.meta) this.draw(titleRoom(docState.meta))
    this.watch = new ResizeObserver(() => {
      const { offsetWidth: w, offsetHeight: h } = this.dom
      if (w && h) this.draw({ w, h })
    })
    this.watch.observe(this.dom, { box: 'border-box' })
  }
  draw(room) {
    const key = Math.round(room.w) + '×' + Math.round(room.h)
    if (key === this.drawn) return
    this.drawn = key
    dressTitle(this.dom, this.node.attrs.art, room)
  }
  update(node) {
    const { look, art } = this.node.attrs
    if (node.type !== this.node.type || node.attrs.look !== look) return false
    if (JSON.stringify(node.attrs.art) !== JSON.stringify(art)) return false
    this.node = node
    return true
  }
  // הציור נכתב על האלמנט עצמו, וזו לא עריכה
  ignoreMutation(m) {
    return m.type === 'attributes' && m.target === this.dom
  }
  destroy() {
    this.watch?.disconnect()
  }
}
