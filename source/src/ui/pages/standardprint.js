import { app } from '../../ctx.js'
import { el } from '../../util.js'

// Construct printable sheets from the visible editor. Keep adjoining paragraphs
// in their original flow so inline page breaks, tables, bidi runs and floats
// retain the same shaping context. Positions are in unzoomed CSS pixels.
function copyForPrint(node) {
  const copy = node.cloneNode(true)
  for (const e of [copy, ...copy.querySelectorAll('[id],[contenteditable],.ProseMirror-selectednode,.live,.ProseMirror-focused')]) {
    e.removeAttribute('id'); e.removeAttribute('contenteditable')
    e.classList.remove('live','ProseMirror-selectednode','ProseMirror-focused')
  }
  return copy
}

// Inline page boundaries in long paragraphs allocate the rest of the previous
// sheet. Copy only the range for this sheet so a printer cannot paginate those
// spacers again. Match the first glyph to its measured editing coordinate.
function fragmentOnSheet(source, copy, top) {
  const markers = [...source.querySelectorAll('.pw-w')]
  if (!markers.length) return null
  const range = document.createRange()
  range.selectNodeContents(source)
  let continuation = false
  for (const marker of markers) {
    const gap = marker.querySelector('.pw-gap')
    if (!gap || !gap.getClientRects().length) continue
    if (gap.getBoundingClientRect().bottom <= top + 1) {
      range.setStartAfter(marker); continuation = true
    } else { range.setEndBefore(marker); break }
  }
  const walker = document.createTreeWalker(source,NodeFilter.SHOW_TEXT)
  let first
  while (walker.nextNode()) {
    const n = walker.currentNode
    if (n.length && !n.parentElement.closest('.pw-w') && range.intersectsNode(n)) { first = n; break }
  }
  copy.replaceChildren(range.cloneContents())
  if (continuation) copy.style.textIndent='0'
  if (!first) return null
  const dest=document.createTreeWalker(copy,NodeFilter.SHOW_TEXT).nextNode()
  if (!dest) return null
  const glyph = n => {const q=document.createRange();q.setStart(n,0);q.setEnd(n,1);return q.getBoundingClientRect()}
  return { source:glyph(first), copy:() => glyph(dest) }
}

