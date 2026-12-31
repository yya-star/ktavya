// תמונה בעורך: ידיות לשינוי גודל, סרגל קטן כשהתמונה מסומנת, הכנסה מהדבקה ומגרירה
import { DOMSerializer } from 'prosemirror-model'
import { NodeSelection } from 'prosemirror-state'
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { newId } from '../util.js'
import { ImageFigure } from './figure.js'

const HANDLES = ['ne', 'nw', 'se', 'sw', 'e', 'w']

export class ImageView {
  constructor(node, view, getPos) {
    this.node = node
    this.view = view
    this.getPos = getPos
    this.dom = DOMSerializer.renderSpec(document, ImageFigure.spec(node.attrs)).dom
    this.dom.classList.add('img-ed')
    this.dom.contentEditable = 'false'
    if (node.attrs.anchor === 'top' || node.attrs.anchor === 'bottom')
      this.dom.append(
        Object.assign(document.createElement('span'), {
          className: 'img-badge',
          textContent: node.attrs.anchor === 'top' ? 'בראש העמוד' : 'בתחתית העמוד'
        })
      )
    for (const h of HANDLES) {
      const d = document.createElement('span')
      d.className = 'ih ih-' + h
      d.dataset.h = h
      d.addEventListener('pointerdown', e => this.resize(e, h))
      this.dom.append(d)
    }
    this.dom.querySelector('figcaption')?.addEventListener('dblclick', e => {
      e.preventDefault()
      ImageView.caption(view, getPos())
    })
  }

