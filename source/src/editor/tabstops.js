// @ts-check
// תחנות טאב ושפה בעורך, של הפסקה או של הסגנון שלה (doc/paraframe.js). בפסקה עם תחנה בסוף השורה כל תו טאב עטוף
// ב־span.tabch (והאחרון .last), כמו בעימוד, כך שהטקסט שאחרי הטאב האחרון נדחף לסוף השורה עם מוליך.
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { docState } from '../ctx/doc.js'
import { endTab, langOf, tabsOf } from '../doc/paraframe.js'
import { simpleTextChange } from './plugins.js'

function tabDecos(doc, meta) {
  const decos = []
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true
    const end = endTab(tabsOf(n, meta))
    if (!end) return false
    if (!n.attrs.tabs) decos.push(Decoration.node(pos, pos + n.nodeSize, { 'data-tabend': end.leader }))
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

function langDecos(doc, meta) {
  const { para, heading } = meta?.styles || {}
  if (!para || ![...Object.values(para), ...Object.values(heading)].some(st => st.lang)) return DecorationSet.empty
  const decos = []
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true
    const lang = langOf(n, meta)
    if (lang) decos.push(Decoration.node(pos, pos + n.nodeSize, lang === 'none' ? { spellcheck: 'false' } : { lang }))
    return false
  })
  return DecorationSet.create(doc, decos)
}

/** @type {Plugin<{ tabs: DecorationSet, langs: DecorationSet }>} */
export const tabStopsPlugin = new Plugin({
  state: {
    init: (_, s) => ({ tabs: tabDecos(s.doc, docState.meta), langs: langDecos(s.doc, docState.meta) }),
    apply(tr, old) {
      const meta = tr.getMeta('metaChanged')
      if (!tr.docChanged && !meta) return old
      // הקלדה בתוך פסקה לא משנה את השפה שלה
      const typing = !meta && simpleTextChange(tr)
      return {
        tabs: tabDecos(tr.doc, docState.meta),
        langs: typing ? old.langs.map(tr.mapping, tr.doc) : langDecos(tr.doc, docState.meta)
      }
    }
  },
  props: {
    decorations(state) {
      const { tabs, langs } = this.getState(state)
      return langs === DecorationSet.empty ? tabs : langs.add(state.doc, tabs.find())
    }
  }
})
