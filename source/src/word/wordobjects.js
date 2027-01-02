// @ts-check
import { NodeSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { el } from '../util.js'
import { dialog } from '../ui/dom.js'
import { rowTexts } from './tableobject.js'

const wordNS = [
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main'
]

// Map ordinary Word paragraphs and text runs across the modern and fallback shapes.
export function boxLayers(root) {
  const layers = []
  for (const box of root.getElementsByTagNameNS('*', 'txbxContent')) {
    if (!wordNS.includes(box.namespaceURI)) return []
    const paragraphs = []
    for (const p of box.children) {
      if (p.localName !== 'p' || !wordNS.includes(p.namespaceURI)) return []
      const texts = []
      for (const r of p.children) {
        if (r.localName === 'pPr') continue
        if (r.localName !== 'r' || r.namespaceURI !== p.namespaceURI) return []
        const content = [...r.children].filter(x => x.localName !== 'rPr')
        if (content.length !== 1 || content[0].localName !== 't' || content[0].namespaceURI !== p.namespaceURI)
          return []
        texts.push(content[0])
      }
      if (!texts.length) return []
      paragraphs.push(texts)
    }
    if (!paragraphs.length) return []
    layers.push(paragraphs)
  }
  const signature = layer => JSON.stringify(layer.map(row => row.map(t => t.textContent)))
  return layers.every(layer => signature(layer) === signature(layers[0])) ? layers : []
}

export function writeObject(raw, node, originalText, documentElement) {
  const edits = node.attrs.boxParts
  const originalLabel = Array.isArray(originalText) ? originalText.map(row => row.join('')).join('\n') : originalText
  if (!edits && (originalText == null || node.attrs.grid || node.attrs.label === originalLabel)) return raw
  const xml = new DOMParser().parseFromString(documentElement + raw + '</w:document>', 'application/xml')
  const layers = node.attrs.grid ? [rowTexts(xml)] : boxLayers(xml)
  const values = edits || [[node.attrs.label]]
  if (!layers.length || !Array.isArray(values) || xml.getElementsByTagName('parsererror').length)
    throw Error('לא ניתן לשמור את עריכת הטקסט עם העיצוב המקורי')
  for (const layer of layers) {
    if (values.length !== layer.length) throw Error('מספר הפסקאות בתיבה השתנה')
    layer.forEach((row, i) => {
      if (!Array.isArray(values[i]) || values[i].length !== row.length) throw Error('מבנה התיבה השתנה')
      row.forEach((t, j) => {
        const value = values[i][j]
        if (typeof value !== 'string') throw Error('תוכן לא תקין בתיבה')
        if (t.textContent !== value) {
          t.textContent = value
          t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
        }
      })
    })
  }
  const serializer = new XMLSerializer()
  return [...xml.documentElement.children].map(e => serializer.serializeToString(e)).join('')
}

export function installWordObjects() {
  function edit(object) {
    if (!docState.meta?.word || !docState.view.dom.contains(object)) return
    const key = object.dataset.wordObject,
      view = docState.view,
      tab = docState.tab
    const locate = () => {
      // Resolve the actual occurrence, including when the same object has been copied.
      if (!object.isConnected) return null
      const pos = view.posAtDOM(object, 0)
      for (const at of [pos, pos - 1]) if (at >= 0 && view.state.doc.nodeAt(at)?.attrs.key === key) return at
      return null
    }
    const pos = locate()
    if (pos == null) return
    const n = view.state.doc.nodeAt(pos)
    const isTable = !!n.attrs.grid
    if (!tab.wordPkg?.boxTexts || !Object.hasOwn(tab.wordPkg.boxTexts, key)) {
      services.toast(
        isTable
          ? 'בשורה הזו אין טקסט שאפשר לערוך כאן. אפשר לערוך אותה ב־Word.'
          : 'בתיבה הזו יש מבנה מורכב. אפשר לערוך אותה ב־Word.'
      )
      return
    }
    const original = tab.wordPkg.boxTexts[key]
    const parts = n.attrs.boxParts || (Array.isArray(original) ? original : [[n.attrs.label]])
    const form = el('div', { class: 'box-runs' })
    const fields = parts.map((row, i) =>
      row.map((value, j) => {
        const single = parts.length === 1 && row.length === 1
        const name = single ? 'טקסט התיבה' : 'פסקה ' + (i + 1) + ' · קטע ' + (j + 1)
        const field = el('input', { type: 'text', class: 'inp', value, 'aria-label': name })
        form.append(el('label', {}, name, field))
        return field
      })
    )
    dialog({
      title: isTable ? 'עריכת שורה בטבלת Word' : 'עריכת טקסט בתיבת Word',
      body: form,
      buttons: [
        {
          label: isTable ? 'עדכון השורה' : 'עדכון התיבה',
          cls: 'pri',
          click: () => {
            const at = locate()
            if (docState.tab !== tab || at == null) return
            const current = view.state.doc.nodeAt(at)
            const boxParts = fields.map(row => row.map(f => f.value))
            const label = boxParts.map(row => row.join('')).join('\n')
            view.dispatch(view.state.tr.setNodeMarkup(at, null, { ...current.attrs, label, boxParts }))
          }
        },
        { label: 'ביטול' }
      ]
    })
    fields.flat()[0]?.focus()
  }
  // תמונה בשורה: המאפיינים שלה, כמו בלחיצה כפולה על כל תמונה
  function openPicture(dom) {
    const view = docState.view,
      at = view.posAtDOM(dom, 0),
      pos = [at, at - 1].find(p => p >= 0 && view.state.doc.nodeAt(p)?.type.name === 'word_object')
    if (pos == null) return
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))
    import('../ui/imagedlg.js').then(m => m.ImageDialog.open(view, pos))
  }
  docState.view.dom.addEventListener('dblclick', e => {
    const o = e.target.closest('.wo-box')
    if (o) {
      e.preventDefault()
      edit(o)
    }
    const picture = e.target.closest('.wo-image')
    if (picture) {
      e.preventDefault()
      openPicture(picture)
    }
  })
  docState.view.dom.addEventListener(
    'keydown',
    e => {
      const sel = docState.view.state.selection
      if (
        e.key === 'Enter' &&
        sel.node?.type.name === 'word_object' &&
        !sel.node.attrs.src &&
        !sel.node.attrs.lost &&
        !sel.node.attrs.math
      ) {
        e.preventDefault()
        e.stopImmediatePropagation()
        edit(docState.view.nodeDOM(sel.from))
      }
    },
    true
  )
}
