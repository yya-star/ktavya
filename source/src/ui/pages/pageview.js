// תצוגת העמודים: עימוד מתעדכן, ניווט, הדפסה
import { el, debounce, MM } from '../../util.js'
import { app } from '../../ctx.js'
import { layoutDocument, geometry } from '../../layout/layout.js'
import { TextSelection } from 'prosemirror-state'
import { openNoteById, findNote, closeNote } from '../../editor/notes.js'
import { TEMPLATES } from '../../doc/model.js'
import { editPrintedFragment } from './fragmentedit.js'
import { menu } from '../dom.js'

export function createPageView(pane) {
  const head = el('div', { class: 'pages-head' })
  const wrap = el('div', { class: 'pages-wrap' })
  const busy = el('div', { class: 'layout-busy', style: { display: 'none' } }, 'מעמד…')
  const measureRoot = el('div', { 'aria-hidden': 'true', style: { position: 'fixed', top: '0', right: '-30000px', width: '2400px', visibility: 'hidden', pointerEvents: 'none' } })
  document.body.append(measureRoot)
  pane.append(head, busy, wrap)

  const info = el('span', { class: 'info' })
  const tplSel = el('select', { class: 'rsel', title: 'תבנית עימוד' })
  for (const [k, t] of Object.entries(TEMPLATES)) tplSel.append(el('option', { value: k }, t.name))
  tplSel.addEventListener('change', () => app.ui.setTemplate(tplSel.value))
  const issuesEl = el('span', { class: 'issues' })
  const zoomOut = el('button', { class: 'tb-btn', title: 'הקטנה', onclick: () => setZoom(state.zoom - 0.1) }, '−')
  const zoomIn = el('button', { class: 'tb-btn', title: 'הגדלה', onclick: () => setZoom(state.zoom + 0.1) }, '+')
  const zoomV = el('span', { class: 'zoomv' })
  const fit = el('button', { class: 'tb-btn', title: 'התאמה לרוחב', onclick: () => fitWidth() }, '↔')
  const spread = el('button', { class: 'tb-btn', title: 'עמודים זה לצד זה', onclick: () => { app.prefs.spread = !app.prefs.spread; app.savePrefs(); applySpread() } }, '▯▯')
  const sync = el('button', { class: 'tb-btn', title: 'סנכרון: הצג בעמודים את מקום הסמן', onclick: () => { state.sync = !state.sync; sync.classList.toggle('on', state.sync); if (state.sync) revealCaret() } }, '⇄')
  const printB = el('button', { class: 'tb-btn', title: 'הדפסה / PDF', onclick: () => print() }, '🖨')
  const pageInput = el('input', { type: 'number', min: 1, step: 1, value: 1, required: true, 'aria-label': 'מספר עמוד' })
  const jump = el('form', { class: 'page-jump' }, pageInput, el('button', { class: 'tb-btn', type: 'submit', title: 'מעבר לעמוד' }, '↵'))
  jump.addEventListener('submit', e => { e.preventDefault(); if (state.result && pageInput.checkValidity()) gotoPage(pageInput.valueAsNumber - 1) })
  tplSel.classList.add('tpl-sel')
  // שורת המידע (מספר העמודים והערות העימוד): למעלה, למטה או מוסתרת – לפי בחירה
  const foot = el('div', { class: 'pages-foot' })
  const more = el('button', { class: 'tb-btn', title: 'אפשרויות תצוגת העמודים', onclick: () => menu(more, [
    { label: (app.prefs.pagesInfo || 'top') === 'top' ? '✓ שורת מידע למעלה' : 'שורת מידע למעלה', run: () => placeInfo('top') },
    { label: app.prefs.pagesInfo === 'bottom' ? '✓ שורת מידע למטה' : 'שורת מידע למטה', run: () => placeInfo('bottom') },
    { label: app.prefs.pagesInfo === 'hidden' ? '✓ בלי שורת מידע' : 'בלי שורת מידע', run: () => placeInfo('hidden') },
    '-',
    { label: 'הגדרות עימוד…', run: () => app.ui.settings('layout') },
  ]) }, '⋯')
  const direct=el('button',{class:'tb-btn',title:'לחיצה כפולה על קטע בעימוד הגמיש פותחת תיקון טקסט בעמוד', 'aria-pressed':'false'},'תיקון בדף')
  direct.onclick=()=>{const on=direct.getAttribute('aria-pressed')!=='true';direct.setAttribute('aria-pressed',String(on));direct.classList.toggle('on',on)}
  head.append(direct,tplSel, info, issuesEl, jump, zoomOut, zoomV, zoomIn, fit, spread, sync, printB, more)
  function placeInfo(where) {
    if (where) { app.prefs.pagesInfo = where; app.savePrefs() }
    const w = app.prefs.pagesInfo || 'top'
    if (w === 'bottom') { foot.append(info, issuesEl); pane.append(foot) } else { head.insertBefore(issuesEl, jump); head.insertBefore(info, issuesEl); foot.remove() }
    info.style.display = issuesEl.style.display = w === 'hidden' ? 'none' : ''
  }
  placeInfo()

  const state = { zoom: app.prefs.pageZoom || 0.6, result: null, running: false, again: false, sync: false, lastSig: '', reuse: {} }
  function sizeShells(){
    for(const shell of wrap.querySelectorAll(':scope > .sheet-shell')){
      const page=shell.firstElementChild
      shell.style.width=parseFloat(page.style.width)*state.zoom+'px'
      shell.style.height=parseFloat(page.style.height)*state.zoom+'px'
      page.style.transform='scale('+state.zoom+')'
    }
  }
  function setZoom(z) { state.zoom = Math.max(0.2, Math.min(2.5, Math.round(z * 100) / 100)); sizeShells(); zoomV.textContent = Math.round(state.zoom * 100) + '%'; app.prefs.pageZoom = state.zoom; app.savePrefs() }
  function fitWidth() {
    if (!app.meta || pane.clientWidth<60) return
    const w = app.meta.layout.page.w * MM
    const n = app.prefs.spread ? 2 : 1
    setZoom((pane.clientWidth - 50) / (w * n + 20 * (n - 1)))
  }
  function applySpread() { wrap.classList.toggle('spread', !!app.prefs.spread); spread.classList.toggle('on', !!app.prefs.spread) }
  setZoom(state.zoom); applySpread()

  async function run(force) {
    if (pane.classList.contains('hidden') && force !== true) return
    if (app.meta?.leaflet) return
    if (state.running) { state.again = true; return }
    state.running = true
    busy.style.display = ''
    busy.textContent = 'מעמד…'
    const tab = app.tab
    const doc = app.view.state.doc
    try {
      const meta = app.meta
      tplSel.value = meta.layout.template
      const scroll = pane.scrollTop
      const output = document.createElement('div')
      const r = await layoutDocument(doc, meta, measureRoot, output, { stale: () => app.tab !== tab || app.view.state.doc !== doc, progress: n => { busy.textContent = `מעמד… ${n} עמ׳` }, reuse: state.reuse })
      if (app.tab !== tab || app.view.state.doc !== doc) {
        state.again = true
        return
      }
      wrap.replaceChildren(...output.childNodes)
      for(const page of r.els){
        const shell=el('div',{class:'sheet-shell'})
        page.replaceWith(shell);shell.append(page)
      }
      sizeShells()
      state.result = r
      const n = r.pages.length
      pageInput.max = n
      pageInput.value = Math.min(n, Math.max(1, pageInput.valueAsNumber || 1))
      info.textContent = `${n} עמ׳`
      info.title = `${n} עמודים · ${TEMPLATES[meta.layout.template].name} · ${meta.layout.page.size} · מדידה ${Math.round(r.timing.measure)} מ״ש · חלוקה ${Math.round(r.timing.paginate)} מ״ש · בנייה ${Math.round(r.timing.build)} מ״ש`
      const iss = dedupe(r.issues)
      issuesEl.textContent = iss.length ? `⚠ ${iss.length}` : ''; issuesEl.title = iss.length ? iss.length + ' הערות עימוד – לחיצה להצגה' : ''
      issuesEl.onclick = () => menu(issuesEl, iss.map(i => ({ label: `עמוד ${i.page + 1}: ${i.msg}`, run: () => gotoPage(i.page) })))
      r.els.forEach((p, i) => p.append(el('div', { class: 'page-num-tag', style: { right: '0' } }, 'עמ׳ ' + (i + 1))))
      pane.scrollTop = scroll
      app.emit('layout', r)
      if (state.sync) revealCaret()
    } catch (e) {
      if (app.tab !== tab || app.view.state.doc !== doc) {
        state.again = true
        return
      }
      state.result=null;wrap.replaceChildren(el('p',{class:'layout-error'},'לא ניתן להפיק את העמודים: '+e.message));console.error(e)
      info.textContent = 'שגיאה בעימוד: ' + e.message
    } finally {
      busy.style.display = 'none'
      state.running = false
      if (state.again) { state.again = false; await run(force) }
    }
  }
  function dedupe(list) { const s = new Set(); return list.filter(i => { const k = i.page + i.msg; if (s.has(k)) return false; s.add(k); return true }) }
  const schedule = debounce(run, 650)

  app.on('tab', () => {
    wrap.replaceChildren()
    info.textContent = ''
    issuesEl.textContent = ''
    state.result = null
    pageInput.value = 1
    run()
  })

  // לחיצה כפולה: מעבר לנקודת העריכה המקבילה
  wrap.addEventListener('dblclick', e => {
    const t = e.target
    const piece=t.closest('.flow-piece[data-flow-id]')
    if(piece && direct.getAttribute('aria-pressed')==='true' && !t.closest('.nmark') && editPrintedFragment(piece)) return
    const nEl = t.closest('[data-nid]')
    if (app.prefs.view === 'pages') app.ui.setView('split')
    if (nEl) {
      if (app.activeInner) closeNote(app.activeInner)
      setTimeout(() => openNoteById(nEl.dataset.nid), 30)
      return
    }
    const tgt = t.closest('[data-target]')
    if (tgt) { selectBlock(tgt.dataset.target, 0); return }
    const bEl = t.closest('[data-bid]')
    if (!bEl) return
    let offset = 0
    const rng = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null
    if (rng && bEl.contains(rng.startContainer)) offset = textOffset(bEl, rng.startContainer, rng.startOffset)
    selectBlock(bEl.dataset.bid,offset,+(bEl.closest('.flow-piece')?.dataset.from||0))
  })

  function textOffset(root, node, off) {
    let count = 0
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    let n
    while ((n = w.nextNode())) {
      if (n.parentElement.closest('.nmark,.hnum,.sl')) continue
      if (n === node) return count + off
      count += n.data.length
    }
    return count
  }

  function selectBlock(bid, textOff, start=0) {
    const view = app.view
    let target = null
    view.state.doc.descendants((n, pos) => { if (target) return false; if (n.attrs && n.attrs.id === bid) { target = { n, pos }; return false } return true })
    if (!target) return
    let pos = target.pos + 1
    if (target.n.isTextblock) {
      let remaining = textOff
      let found = null
      target.n.forEach((child, off) => {
        if (found != null) return
        if(off+child.nodeSize<=start)return
        const skip=Math.max(0,start-off)
        if (child.isText) { if (remaining <= child.text.length-skip) found = target.pos + 1 + off + skip + remaining; else remaining -= child.text.length-skip }
      })
      pos = found != null ? found : target.pos + 1
    }
    view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(Math.min(pos, view.state.doc.content.size)))).scrollIntoView())
    view.focus()
    const dom = view.nodeDOM(target.pos)
    if (dom && dom.scrollIntoView) dom.scrollIntoView({ block: 'center' })
  }

  function gotoPage(i) {
    const p = wrap.querySelector(`.page[data-page="${i}"]`)
    if (!p) return
    pageInput.value = i + 1
    p.scrollIntoView({ block: 'start' })
    p.classList.add('flash'); setTimeout(() => p.classList.remove('flash'), 900)
  }
  function currentPage() {
    const pages = [...wrap.querySelectorAll('.page')]
    const top = pane.getBoundingClientRect().top + 40
    let cur = 0
    pages.forEach((p, i) => { if (p.getBoundingClientRect().top <= top) cur = i })
    return cur
  }
  pane.addEventListener('scroll', debounce(() => {
    if (state.result && document.activeElement !== pageInput) pageInput.value = currentPage() + 1
  }, 100))
  function revealCaret() {
    const view = app.view
    const $f = view.state.selection.$from
    let target = null, offset = 0
    for (let depth = $f.depth; depth > 0; depth--) {
      const node = $f.node(depth)
      if (node.attrs.id) {
        target = node.attrs.id
        offset = $f.pos - $f.start(depth)
        break
      }
    }
    if (app.activeInner?.innerView?.hasFocus()) {
      target = app.activeInner.node.attrs.id
      offset = app.activeInner.innerView.state.selection.from
    }
    if (!target) return
    const id = CSS.escape(String(target))
    const pieces = [...wrap.querySelectorAll('.flow-piece[data-flow-id="' + id + '"]')]
    const e = pieces.find(piece => +piece.dataset.from <= offset && offset < +piece.dataset.to)
      || pieces.at(-1) || wrap.querySelector('[data-bid="' + id + '"]')
    if (!e) return
    e.scrollIntoView({ block: 'center' })
    e.classList.add('hl-target'); setTimeout(() => e.classList.remove('hl-target'), 800)
  }
  app.on('selection', debounce(() => { if (state.sync && !pane.classList.contains('hidden')) revealCaret() }, 300))

  // הדפסה: אותו חישוב עימוד, ללא זום
  // opts (מ־2.2, הפקה לדפוס): bleed – גלישה במ״מ, marks – סימני חיתוך ופרטי עמוד בשוליים, from/to – טווח עמודים
  async function print(opts = {}) {
    const book = app.tab
    while (state.running) await new Promise(r => setTimeout(r, 50))
    await run(true)
    while (state.running) await new Promise(r => setTimeout(r, 50))
    if (app.tab !== book) { app.toast('החיבור הפעיל השתנה. יש לפתוח שוב את ההדפסה בחיבור הרצוי.'); return }
    if(!state.result){app.toast('ההפקה נעצרה. פרטי התקלה מופיעים בתצוגת הספר.');return}
    const count = state.result.pages.length
    if ((opts.from || 1) > count || (opts.to && (opts.to > count || opts.to < (opts.from || 1)))) {
      app.toast('בחיבור יש ' + count + ' עמודים. יש לבחור טווח בתוכם.')
      return
    }
    let root = document.getElementById('print-root')
    if (!root) { root = el('div', { id: 'print-root' }); document.body.append(root) }
    root.innerHTML = ''
    const P = app.meta.layout.page
    const bleed = Math.max(0, +opts.bleed || 0), slug = opts.marks ? 12 : 0, off = bleed + slug
    const W = P.w + 2 * off, H = P.h + 2 * off
    const st = el('style', {}, `@page{size:${W}mm ${H}mm;margin:0}`)
    root.append(st)
    const pages = []
    for (const n of wrap.children) {
      if (n.tagName === 'STYLE') { root.append(n.cloneNode(true)); continue }
      if(!n.matches('.sheet-shell,.page'))continue
      pages.push(n.matches('.sheet-shell')?n.firstElementChild:n)
    }
    const from = Math.max(1, opts.from || 1), to = Math.min(pages.length, opts.to || pages.length)
    pages.slice(from - 1, to).forEach((src, k) => {
      const c = src.cloneNode(true)
      c.style.transform=''
      c.querySelectorAll('.page-num-tag').forEach(x => x.remove())
      c.classList.remove('flash')
      if (!off) {
        // Printer drivers round page sizes to whole points. Leave the final
        // millimetre to the driver; all content coordinates remain unchanged.
        c.style.height=(P.h-1.5)+'mm';c.style.overflow='visible'
        root.append(c); return
      }
      // גיליון לדפוס: העמוד במרכז, גלישה סביבו, וסימני חיתוך מחוץ לגלישה
      const sheet = el('div', { class: 'press-sheet', style: { width: W + 'mm', height: (H - 1.5) + 'mm' } })
      Object.assign(c.style, { position: 'absolute', top: off + 'mm', right: off + 'mm', margin: '0', boxShadow: 'none', overflow: 'visible' })
      sheet.append(c)
      if (opts.marks) {
        const L = 8, gap = Math.max(bleed, 2)
        const line = (x, y, w, h) => sheet.append(el('div', { class: 'crop-mark', style: { left: x + 'mm', top: y + 'mm', width: w + 'mm', height: h + 'mm' } }))
        for (const x of [off, off + P.w]) for (const y of [off, off + P.h]) {
          const sx = x === off ? -1 : 1, sy = y === off ? -1 : 1
          line(sx < 0 ? x - gap - L : x + gap, y, L, 0)   // אופקי
          line(x, sy < 0 ? y - gap - L : y + gap, 0, L)   // אנכי
        }
        sheet.append(el('div', { class: 'press-info', style: { top: (slug / 2 - 1.5) + 'mm', right: off + 'mm' } }, `${app.meta.title || ''} · עמוד ${from + k} · ${P.w}×${P.h} מ״מ${bleed ? ' · גלישה ' + bleed + ' מ״מ' : ''}`))
      }
      root.append(sheet)
    })
    setTimeout(() => window.print(), 100)
  }

  return {toggleSpread:()=>spread.click(),toggleSync:()=>sync.click(), run, schedule, setZoom, fitWidth, gotoPage, currentPage, print, state, wrap, measureRoot }
}
