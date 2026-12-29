// בפריסת הדפסה מספרי העמודים באים מדפי הכתיבה: תוכן העניינים, מפתח העניינים (לפי עמודים) והפניה לעמוד
// מוצגים בעורך עצמו כמו בהדפסה (בעימוד התורני הם מחושבים בעימוד ומוצגים רק בחלונית העמודים, layout/refpages.js).
// בעורך אלה צמתים אטומיים עם RefView (ignoreMutation), ולכן אפשר למלא אותם בלי שהעורך יראה בזה עריכה.
import { DOMSerializer } from 'prosemirror-model'
import { docState } from '../../../ctx/doc.js'
import { makeSerializer } from '../../../layout/engine/serialize.js'
import { pageLabel } from '../../../layout/engine/pages.js'
import { collectIndex } from '../../../doc/indexdata.js'
import { printLayoutOn } from '../printlayout.js'

export class RefView {
  constructor(node) {
    this.node = node
    this.dom = DOMSerializer.renderSpec(document, node.type.spec.toDOM(node)).dom
  }
  update(node) {
    if (node.type !== this.node.type) return false
    if (node.attrs !== this.node.attrs && JSON.stringify(node.attrs) !== JSON.stringify(this.node.attrs)) {
      this.node = node
      // אותו אלמנט נשאר (ProseMirror מחזיק בו): מחליפים רק את התוכן והמאפיינים
      const { dom } = DOMSerializer.renderSpec(document, node.type.spec.toDOM(node))
      for (const a of [...this.dom.attributes]) this.dom.removeAttribute(a.name)
      for (const a of [...dom.attributes]) this.dom.setAttribute(a.name, a.value)
      this.dom.replaceChildren(...dom.childNodes)
    } else this.node = node
    return true
  }
  ignoreMutation() {
    return true
  }
}
export const refViews = { toc: n => new RefView(n), index_block: n => new RefView(n), xref: n => new RefView(n) }

// מזהה יעד → אינדקס העמוד, לפי גבולות העמודים (העמוד שבו היעד מתחיל)
function targetPages(doc, pages) {
  const brks = pages.filter(p => p.brk).map(p => p.brk.pos)
  const pageAt = pos => {
    let a = 0,
      b = brks.length
    while (a < b) {
      const m = (a + b) >> 1
      if (brks[m] <= pos) a = m + 1
      else b = m
    }
    return a
  }
  const pageOfTarget = new Map()
  doc.descendants((n, pos) => {
    const id = n.attrs?.id
    if (id && !pageOfTarget.has(id)) pageOfTarget.set(id, pageAt(pos))
    return true
  })
  return pageOfTarget
}

/** ממלא את תוכן העניינים, המפתח וההפניות לעמוד. מחזיר true אם משהו השתנה (העימוד צריך לרוץ שוב) */
export function fillPlRefs(pw) {
  const view = docState.view,
    root = view.dom,
    meta = docState.meta
  const els = [...root.querySelectorAll('.toc, .ixblock, .xref[data-show="page"]')]
  if (!els.length) return false
  const printLayout = printLayoutOn()
  let changed = false
  if (!printLayout) {
    for (const e of els)
      if (e.classList.contains('pl-filled')) {
        e.classList.remove('pl-filled')
        changed = true
        if (e.matches('.xref')) e.textContent = e.dataset.cache ?? e.textContent
        else {
          e.replaceChildren()
          delete e.dataset.plsig
        }
      }
    return changed
  }
  const doc = view.state.doc,
    pageOfTarget = targetPages(doc, pw.pages),
    lab = i => pageLabel(meta, i)
  const tocEntries = []
  doc.forEach(n => {
    if (n.type.name === 'heading') tocEntries.push({ id: n.attrs.id, level: n.attrs.level, text: n.textContent })
  })
  let ser = null
  const S = () =>
    ser ||
    (ser = makeSerializer({
      meta,
      num: { heads: new Map() },
      headings: [],
      tocEntries,
      ixData: root.querySelector('.ixblock') ? collectIndex(doc, meta) : [],
      secOf: () => null,
      sys: id => docState.sys(id)
    }))
  for (const e of els) {
    let node = null
    try {
      const pos = view.posAtDOM(e, 0)
      node = doc.nodeAt(pos)
      if (!node || node.isText) node = pos > 0 ? doc.nodeAt(pos - 1) : null
    } catch (er) {
      node = null
    }
    let sig
    if (e.matches('.xref')) {
      const targetId = e.dataset.to
      const t = pageOfTarget.has(targetId) ? lab(pageOfTarget.get(targetId)) : '?'
      if (!e.classList.contains('pl-filled')) e.dataset.cache = e.textContent
      if (e.textContent !== t) {
        e.textContent = t
        changed = true
      }
      e.classList.add('pl-filled')
      continue
    }
    if (!node || (node.type.name !== 'toc' && node.type.name !== 'index_block')) continue
    const built = S().nodes[node.type.name](node).dom
    for (const x of built.querySelectorAll('.tocp'))
      x.textContent = pageOfTarget.has(x.dataset.target) ? lab(pageOfTarget.get(x.dataset.target)) : ''
    for (const x of built.querySelectorAll('.ix-pages[data-bids]')) {
      const nums = [
        ...new Set(
          x.dataset.bids
            .split(' ')
            .filter(b => pageOfTarget.has(b))
            .map(b => pageOfTarget.get(b))
        )
      ].sort((a, b) => a - b)
      x.textContent = nums.length ? ', ' + nums.map(lab).join(', ') : ''
    }
    sig = built.innerHTML
    if (e.dataset.plsig !== sig) {
      e.replaceChildren(...built.childNodes)
      e.dataset.plsig = sig
      changed = true
    }
    e.classList.add('pl-filled')
  }
  return changed
}
