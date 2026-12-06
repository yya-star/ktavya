// חיפוש והחלפה בגוף ובהערות, עם התעלמות מניקוד ומפיסוק
import { Plugin, PluginKey, TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { el, debounce } from '../util.js'
import { app } from '../ctx.js'
import { openNoteById, closeNote, openNoteViews } from '../editor/notes.js'

export const findKey = new PluginKey('find')
export const findPlugin = new Plugin({
  key: findKey,
  state: {
    init() { return { hits: [], cur: -1, decos: DecorationSet.empty } },
    apply(tr, v) {
      const m = tr.getMeta(findKey)
      if (m) {
        const decos = DecorationSet.create(tr.doc, m.hits.filter(h => !h.nid).map((h, i) => Decoration.inline(h.from, h.to, { class: m.hits.indexOf(h) === m.cur ? 'find-cur' : 'find-hit' })))
        return { hits: m.hits, cur: m.cur, decos }
      }
      if (tr.docChanged) return { hits: [], cur: -1, decos: v.decos.map(tr.mapping, tr.doc) }
      return v
    },
  },
  props: { decorations(s) { return this.getState(s).decos } },
})

const NIK = /[֑-ׇֽֿׁׂׅׄ]/
const PUNCT = /[.,;:!?()\[\]{}"'״׳\-–—־…]/

function normalize(str, o) {
  let out = ''
  const map = []
  for (let i = 0; i < str.length; i++) {
    let c = str[i]
    if (o.nikud && NIK.test(c)) continue
    if (o.punct && PUNCT.test(c)) continue
    if (!o.cs) c = c.toLowerCase()
    out += c; map.push(i)
  }
  return { out, map }
}

// אוסף מקטעי טקסט: כל פסקה וכל תוכן הערה בנפרד
function segments(doc, withNotes) {
  const segs = []
  function walk(node, pos, nid) {
    // node הוא צומת עם תוכן מוטבע
    let text = '', posMap = []
    node.forEach((child, off) => {
      const p = pos + 1 + off
      if (child.isText) { for (let i = 0; i < child.text.length; i++) { text += child.text[i]; posMap.push(p + i) } }
      else if (child.type.name === 'note') {
        text += '￼'; posMap.push(p)
        if (withNotes) walk(child, p, child.attrs.id)
      } else { text += ' '; posMap.push(p) }
    })
    segs.push({ text, posMap, nid, nodePos: pos })
  }
  doc.descendants((node, pos) => {
    if (node.isTextblock) { walk(node, pos, null); return false }
    return true
  })
  return segs
}

export function search(doc, q, o) {
  if (!q) return []
  const hits = []
  const segs = segments(doc, o.notes)
  let re = null
  if (o.regex) { try { re = new RegExp(q, 'g' + (o.cs ? '' : 'i')) } catch (e) { return [] } }
  const nq = normalize(q, o).out
  if (!re && !nq) return []
  for (const s of segs) {
    const n = re ? { out: s.text, map: s.text.split('').map((_, i) => i) } : normalize(s.text, o)
    const H = n.out
    const found = []
    if (re) { re.lastIndex = 0; let m; while ((m = re.exec(H))) { if (!m[0].length) { re.lastIndex++; continue } found.push([m.index, m.index + m[0].length]) } }
    else { let i = H.indexOf(nq); while (i >= 0) { found.push([i, i + nq.length]); i = H.indexOf(nq, i + 1) } }
    for (const [a, b] of found) {
      if (o.word) {
        const before = H[a - 1], after = H[b]
        if ((before && /[\p{L}\p{M}]/u.test(before)) || (after && /[\p{L}\p{M}]/u.test(after))) continue
      }
      const fromI = n.map[a], toI = n.map[b - 1]
      // הרחבה לסימני ניקוד שאחרי התו האחרון
      let endI = toI + 1
      while (endI < s.text.length && NIK.test(s.text[endI])) endI++
      const from = s.posMap[fromI], to = (s.posMap[endI - 1] || s.posMap[toI]) + 1
      const ctxA = Math.max(0, fromI - 25), ctxB = Math.min(s.text.length, endI + 25)
      hits.push({ from, to, nid: s.nid, pre: s.text.slice(ctxA, fromI).replace(/￼/g, ''), match: s.text.slice(fromI, endI), post: s.text.slice(endI, ctxB).replace(/￼/g, '') })
    }
  }
  hits.sort((x, y) => x.from - y.from)
  return hits
}

export function createFind(pane) {
  const q = el('input', { type: 'text', placeholder: 'חיפוש…' })
  const r = el('input', { type: 'text', placeholder: 'החלפה ב…' })
  const count = el('span', { class: 'fcount' })
  const res = el('div', { class: 'fres' })
  const o = { nikud: true, punct: false, cs: false, word: false, regex: false, notes: true }
  const opt = (k, label) => el('label', {}, el('input', { type: 'checkbox', checked: o[k] || null, onchange: e => { o[k] = e.target.checked; doSearch() } }), ' ' + label)
  const rowR = el('div', { class: 'fr' }, r, el('button', { class: 'btn sm', onclick: () => replaceOne() }, 'החלף'), el('button', { class: 'btn sm', onclick: () => replaceAll() }, 'החלף הכול'))
  const box = el('div', { class: 'findbar' },
    el('div', { class: 'fr' }, q, el('button', { class: 'btn sm', title: 'הקודם (Shift+Enter)', onclick: () => step(-1) }, '▲'), el('button', { class: 'btn sm', title: 'הבא (Enter)', onclick: () => step(1) }, '▼'), el('button', { class: 'btn sm', title: 'סגירה (Esc)', onclick: () => close() }, '✕')),
    rowR,
    el('div', { class: 'fopts' }, opt('nikud', 'התעלם מניקוד'), opt('punct', 'התעלם מפיסוק'), opt('word', 'מילה שלמה'), opt('cs', 'רישיות'), opt('regex', 'ביטוי רגולרי'), opt('notes', 'כולל הערות'), count),
    res)
  pane.append(box)
  let hits = [], cur = -1
  q.addEventListener('input', debounce(doSearch, 180))
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1) } if (e.key === 'Escape') close() })
  r.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); replaceOne() } if (e.key === 'Escape') close() })

  function doSearch() {
    hits = search(app.view.state.doc, q.value, o)
    cur = hits.length ? Math.max(0, hits.findIndex(h => h.from >= app.view.state.selection.from)) : -1
    if (cur < 0 && hits.length) cur = 0
    paint()
  }
  function paint() {
    count.textContent = hits.length ? `${cur + 1} מתוך ${hits.length}` : (q.value ? 'לא נמצא' : '')
    app.view.dispatch(app.view.state.tr.setMeta(findKey, { hits, cur }))
    res.innerHTML = ''
    hits.slice(0, 200).forEach((h, i) => {
      const d = el('div', { class: i === cur ? 'cur' : '' }, h.nid ? '‹הערה› ' : '', h.pre, el('b', {}, h.match), h.post)
      d.onclick = () => { cur = i; paint(); reveal() }
      res.append(d)
    })
  }
  function reveal() {
    const h = hits[cur]
    if (!h) return
    const v = app.view
    if (app.activeInner) closeNote(app.activeInner)
    if (h.nid) {
      openNoteById(h.nid)
      setTimeout(() => {
        const nv = openNoteViews().find(x => x.node.attrs.id === h.nid)
        if (nv && nv.innerView) {
          const base = nv.getPos() + 1
          // מיקומים יחסיים לעורך ההערה (רק להערה ברמה העליונה)
          let root = 0; try { root = rootOffset(nv) } catch (e) { }
          const a = h.from - root - 1, b = h.to - root - 1
          const iv = nv.innerView
          if (a >= 0 && b <= iv.state.doc.content.size) iv.dispatch(iv.state.tr.setSelection(TextSelection.create(iv.state.doc, a, b)))
        }
        q.focus()
      }, 30)
      return
    }
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, h.from, h.to)).scrollIntoView())
    const dom = v.domAtPos(h.from)
    const n = dom.node.nodeType === 1 ? dom.node : dom.node.parentElement
    if (n) n.scrollIntoView({ block: 'center' })
  }
  function rootOffset(nv) {
    // מיקום תחילת ההערה במסמך הראשי
    let pos = nv.getPos()
    let ov = nv.outerView
    while (ov !== app.view) {
      const p = openNoteViews().find(x => x.innerView === ov)
      if (!p) break
      pos = p.getPos() + 1 + pos
      ov = p.outerView
    }
    return pos
  }
  function step(d) {
    if (!hits.length) doSearch()
    if (!hits.length) return
    cur = (cur + d + hits.length) % hits.length
    paint(); reveal()
  }
  function replaceOne() {
    if (cur < 0 || !hits[cur]) { step(1); return }
    const h = hits[cur]
    const v = app.view
    if (app.activeInner) closeNote(app.activeInner)
    const tr = r.value ? v.state.tr.insertText(r.value, h.from, h.to) : v.state.tr.delete(h.from, h.to)
    v.dispatch(tr)
    const keep = cur
    doSearch()
    cur = Math.min(keep, hits.length - 1)
    paint()
    if (cur >= 0) reveal()
  }
  function replaceAll() {
    if (!hits.length) doSearch()
    if (!hits.length) return
    const v = app.view
    if (app.activeInner) closeNote(app.activeInner)
    let tr = v.state.tr
    for (const h of [...hits].sort((a, b) => b.from - a.from)) {
      if (r.value) tr = tr.insertText(r.value, h.from, h.to); else tr = tr.delete(h.from, h.to)
    }
    const n = hits.length
    v.dispatch(tr)
    app.toast(`הוחלפו ${n} מופעים (אפשר לבטל ב-Ctrl+Z)`)
    doSearch()
  }
  function open(withReplace) {
    box.classList.add('open')
    rowR.style.display = withReplace ? '' : 'none'
    const sel = app.view.state.selection
    if (!sel.empty && sel.to - sel.from < 60) q.value = app.view.state.doc.textBetween(sel.from, sel.to)
    q.focus(); q.select()
    doSearch()
  }
  function close() {
    box.classList.remove('open')
    hits = []; cur = -1
    app.view.dispatch(app.view.state.tr.setMeta(findKey, { hits: [], cur: -1 }))
    app.view.focus()
  }
  return { open, close, search: (text, opts) => search(app.view.state.doc, text, { ...o, ...opts }) }
}
