// @ts-check
// A view decoration reserves the space for the editor, which stays outside
// contenteditable. Text selection and note transactions remain native to ProseMirror.
import { Plugin, PluginKey } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { editMode } from './notes.js'
const gapKey = new PluginKey('writing-gap')
export const gapPlugin = new Plugin({
  key: gapKey,
  state: {
    init: () => null,
    apply(tr, old) {
      const next = tr.getMeta(gapKey)
      if (next !== undefined) return next
      return old && { ...old, pos: tr.mapping.map(old.pos, 1) }
    }
  },
  props: {
    decorations(state) {
      const g = gapKey.getState(state)
      if (!g || g.pos > state.doc.content.size) return DecorationSet.empty
      return DecorationSet.create(state.doc, [
        Decoration.widget(
          g.pos,
          () => {
            const d = document.createElement('span')
            d.className = 'writing-gap'
            d.setAttribute('aria-hidden', 'true')
            return d
          },
          { key: g.id, side: 1, ignoreSelection: true }
        )
      ])
    }
  }
})
export function installLineBox(app) {
  app.on('noteOpen', nv => {
    if (nv.isPage || nv.outerView !== app.view || !['line', 'paragraph'].includes(editMode(nv.sysCfg()))) return
    const v = nv.outerView,
      box = nv.box,
      marker = nv.dom
    const paragraph = marker.closest('p,h1,h2,h3,h4')
    if (!paragraph || !box) return
    box.classList.add('flow-note-editor')
    let frame = 0,
      closed = false
    function refresh() {
      frame = 0
      if (closed || !nv.innerView || !marker.isConnected) return
      const current = gapKey.getState(v.state),
        old = v.dom.querySelector('.writing-gap')
      if (old) old.style.display = 'none'
      const $p = v.state.doc.resolve(nv.getPos())
      let pos = $p.end()
      if (editMode(nv.sysCfg()) === 'line') {
        const start = nv.getPos() + nv.node.nodeSize
        const y = v.coordsAtPos(nv.getPos(), 1).bottom
        const tolerance = parseFloat(getComputedStyle(paragraph).lineHeight) * 0.5
        let lo = start,
          hi = pos
        while (lo < hi) {
          const mid = Math.floor((lo + hi) / 2)
          if (v.coordsAtPos(mid, 1).bottom <= y + tolerance) lo = mid + 1
          else hi = mid
        }
        // העוגן בתוך השורה של הציון (ולא בתחילת השורה הבאה): המקום הצף נכנס מתחתיה והשורה נשארת מיושרת
        pos = Math.max(start, lo - 1)
        // A decoration cannot sit inside an adjacent atomic annotation.
        const hit = v.state.doc.resolve(pos)
        if (hit.parent.type.name === 'note') pos = hit.after()
      }
      if (old) old.style.display = ''
      if (!current || current.pos !== pos || current.id !== nv.node.attrs.id)
        v.dispatch(v.state.tr.setMeta(gapKey, { pos, id: nv.node.attrs.id }).setMeta('addToHistory', false))
      const gap = v.dom.querySelector('.writing-gap')
      if (!gap) return
      const width = paragraph.getBoundingClientRect().width
      box.style.width = width + 'px'
      box.style.right = 'auto'
      gap.style.height =
        (box.offsetHeight + 7) /
          (Number(/** @type {HTMLElement | null} */ (document.querySelector('.editor-pane .paper'))?.style.zoom) ||
            app.prefs.zoom ||
            1) +
        'px'
      const rect = gap.getBoundingClientRect()
      box.style.left = rect.left + 'px'
      box.style.top = rect.top + 2 + 'px'
      const pane = document.querySelector('.editor-pane').getBoundingClientRect()
      box.style.clipPath =
        'inset(' +
        Math.max(0, pane.top - rect.top) +
        'px 0 ' +
        Math.max(0, rect.top + box.offsetHeight - pane.bottom) +
        'px 0)'
    }
    const schedule = () => {
      if (!frame && !closed) frame = requestAnimationFrame(refresh)
    }
    nv.position = schedule
    const resize = new ResizeObserver(schedule)
    resize.observe(box)
    resize.observe(paragraph)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    nv.cleanupGap = () => {
      closed = true
      resize.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      requestAnimationFrame(() => {
        if (gapKey.getState(v.state)?.id === nv.node.attrs.id && !nv.innerView)
          v.dispatch(v.state.tr.setMeta(gapKey, null).setMeta('addToHistory', false))
      })
    }
    schedule()
  })
}
