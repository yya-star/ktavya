// @ts-check
// תחנות טאב בעורך – בפסקה עם תחנה בסוף השורה כל תו טאב עטוף ב־span.tabch (והאחרון .last), כמו בעימוד,
// כך שהטקסט שאחרי הטאב האחרון נדחף לסוף השורה עם מוליך. (doc/paraframe.js)
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { endTab } from '../doc/paraframe.js'

function build(doc) {
  const decos = []
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true
    if (!n.attrs.tabs || !endTab(n.attrs.tabs)) return false
    const tabs = []
    n.forEach((c, off) => {
      if (c.isText)
        for (let i = c.text.indexOf('\t'); i >= 0; i = c.text.indexOf('\t', i + 1)) tabs.push(pos + 1 + off + i)
    })
    tabs.forEach((p, i) =>
      decos.push(Decoration.inline(p, p + 1, { class: 'tabch' + (i === tabs.length - 1 ? ' last' : '') }))
    )
    return false
  })
  return DecorationSet.create(doc, decos)
}

export const tabStopsPlugin = new Plugin({
  state: {
    init: (_, s) => build(s.doc),
    apply: (tr, old) => (tr.docChanged ? build(tr.doc) : old)
  },
  props: {
    decorations(state) {
      return this.getState(state)
    }
  }
})
