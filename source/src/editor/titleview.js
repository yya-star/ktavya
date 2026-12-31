// @ts-check
// דף שער מעוטר בעורך: אותו אלמנט כמו תמיד, והציור שלו מתעדכן כשהמידות משתנות (גודל הדף, תצוגת דפים או רציף)
import { DOMSerializer } from 'prosemirror-model'
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { pageAt } from '../doc/sections.js'
import { dressTitle, titleRoom } from '../layout/decor/title.js'

/** הנקודה על האותיות, ולא בשוליים של השורה @param {Node} target @param {MouseEvent} at */
function onText(target, { clientX: x, clientY: y }) {
  const range = document.createRange()
  range.selectNodeContents(target)
  return (
    target.nodeName !== 'SECTION' &&
    [...range.getClientRects()].some(r => x > r.left - 4 && x < r.right + 4 && y > r.top && y < r.bottom)
  )
}

export class TitleView {
  /** @param {import('prosemirror-model').Node} node @param {import('prosemirror-view').EditorView} view
   * @param {() => number | undefined} getPos */
  constructor(node, view, getPos) {
    this.node = node
    const { dom, contentDOM } = DOMSerializer.renderSpec(document, node.type.spec.toDOM(node))
    this.dom = /** @type {HTMLElement} */ (dom)
    this.contentDOM = contentDOM
    this.drawn = ''
    // לחיצה כפולה מחוץ לאותיות – חלון העיצוב. על הטקסט היא מסמנת מילה, כרגיל
    this.dom.addEventListener('dblclick', e => {
      const pos = getPos()
      if (pos == null || !view.editable || onText(/** @type {Node} */ (e.target), e)) return
      e.preventDefault()
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos + 2))))
      import('../commands.js').then(m => m.runCommand('title_gallery'))
    })
    if (!node.attrs.art) return
    // לפי הגדרות העמוד מיד, כדי שהעימוד הראשון כבר ימדוד את הגובה הנכון
    if (docState.meta) this.draw(titleRoom(this.page(view.state.doc)))
    this.watch = new ResizeObserver(() => {
      const { offsetWidth: w, offsetHeight: h } = this.dom
      if (w && h) this.draw({ w, h })
    })
    this.watch.observe(this.dom, { box: 'border-box' })
  }
  /** הדף של המקטע שהשער עומד בו @param {import('prosemirror-model').Node} doc */
  page(doc) {
    let at = 0
    doc.forEach((node, pos) => {
      if (node === this.node) at = pos
    })
    return pageAt(docState.meta, doc, at)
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
