// @ts-check
// תחנות טאב ושפה בעורך, של הפסקה או של הסגנון שלה (doc/tabplan.js, doc/paraframe.js). כל תו טאב עטוף ב־span.tabch
// (והאחרון .last), כמו בעימוד, והרוחב שלו נקבע בכלל CSS אחרי מדידה (layout/tabfit.js, layout/typography.js).
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { docState } from '../ctx/doc.js'
import { langOf } from '../doc/paraframe.js'
import { tabPlan } from '../doc/tabplan.js'
import { simpleTextChange } from './plugins.js'

function tabDecos(doc, meta) {
  const decos = []
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true
    const plan = tabPlan(n, meta)
    if (!plan) return false
    const { stops, gap, end } = plan
    decos.push(
      Decoration.node(pos, pos + n.nodeSize, {
        class: 'tabfit',
        'data-stops': stops,
        'data-gap': String(gap),
        ...(end ? { 'data-tabend': end.leader } : {})
      })
    )
    const tabs = []
    n.forEach((c, off) => {
      if (c.isText)
        for (let i = c.text.indexOf('\t'); i >= 0; i = c.text.indexOf('\t', i + 1)) tabs.push(pos + 1 + off + i)
    })
    tabs.forEach((p, i) =>
      decos.push(
        Decoration.inline(p, p + 1, {
          class: 'tabch' + (i === tabs.length - 1 ? ' last' : ''),
          'data-tab': String(i)
        })
      )
    )
    return false
  })
  return DecorationSet.create(doc, decos)
}
// הקלדה שלא הוסיפה ולא מחקה טאב: הקישוטים רק זזים
const touchesTab = tr =>
  tr.steps.some((step, i) => {
    const { from, to, slice } = step
    return (
      slice.content.textBetween(0, slice.content.size).includes('\t') || tr.docs[i].textBetween(from, to).includes('\t')
    )
  })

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
        tabs: typing && !touchesTab(tr) ? old.tabs.map(tr.mapping, tr.doc) : tabDecos(tr.doc, docState.meta),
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