export async function standardPrint() {
  const pw = app.pageWrite, tab = app.tab
  if (!pw?.active) return false
  await document.fonts.ready
  await Promise.all([...pw.paper.querySelectorAll('img')].map(im => im.decode?.().catch(() => {})))
  if (tab !== app.tab || !pw.active) return false
  pw.paginate(true)
  const paper = pw.paper, editor = app.view.dom, ratio = pw.ratio()
  const bounds = paper.getBoundingClientRect(), box = editor.getBoundingClientRect()
  const geom = pw.geom(), P = app.meta.layout.page
  const blocks = [...editor.children].map(node => ({node, rect:node.getBoundingClientRect()}))
  const sides = [...pw.margin.querySelectorAll('.pw-side')].map(node => ({node,rect:node.getBoundingClientRect()}))
  const root = document.getElementById('print-root') || el('div',{id:'print-root'})
  root.replaceChildren(el('style',{},'@page{size:'+P.w+'mm '+P.h+'mm;margin:0}'))
  document.body.append(root)
  root.classList.add('preparing-sheets')
  let top = bounds.top
  let first = 0
  try {
    for (const [index,pg] of pw.pages.entries()) {
      const end = pw.pageEls.get(pg.uid)
      const bottom = end.foot.getBoundingClientRect().bottom
      // The standard editor deliberately expands an indivisible oversized
      // table or image. Make this visible instead of silently clipping content.
      if ((bottom-top)/ratio > geom.H + Math.max(8,geom.bottom*0.45)) {
        throw new Error('עמוד ' + (index+1) + ' חורג מגובה הנייר. יש לפצל טבלה או פסקה ארוכה, להקטין תמונה או להגדיל את הדף.')
      }
      const sheet = el('article',{class:'standard-sheet',style:{width:P.w+'mm',height:P.h+'mm'}})
      for (const v of ['--pw-w','--pw-top','--pw-bottom','--pw-in','--pw-out']) sheet.style.setProperty(v,paper.style.getPropertyValue(v))
      // A CSS page may be rounded to whole printer points. Reserve the exact
      // canvas inside a slightly shorter flow box to avoid an empty trailing sheet.
      const shell = el('div',{class:'standard-print-shell',style:{width:P.w+'mm',height:(P.h-0.25)+'mm'}},sheet)
      root.append(shell)
      while (first < blocks.length && blocks[first].rect.bottom <= top + .05) first++
      let last = first
      while (last < blocks.length && blocks[last].rect.top < bottom - .05) last++
      if (last > first) {
        const flow = editor.cloneNode(false)
        flow.removeAttribute('contenteditable'); flow.removeAttribute('id')
        Object.assign(flow.style,{position:'absolute',margin:'0',left:(box.left-bounds.left)/ratio+'px',width:box.width/ratio+'px',top:'0',minHeight:'0'})
        for (let i=first;i<last;i++) flow.append(copyForPrint(blocks[i].node))
        sheet.append(flow)
        // Align after the clone is in the DOM, taking collapsing margins into account.
        const relative = flow.firstElementChild.getBoundingClientRect().top-sheet.getBoundingClientRect().top
        flow.style.top = ((blocks[first].rect.top-top)/ratio-relative)+'px'
      }
      for (const {node,rect} of sides) {
        if (rect.bottom<=top || rect.top>=bottom) continue
        const margin = pw.margin.cloneNode(false)
        Object.assign(margin.style,{position:'absolute',inset:'0 auto auto 0',width:'100%',height:'100%'})
        const side = copyForPrint(node)
        Object.assign(side.style,{position:'absolute',right:'auto',left:(rect.left-bounds.left)/ratio+'px',top:(rect.top-top)/ratio+'px',width:rect.width/ratio+'px'})
        margin.append(side); sheet.append(margin)
      }
      // Print engines can fragment an inline-block editor widget even inside
      // a clipped sheet. Freeze each rendered block at its measured position
      // and put the notes and footer in independent boxes on this sheet.
      const sheetRect = sheet.getBoundingClientRect()
      const flow = sheet.querySelector(':scope > .ProseMirror')
      if (flow) {
        const flowRect = flow.getBoundingClientRect()
        const elements = [...flow.children].map((n,i)=>({n,r:n.getBoundingClientRect(), source:blocks[first+i].node}))
        for (const {n,r,source} of elements) {
          if (n.matches('.pw-w')) { n.remove(); continue }
          if (r.bottom <= sheetRect.top || r.top >= sheetRect.bottom) { n.remove(); continue }
          const glyph = fragmentOnSheet(source,n,top)
          Object.assign(n.style,{position:'absolute',boxSizing:'border-box',width:r.width+'px',
            left:(r.left-flowRect.left)+'px',top:(r.top-sheetRect.top)+'px',margin:'0',float:'none'})
          if (glyph) {
            // flow.top is reset below; compensate for its current translation.
            const correction = (glyph.source.top-top)/ratio - (glyph.copy().top-flowRect.top)
            n.style.top = (parseFloat(n.style.top)+correction)+'px'
          }
        }
        flow.style.top='0'
      }
      const header=index ? pw.pageEls.get(pw.pages[index-1].uid).top : pw.firstHeader
      for (const part of [header,end.notesBox,end.foot]) {
        if (!part) continue
        if (part===header && !part.textContent) continue
        if (part.hidden) continue
        if (part===end.foot) {
          if (!end.num.textContent) continue
          const rect=end.num.getBoundingClientRect()
          const label=copyForPrint(end.num)
          Object.assign(label.style,{position:'absolute',display:'block',whiteSpace:'nowrap',
            left:(rect.left-bounds.left)/ratio+'px',top:(rect.top-top)/ratio+'px'})
          sheet.append(label)
          continue
        }
        const r=part.getBoundingClientRect(), n=copyForPrint(part)
        for (const row of n.querySelectorAll('.pw-row[data-nid]')) {
          const record = pw.rows.get(row.dataset.nid)
          if (record?.live && record.node) row.querySelector('.pw-txt')?.replaceChildren(pw.staticContent(app.view.state.doc.nodeAt(pw.posOf(row.dataset.nid))))
        }
        const wrap=el('div',{class:'pw-w pw-print-area'})
        Object.assign(wrap.style,{position:'absolute',boxSizing:'border-box',margin:'0',width:r.width/ratio+'px',
          left:(r.left-bounds.left)/ratio+'px',top:(r.top-top)/ratio+'px'})
        if (part === header) {
          n.className='pw-running-print'
          n.style.height=r.height/ratio+'px'
        }
        wrap.append(n);sheet.append(wrap)
      }
      for (const s of app.meta.systems.filter(s => s.role === 'review')) {
        for (const item of sheet.querySelectorAll('[data-sys="'+CSS.escape(s.id)+'"]')) {
          item.style.visibility = 'hidden'
        }
      }
      top = end.gap.getBoundingClientRect().bottom
    }
  } catch (error) {
    root.replaceChildren(); app.toast(error.message); return false
  } finally { root.classList.remove('preparing-sheets') }
  const cleanup = () => { if (root.firstElementChild?.nextElementSibling?.matches('.standard-print-shell')) root.replaceChildren() }
  window.addEventListener('afterprint',cleanup,{once:true})
  window.print()
  return true
}