  // גרירת ידית: רוחב באחוזים מרוחב הטקסט
  resize(e, h) {
    e.preventDefault()
    e.stopPropagation()
    const fig = this.dom,
      a = this.node.attrs
    const box = this.view.dom.getBoundingClientRect(),
      cs = getComputedStyle(this.view.dom)
    const full = box.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
    const start = fig.getBoundingClientRect().width,
      x0 = e.clientX
    const sign = h.includes('e') ? 1 : -1,
      factor = a.align === 'center' && a.wrap !== 'around' ? 2 : 1
    let pct = a.width
    const move = ev => {
      pct = Math.max(5, Math.min(100, Math.round(((start + sign * (ev.clientX - x0) * factor) / full) * 200) / 2))
      fig.style.width = pct + '%'
      fig.dataset.size = pct + '%'
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      delete fig.dataset.size
      if (pct !== a.width) ImageView.setAttrs(this.view, this.getPos(), { width: pct })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  selectNode() {
    this.dom.classList.add('ProseMirror-selectednode')
    this.bar?.remove()
    this.bar = this.toolbar()
    this.dom.append(this.bar)
  }
  deselectNode() {
    this.dom.classList.remove('ProseMirror-selectednode')
    this.bar?.remove()
    this.bar = null
  }

  // סרגל קטן מעל תמונה מסומנת
  toolbar() {
    const a = this.node.attrs,
      bar = document.createElement('div')
    bar.className = 'img-bar'
    const set = attrs => ImageView.setAttrs(this.view, this.getPos(), attrs)
    const btn = (label, title, on, run) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      b.title = title
      if (on) b.classList.add('on')
      b.addEventListener('mousedown', e => {
        e.preventDefault()
        e.stopPropagation()
      })
      b.addEventListener('click', e => {
        e.preventDefault()
        e.stopPropagation()
        run()
      })
      bar.append(b)
      return b
    }
    btn('⇥', 'לימין', a.align === 'right', () => set({ align: 'right' }))
    btn('↔', 'במרכז', a.align === 'center', () => set({ align: 'center' }))
    btn('⇤', 'לשמאל', a.align === 'left', () => set({ align: 'left' }))
    btn('עטיפה', 'עטיפת טקסט סביב התמונה (הפסקה שאחריה זורמת לצידה)', a.wrap === 'around', () =>
      set({
        wrap: a.wrap === 'around' ? 'none' : 'around',
        align: a.wrap !== 'around' && a.align === 'center' ? 'right' : a.align
      })
    )
    btn('עיגון', 'עם הפסקה, בראש העמוד או בתחתית העמוד', a.anchor !== 'para', () =>
      set({ anchor: { para: 'top', top: 'bottom', bottom: 'para' }[a.anchor] || 'para' })
    )
    btn('חיתוך', 'חיתוך התמונה', ImageFigure.hasCrop(a), () =>
      import('../ui/imagedlg.js').then(m => m.ImageDialog.open(this.view, this.getPos(), 'crop'))
    )
    btn('כיתוב', 'כיתוב מתחת לתמונה', !!a.caption, () => ImageView.caption(this.view, this.getPos()))
    btn('⋯', 'כל מאפייני התמונה', false, () =>
      import('../ui/imagedlg.js').then(m => m.ImageDialog.open(this.view, this.getPos()))
    )
    btn('✕', 'מחיקת התמונה', false, () => {
      const p = this.getPos()
      this.view.dispatch(this.view.state.tr.delete(p, p + this.node.nodeSize))
      this.view.focus()
    })
    return bar
  }
  update(node) {
    if (node.type !== this.node.type) return false
    if (JSON.stringify(node.attrs) !== JSON.stringify(this.node.attrs)) return false
    this.node = node
    return true
  }
  stopEvent(e) {
    return !!(e.target.closest && e.target.closest('.ih,.img-bar'))
  }
  ignoreMutation() {
    return true
  }

  // ---- פעולות על תמונה ----
  static setAttrs(view, pos, attrs) {
    const node = view.state.doc.nodeAt(pos)
    if (!node || node.type !== schema.nodes.image) return false
    const tr = view.state.tr.setNodeMarkup(pos, null, { ...node.attrs, ...attrs })
    tr.setSelection(NodeSelection.create(tr.doc, pos))
    view.dispatch(tr)
    view.focus()
    return true
  }
  // התמונה המסומנת (או זו שהסמן ממש לידה)
  static selected(view = docState.view) {
    const s = view.state.selection
    if (s instanceof NodeSelection && s.node.type === schema.nodes.image) return { pos: s.from, node: s.node }
    const $f = s.$from
    for (const [n, p] of [
      [$f.nodeBefore, $f.pos - ($f.nodeBefore?.nodeSize || 0)],
      [$f.nodeAfter, $f.pos]
    ])
      if (n && n.type === schema.nodes.image) return { pos: p, node: n }
    return null
  }
  static async caption(view, pos) {
    const { promptDlg } = await import('../ui/dom.js')
    const node = view.state.doc.nodeAt(pos)
    if (!node) return
    const v = await promptDlg('כיתוב לתמונה', 'הכיתוב מופיע מתחת לתמונה (ריק = בלי כיתוב)', node.attrs.caption || '')
    if (v != null) ImageView.setAttrs(view, pos, { caption: v.trim() })
  }

  // הכנסת תמונות מקבצים (בחירה, הדבקה או גרירה) במקום מסוים
  static async insertFiles(view, files, at = null) {
    const list = [...files].filter(ImageFigure.isImageFile)
    if (!list.length) return false
    const nodes = []
    for (const f of list) nodes.push(schema.nodes.image.create({ id: newId(), ...(await ImageFigure.fromFile(f)) }))
    ImageView.insertNodes(view, nodes, at)
    return true
  }
  static insertNodes(view, nodes, at = null) {
    const { state } = view
    const $p = at != null ? state.doc.resolve(at) : state.selection.$to
    // מיקום בין בלוקים בראש החיבור (אחרי הבלוק הנוכחי, או לפניו אם הסמן בתחילתו)
    let pos
    if ($p.depth === 0) pos = $p.pos
    else pos = $p.parentOffset === 0 && $p.depth === 1 ? $p.before(1) : $p.after(1)
    let tr = state.tr
    for (const n of nodes) {
      tr = tr.insert(pos, n)
      pos += n.nodeSize
    }
    if (pos >= tr.doc.content.size || !tr.doc.resolve(pos).nodeAfter?.isTextblock)
      tr = tr.insert(pos, schema.nodes.paragraph.create())
    tr.setSelection(NodeSelection.create(tr.doc, pos - nodes.at(-1).nodeSize))
    view.dispatch(tr.scrollIntoView())
    view.focus()
  }

  // תוסף לעורך הראשי: הדבקה וגרירה של קובצי תמונה
  static props() {
    return {
      handlePaste(view, e) {
        const files = [...(e.clipboardData?.files || [])]
        if (!files.some(ImageFigure.isImageFile)) return false
        const html = e.clipboardData.getData('text/html')
        if (html && /<(p|div|span|td)[\s>]/i.test(html)) return false // טקסט עם תמונה: ההדבקה הרגילה
        ImageView.insertFiles(view, files)
        return true
      },
      handleDrop(view, e, slice, moved) {
        if (moved) return false
        const files = [...(e.dataTransfer?.files || [])]
        if (!files.some(ImageFigure.isImageFile)) return false
        e.preventDefault()
        const at = view.posAtCoords({ left: e.clientX, top: e.clientY })
        ImageView.insertFiles(view, files, at ? at.pos : null)
        return true
      }
    }
  }
}
