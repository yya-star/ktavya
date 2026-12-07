// חיפוש והחלפה בגוף ובהערות, עם התעלמות מניקוד ומפיסוק
import { Plugin, PluginKey, TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { el, debounce } from '../util.js'
import { app } from '../ctx.js'
import { openNoteById, closeNote, openNoteViews } from '../editor/notes.js'
import { store, parseFile } from '../storage.js'

export const findKey = new PluginKey('find')
export const findPlugin = new Plugin({
  key: findKey,
  state: {
    init() { return { hits: [], cur: -1, decos: DecorationSet.empty } },
    apply(tr, v) {
      const m = tr.getMeta(findKey)
      if (m) {
        const decos = DecorationSet.create(tr.doc, m.hits.flatMap((h, i) => h.nid ? [] : [Decoration.inline(h.from, h.to, { class: i === m.cur ? 'find-cur' : 'find-hit' })]))
        return { hits: m.hits, cur: m.cur, decos }
      }
      if (tr.docChanged) return { hits: [], cur: -1, decos: v.decos.map(tr.mapping, tr.doc) }
      return v
    },
  },
  props: { decorations(s) { return this.getState(s).decos } },
})

const NIK = /[֑-ׇֽֿׁׂׅׄ]/
const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' }
const PUNCT = /[.,;:!?()\[\]{}"'״׳\-–—־…]/

function normalize(str, o) {
  let out = ''
  const map = []
  for (let i = 0; i < str.length; i++) {
    let c = str[i]
    if (o.nikud && NIK.test(c)) continue
    if (o.punct && PUNCT.test(c)) continue
    if (!o.cs) c = c.toLowerCase()
    if (o.finals) c = FINALS[c] || c
    out += c
    for (let j = 0; j < c.length; j++) map.push(i)
  }
  return { out, map }
}

// אוסף מקטעי טקסט: כל פסקה וכל תוכן הערה בנפרד
function segments(doc, withNotes) {
  const segs = []
  function walk(node, pos, nid) {
    let text = '', posMap = []
    function flush() {
      if (text) segs.push({ text, posMap, nid })
      text = ''
      posMap = []
    }
    node.forEach((child, off) => {
      const p = pos + 1 + off
      if (child.isText) {
        text += child.text
        for (let i = 0; i < child.text.length; i++) posMap.push(p + i)
      } else {
        flush()
        if (withNotes && child.type.name === 'note') walk(child, p, child.attrs.id)
      }
    })
    flush()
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
    else { let i = H.indexOf(nq); while (i >= 0) { found.push([i, i + nq.length]); i = H.indexOf(nq, i + nq.length) } }
    for (const [a, b] of found) {
      if (o.word) {
        const before = H[a - 1], after = H[b]
        if ((before && /[\p{L}\p{M}\p{N}_]/u.test(before)) || (after && /[\p{L}\p{M}\p{N}_]/u.test(after))) continue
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
  // שם הפרק (הכותרת האחרונה לפני כל תוצאה)
  const heads = []
  doc.forEach((n, pos) => { if (n.type.name === 'heading') heads.push([pos, n.textContent]) })
  let hi = -1
  for (const h of hits) { while (hi + 1 < heads.length && heads[hi + 1][0] <= h.from) hi++; h.section = hi >= 0 ? heads[hi][1] : '' }
  return hits
}

export function createFind(pane) {
  const q = el('input', { type: 'text', placeholder: 'חיפוש…' })
  const r = el('input', { type: 'text', placeholder: 'החלפה ב…' })
  const count = el('span', { class: 'fcount', role: 'status' })
  const res = el('div', { class: 'fres' })
  const o = { nikud: true, punct: false, cs: false, word: false, regex: false, notes: true, finals: false }
  // היקף החיפוש: החיבור הנוכחי, כל החיבורים הפתוחים, או גם כל הטיוטות השמורות בדפדפן
  let scope = 'doc'
  const scopeSel = el('select', { class: 'rsel', title: 'היקף החיפוש', onchange: e => { scope = e.target.value; doSearch() } },
    el('option', { value: 'doc' }, 'בחיבור הנוכחי'), el('option', { value: 'tabs' }, 'בכל החיבורים הפתוחים'), el('option', { value: 'all' }, 'גם בחיבורים השמורים בדפדפן'))
  const opt = (k, label) => el('label', {}, el('input', { type: 'checkbox', checked: o[k] || null, onchange: e => { o[k] = e.target.checked; doSearch() } }), ' ' + label)
  const rowR = el('div', { class: 'fr' }, r, el('button', { class: 'btn sm', onclick: () => replaceOne() }, 'החלף'), el('button', { class: 'btn sm', onclick: () => replaceAll() }, 'החלף הכול'))
  const toggle = el('button',{class:'btn sm'},'החלפה')
  function showReplacement(show) {
    rowR.style.display = show ? '' : 'none'
    toggle.setAttribute('aria-expanded',String(show))
  }
  toggle.onclick = () => {showReplacement(rowR.style.display === 'none');(rowR.style.display === 'none' ? q : r).focus()}
  const box = el('div', { class: 'findbar' },
    el('div', { class: 'fr' }, q, toggle, el('button', { class: 'btn sm', title: 'הקודם (Shift+Enter)', onclick: () => step(-1) }, '▲'), el('button', { class: 'btn sm', title: 'הבא (Enter)', onclick: () => step(1) }, '▼'), el('button', { class: 'btn sm', title: 'סגירה (Esc)', onclick: () => close() }, '✕')),
    rowR,
    el('div', { class: 'fopts' }, opt('nikud', 'התעלם מניקוד'), opt('punct', 'התעלם מפיסוק'), opt('word', 'מילה שלמה'), opt('cs', 'רישיות'), opt('regex', 'ביטוי רגולרי'), opt('notes', 'כולל הערות'), opt('finals', 'אותיות סופיות כרגילות'), scopeSel, count),
    res)
  pane.append(box)
  let hits = [], cur = -1
  let searchedDoc, searchedQuery, invalidPattern = false
  const refresh = debounce(() => { if (box.classList.contains('open')) ensureCurrent() }, 150)
  q.addEventListener('input', refresh)
  app.on('doc', refresh)
  function ensureCurrent() {
    if (searchedDoc !== app.view.state.doc || searchedQuery !== q.value) doSearch()
  }
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1) } if (e.key === 'Escape') close() })
  r.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); replaceOne() } if (e.key === 'Escape') close() })

  let multi = null, multiToken = 0
  async function searchMany() {
    const token = ++multiToken
    const groups = []
    for (const t of app.tabs) {
      const doc = t === app.tab ? app.view.state.doc : t.state.doc
      const found = search(doc, q.value, o)
      if (found.length) groups.push({ docId: t.docId, title: t.meta.title, hits: found, open: true })
    }
    if (scope === 'all') {
      let drafts = []
      try { drafts = await store.allDrafts() } catch (e) { }
      for (const d of drafts) {
        if (app.tabs.some(t => t.docId === d.docId)) continue
        try { const p = parseFile(d.json); const found = search(p.doc, q.value, o); if (found.length) groups.push({ docId: d.docId, title: p.meta.title || d.title, hits: found, open: false }) } catch (e) { }
      }
    }
    if (token !== multiToken) return
    multi = groups
    const total = groups.reduce((n, g) => n + g.hits.length, 0)
    count.textContent = total ? `${total} תוצאות ב־${groups.length} חיבורים` : (q.value ? 'לא נמצא' : '')
    app.view.dispatch(app.view.state.tr.setMeta(findKey, { hits: [], cur: -1 }))
    res.innerHTML = ''
    for (const g of groups) {
      res.append(el('div', { class: 'fgroup' }, g.title + ' · ' + g.hits.length + (g.open ? '' : ' · שמור בדפדפן')))
      g.hits.slice(0, 60).forEach((h, idx) => {
        const d = el('button', { type: 'button' }, h.section ? el('small', {}, h.section + ' › ') : '', h.nid ? '‹הערה› ' : '', h.pre, el('b', {}, h.match), h.post)
        d.onclick = () => goMulti(g, idx)
        res.append(d)
      })
      if (g.hits.length > 60) res.append(el('div', { class: 'fmore' }, 'ועוד ' + (g.hits.length - 60) + ' תוצאות בחיבור זה'))
    }
  }
  async function goMulti(g, idx) {
    const tab = app.tabs.find(t => t.docId === g.docId)
    if (tab) { if (tab !== app.tab) app.file.openDraft(g.docId) } else await app.file.openDraft(g.docId)
    setTimeout(() => {
      hits = search(app.view.state.doc, q.value, o); searchedDoc = app.view.state.doc; searchedQuery = q.value
      cur = Math.min(idx, hits.length - 1)
      app.view.dispatch(app.view.state.tr.setMeta(findKey, { hits, cur }))
      reveal()
    }, 80)
  }
  function doSearch() {
    if (scope !== 'doc') { searchedDoc = app.view.state.doc; searchedQuery = q.value; hits = []; cur = -1; if (o.regex) { try { new RegExp(q.value) } catch { count.textContent = 'ביטוי רגולרי לא תקין'; return } } searchMany(); return }
    multi = null
    searchedDoc = app.view.state.doc
    searchedQuery = q.value
    invalidPattern = false
    if (o.regex) {
      try { new RegExp(q.value) } catch { invalidPattern = true }
    }
    q.setAttribute('aria-invalid', String(invalidPattern))
    hits = invalidPattern ? [] : search(searchedDoc, q.value, o)
    cur = hits.length ? Math.max(0, hits.findIndex(h => h.from >= app.view.state.selection.from)) : -1
    if (cur < 0 && hits.length) cur = 0
    paint()
  }
  function paint() {
    count.textContent = invalidPattern ? 'ביטוי רגולרי לא תקין' : hits.length ? `${cur + 1} מתוך ${hits.length}` : (q.value ? 'לא נמצא' : '')
    app.view.dispatch(app.view.state.tr.setMeta(findKey, { hits, cur }))
    res.innerHTML = ''
    const start = Math.max(0, cur - 100)
    hits.slice(start, start + 200).forEach((h, index) => {
      const i = start + index
      const d = el('button', { type: 'button', class: i === cur ? 'cur' : '' }, h.section ? el('small', {}, h.section + ' › ') : '', h.nid ? '‹הערה› ' : '', h.pre, el('b', {}, h.match), h.post)
      d.onclick = () => { ensureCurrent(); cur = hits.indexOf(h); if (cur >= 0) { paint(); reveal() } }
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
    if (scope !== 'doc') { hits = search(app.view.state.doc, q.value, o); if (!hits.length) return; cur = (Math.max(cur, d > 0 ? -1 : 0) + d + hits.length) % hits.length; app.view.dispatch(app.view.state.tr.setMeta(findKey, { hits, cur })); reveal(); return }
    ensureCurrent()
    if (!hits.length) doSearch()
    if (!hits.length) return
    cur = (cur + d + hits.length) % hits.length
    paint(); reveal()
  }
  function replaceOne() {
    ensureCurrent()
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
    ensureCurrent()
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
    showReplacement(withReplace)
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
