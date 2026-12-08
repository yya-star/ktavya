// שורת המצב: ספירת מילים וביאורים, עמודים, מיקום הסמן, כפתורי תצוגה וזום הכתיבה
import { app } from '../../ctx.js'
import { el, debounce } from '../../util.js'

const VIEWS = [['write', '✎ כתיבה', 'F5'], ['split', '✎▯ כתיבה ועימוד', 'F6'], ['pages', '▯▯ עמודים', 'F7'], ['notes', '❖ ביאורים', 'F8 – עריכת כל הביאורים ברצף']]

export class StatusBar {
  // actions: { setView(v), zoom(d), toggleSide() }
  constructor(actions) {
    this.words = el('span', {}); this.notes = el('span', {}); this.pages = el('span', {}); this.pos = el('span', {})
    this.viewBtns = {}
    for (const [k, name, title] of VIEWS) this.viewBtns[k] = el('button', { onclick: () => actions.setView(k), title }, name)
    this.zoomV = el('span', { class: 'zoomv' })
    // 2.8: צורת חלון הכתיבה – רציפה או דפים
    this.layoutBtn = el('button', { class: 'wl-toggle', onclick: () => actions.writeLayout?.(), title: 'תצוגת דפים (כמו פריסת הדפסה): הביאורים בתחתית כל עמוד, ניתנים לעריכה. לחיצה נוספת: תצוגה רציפה' }, '▭ דפים')
    this.sideBtn = el('button', { class: 'side-toggle', onclick: () => actions.toggleSide(), title: 'הצגה/הסתרה של חלונית הצד (Ctrl+\\)' }, '☰ חלונית צד')
    const controls = el('div', { class: 'status-controls' }, this.sideBtn, this.words, this.notes, this.pages, this.pos, el('span', { class: 'sp' }),
      this.layoutBtn, ...Object.values(this.viewBtns),
      el('button', { onclick: () => actions.zoom(-1), title: 'הקטנה' }, '−'), this.zoomV, el('button', { onclick: () => actions.zoom(1), title: 'הגדלה' }, '+'))
    this.el = el('div', { class: 'status' }, controls)
    this.countedDoc = null
    this.update = debounce(() => this.refresh(), 250)
    app.on('selection', this.update)
    app.on('layout', r => { this.pages.textContent = r.pages.length + ' עמודים' })
    app.on('pagewrite', r => { this.layoutBtn.title = 'תצוגת דפים: ' + r.pages + ' דפי כתיבה. לחיצה: מעבר בין תצוגת דפים לתצוגה רציפה' })
  }

  // מצב הכפתורים לפי התצוגה הנוכחית
  sync({ view, zoom, outline, writeLayout }) {
    this.layoutBtn.classList.toggle('on', writeLayout === 'pages')
    this.layoutBtn.textContent = writeLayout === 'pages' ? '▭ דפים' : '≡ רציף'
    this.sideBtn.classList.toggle('on', !!outline)
    for (const [k, b] of Object.entries(this.viewBtns)) b.classList.toggle('on', k === view)
    this.zoomV.textContent = 'כתיבה ' + Math.round(zoom * 100) + '%'
  }

  refresh() {
    if (!app.view) return
    const doc = app.view.state.doc
    if (this.countedDoc !== doc) {
      this.countedDoc = doc
      const { words, notes } = StatusBar.count(doc)
      this.words.textContent = words.toLocaleString('he-IL') + ' מילים'
      this.notes.textContent = notes + ' ביאורים'
    }
    const $f = app.view.state.selection.$from
    let blk = null
    for (let d = $f.depth; d >= 0; d--) if ($f.node(d).isTextblock) { blk = $f.node(d); break }
    if (blk) this.pos.textContent = blk.type.name === 'heading' ? 'כותרת ' + blk.attrs.level : 'סגנון: ' + ((app.meta.styles.para[blk.attrs.style || app.meta.settings.defaultStyle] || {}).name || '')
    if (app.activeInner) this.pos.textContent = 'עורך ביאור: ' + app.sys(app.activeInner.node.attrs.sys).name
  }

  // מילים (כולל תוך הביאורים) ומספר ביאורים
  static count(doc) {
    let words = 0, notes = 0
    const countText = node => {
      let text = ''
      node.forEach(child => {
        if (child.isText) text += child.text
        else if (child.type.name === 'note') { notes++; text += ' '; countText(child) }
        else text += ' '
      })
      words += (text.match(/\S+/g) || []).length
    }
    doc.descendants(node => { if (!node.isTextblock) return true; countText(node); return false })
    return { words, notes }
  }
}
