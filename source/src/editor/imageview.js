// תמונה בעורך: ידיות לשינוי גודל, סרגל קטן כשהתמונה מסומנת, הכנסה מהדבקה ומגרירה
import { DOMSerializer } from 'prosemirror-model'
import { NodeSelection } from 'prosemirror-state'
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { newId } from '../util.js'
import { services } from '../ctx/services.js'
import { ImageFigure } from './figure.js'
import { turn, turnedBox } from './picturefx.js'
import { changePicture, insertInline, isEditablePicture, lineShare, pictureAttrs } from './pictureplace.js'

const inCell = $p => Array.from({ length: $p.depth }, (_, i) => $p.node(i + 1).type.spec.tableRole).includes('row')
const HANDLES = ['ne', 'nw', 'se', 'sw', 'e', 'w']

export class ImageView {
  constructor(node, view, getPos) {
    this.node = node
    this.view = view
    this.getPos = getPos
    this.dom = DOMSerializer.renderSpec(document, node.type.spec.toDOM(node)).dom
    this.dom.classList.add('img-ed')
    if (node.attrs.shape) this.dom.classList.add('img-shape')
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
    this.dom.addEventListener('dblclick', e => {
      const at = /** @type {Element} */ (e.target)
      if (at.closest('.ih,.img-bar')) return
      e.preventDefault()
      if (at.closest('figcaption')) ImageView.caption(view, getPos())
      else this.edit()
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
    // בתמונה מסובבת הידיות על המלבן שמסביב לה, והרוחב שנשמר הוא של התמונה עצמה
    const wide = a.rot ? turnedBox(a.rot, (ImageFigure.ratio(a) || 1) / a.stretch).wide : 1
    const move = ev => {
      pct = Math.max(
        5,
        Math.min(100, Math.round(((start + sign * (ev.clientX - x0) * factor) / full / wide) * 200) / 2)
      )
      fig.style.width = pct * wide + '%'
      fig.dataset.size = pct + '%'
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      delete fig.dataset.size
      if (pct !== a.width) this.setWidth(pct)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  setWidth(width) {
    return ImageView.setWidth(this.view, this.getPos, width)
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
    this.placeButtons(btn, set)
    const open = part => () => import('../ui/imagedlg.js').then(m => m.ImageDialog.open(this.view, this.getPos(), part))
    if (a.shape) btn('עריכה', 'עריכת הצורה, הטקסט או הנתונים (לחיצה כפולה)', false, () => this.edit())
    else btn('חיתוך', 'חיתוך התמונה', ImageFigure.hasCrop(a), open('crop'))
    btn('כיתוב', 'כיתוב מתחת לתמונה', !!a.caption, () => ImageView.caption(this.view, this.getPos()))
    btn('⟳', 'סיבוב 90° ימינה', !!a.rot, () => set({ rot: turn((a.rot || 0) + 90) }))
    if (!a.shape) btn('מסגרת', 'מסגרת, פינות וצל', !!(a.line || a.shadow || a.round), open('frame'))
    btn('⋯', 'כל מאפייני התמונה', false, open())
    btn('✕', 'מחיקת התמונה', false, () => {
      const p = this.getPos()
      this.view.dispatch(this.view.state.tr.delete(p, p + this.node.nodeSize))
      this.view.focus()
    })
    return bar
  }
  // יישור, עטיפה ועיגון (בתמונה שבתוך השורה – inlineimageview.js)
  placeButtons(btn, set) {
    const a = this.node.attrs
    btn('⇥', 'לימין', a.align === 'right', () => set({ align: 'right' }))
    btn('↔', 'במרכז', a.align === 'center', () => set({ align: 'center' }))
    btn('⇤', 'לשמאל', a.align === 'left', () => set({ align: 'left' }))
    btn('עטיפה', 'עטיפת טקסט סביב התמונה (הפסקה שאחריה זורמת לצידה)', a.wrap === 'around', () =>
      set({
        wrap: a.wrap === 'around' ? 'none' : 'around',
        align: a.wrap !== 'around' && a.align === 'center' ? 'right' : a.align
      })
    )
    btn('בשורה', 'התמונה נכנסת לתוך הטקסט, כמו אות', false, () => set({ wrap: 'inline' }))
    btn('עיגון', 'עם הפסקה, בראש העמוד או בתחתית העמוד', a.anchor !== 'para', () =>
      set({ anchor: { para: 'top', top: 'bottom', bottom: 'para' }[a.anchor] || 'para' })
    )
  }
  // לחיצה כפולה: תמונה – המאפיינים שלה; צורה, תיבת טקסט ותרשים – העורך שלהם
  edit() {
    return this.node.attrs.shape
      ? import('../ui/objects/open.js').then(m => m.editObject(this.view, this.getPos()))
      : import('../ui/imagedlg.js').then(m => m.ImageDialog.open(this.view, this.getPos()))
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
  // צורה, תיבת טקסט ותרשים מצוירים מחדש בגודל החדש, כדי שהטקסט והקווים לא יימתחו איתם
  static async setWidth(view, getPos, width) {
    const pos = getPos(),
      node = view.state.doc.nodeAt(pos)
    if (!node.attrs.shape) return ImageView.setAttrs(view, pos, { width })
    const { resizeObject } = await import('../objects/node.js')
    const attrs = pictureAttrs(view.state.doc, pos, docState.meta),
      drawn = await resizeObject({ ...attrs, width }, docState.meta)
    if (view.state.doc.nodeAt(getPos()) === node) ImageView.setAttrs(view, getPos(), { ...drawn, width })
  }
  static setAttrs(view, pos, attrs) {
    if (!isEditablePicture(view.state.doc.nodeAt(pos))) return false
    const { meta } = docState,
      was = pictureAttrs(view.state.doc, pos, meta)
    // תמונה בתוך שורה גדלה עד רוחב השורה או התא
    if (was.wrap === 'inline' && attrs.width > was.width)
      attrs = { ...attrs, width: Math.max(was.width, Math.min(attrs.width, lineShare(view, pos, was, meta))) }
    const tr = changePicture(view.state, pos, attrs, meta)
    if (!tr) {
      services.toast('בתא של טבלה ובדף שער התמונה עומדת תמיד בשורה עם הטקסט.')
      return false
    }
    view.dispatch(tr.setMeta('closeHistory$', true)) // כל פעולה על תמונה היא ביטול אחד, גם כשהן צמודות
    view.focus()
    return true
  }
  // התמונה המסומנת (או זו שהסמן ממש לידה), ומאפייניה כמו של תמונה בשורה משלה (pictureplace.js)
  static selected(view = docState.view) {
    const s = view.state.selection
    const found = (pos, node) => ({ pos, node, attrs: pictureAttrs(view.state.doc, pos, docState.meta) })
    if (s instanceof NodeSelection && isEditablePicture(s.node)) return found(s.from, s.node)
    const $f = s.$from
    for (const [n, p] of [
      [$f.nodeBefore, $f.pos - ($f.nodeBefore?.nodeSize || 0)],
      [$f.nodeAfter, $f.pos]
    ])
      if (isEditablePicture(n)) return found(p, n)
    return null
  }
  static async caption(view, pos) {
    const { promptDlg } = await import('../ui/dom.js')
    const node = view.state.doc.nodeAt(pos)
    if (!node) return
    if (node.attrs.cap) {
      view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))
      return import('../ui/dialogs/caption.js').then(m => m.captionDialog())
    }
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
  // inline – במקום הסמן, בתוך הטקסט; כך תמיד בתוך תא של טבלה
  static insertNodes(view, nodes, at = null, inline = false) {
    const { state } = view
    const $p = at != null ? state.doc.resolve(at) : state.selection.$to
    if (inline || inCell($p)) {
      view.dispatch(insertInline(view, nodes, $p.pos, docState.meta).scrollIntoView())
      view.focus()
      return
    }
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
