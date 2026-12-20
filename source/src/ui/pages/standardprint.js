import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { el } from '../../util.js'
import { mirrorShift } from './pagewrite/mirror.js'
import { printRoot } from './pdfprint.js'
import { offerAlign } from './colalign.js'

// Construct printable sheets from the visible editor. Keep adjoining paragraphs
// in their original flow so inline page breaks, tables, bidi runs and floats
// retain the same shaping context. Positions are in unzoomed CSS pixels.
function copyForPrint(node) {
  const copy = node.cloneNode(true)
  for (const e of [
    copy,
    ...copy.querySelectorAll('[id],[contenteditable],.ProseMirror-selectednode,.live,.ProseMirror-focused')
  ]) {
    e.removeAttribute('id')
    e.removeAttribute('contenteditable')
    e.classList.remove('live', 'ProseMirror-selectednode', 'ProseMirror-focused')
  }
  return copy
}

// Inline page boundaries in long paragraphs allocate the rest of the previous
// sheet. Copy only the range for this sheet so a printer cannot paginate those
// spacers again. Match the first glyph to its measured editing coordinate.
function fragmentOnSheet(source, copy, top) {
  const markers = [...source.querySelectorAll('.pw-w')]
  if (!markers.length) return null
  // טבלה שנחתכת בין עמודים – העותק כולו (רוחב העמודות נשאר כמו במסך); השורות של עמודים אחרים נחתכות בקצה הגיליון
  if (source.querySelector('tr.pw-w')) return null
  const range = document.createRange()
  range.selectNodeContents(source)
  let continuation = false,
    after = null,
    cut = false
  for (const marker of markers) {
    const gap = marker.querySelector('.pw-gap')
    if (!gap || !gap.getClientRects().length) continue
    if (gap.getBoundingClientRect().bottom <= top + 1) {
      range.setStartAfter(marker)
      continuation = true
      after = marker
    } else {
      range.setEndBefore(marker)
      cut = true
      break
    }
  }
  const walker = document.createTreeWalker(source, NodeFilter.SHOW_TEXT)
  let first
  while (walker.nextNode()) {
    const n = /** @type {Text} */ (walker.currentNode)
    if (n.length && !n.parentElement.closest('.pw-w') && range.intersectsNode(n)) {
      first = n
      break
    }
  }
  copy.replaceChildren(range.cloneContents())
  if (continuation) copy.style.textIndent = '0'
  // השורה האחרונה בגיליון של פסקה שממשיכה אינה השורה האחרונה של הפסקה – מיושרת לשני הצדדים כמו בדף הכתיבה
  if (cut && getComputedStyle(source).textAlign === 'justify') copy.style.textAlignLast = 'justify'
  // הזחת שורה שנייה בהמשך פסקה: אם הגבול נפל אחרי השורה הראשונה, השורה הראשונה בגיליון היא השורה השנייה
  // של הפסקה – ההזחה חלה עליה (‎--ky-s=0.5lh). אחרת אין בגיליון הזה שורה מוזחת.
  if (continuation && copy.classList.contains('smart-indent')) {
    const lh = parseFloat(getComputedStyle(source).lineHeight) || 0
    const ratio = source.getBoundingClientRect().height / (source.offsetHeight || 1) || 1
    const at = (after.getBoundingClientRect().top - source.getBoundingClientRect().top) / ratio
    if (at < lh * 2.05) copy.style.setProperty('--ky-s', '.5lh')
    else copy.classList.remove('smart-indent')
  }
  if (!first) return null
  const dest = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT).nextNode()
  if (!dest) return null
  const glyph = n => {
    const q = document.createRange()
    q.setStart(n, 0)
    q.setEnd(n, 1)
    return q.getBoundingClientRect()
  }
  return { source: glyph(first), copy: () => glyph(dest) }
}

// opts.into – בונים את הגיליונות לתוך אלמנט (תצוגה מקדימה) ולא מדפיסים; מחזיר { W, H, count, from }
export async function standardPrint(opts = {}) {
  const pw = services.pageWrite,
    tab = docState.tab
  if (!pw?.active) return false
  // טורים שלא יושרו – הצעה ליישר לפני ההדפסה (בתצוגה המקדימה – לפני פתיחתה, printpreview.js)
  if (!opts.into && !(await offerAlign())) return false
  await document.fonts.ready
  await Promise.all([...pw.paper.querySelectorAll('img')].map(im => im.decode?.().catch(() => {})))
  if (tab !== docState.tab || !pw.active) return false
  pw.paginate(true)
  const paper = pw.paper,
    editor = docState.view.dom,
    ratio = pw.ratio()
  const bounds = paper.getBoundingClientRect(),
    box = editor.getBoundingClientRect()
  const geom = pw.geom(),
    P = docState.meta.layout.page
  const blocks = [...editor.children].map(node => ({ node, rect: node.getBoundingClientRect() }))
  const cols = !!pw.colInfo
  const sides = [...pw.margin.querySelectorAll('.pw-side')].map(node => ({ node, rect: node.getBoundingClientRect() }))
  const root = document.getElementById('print-root') || el('div', { id: 'print-root' })
  root.replaceChildren(el('style', {}, '@page{size:' + P.w + 'mm ' + P.h + 'mm;margin:0}'))
  document.body.append(root)
  root.classList.add('preparing-sheets')
  let top = bounds.top
  let first = 0
  try {
    for (const [index, pg] of pw.pages.entries()) {
      const end = pw.pageEls.get(pg.uid)
      const bottom = end.foot.getBoundingClientRect().bottom
      // The standard editor deliberately expands an indivisible oversized
      // table or image. Make this visible instead of silently clipping content.
      if ((bottom - top) / ratio > geom.H + Math.max(8, geom.bottom * 0.45)) {
        throw new Error(
          'עמוד ' + (index + 1) + ' חורג מגובה הנייר. יש לפצל טבלה או פסקה ארוכה, להקטין תמונה או להגדיל את הדף.'
        )
      }
      const sheet = el('article', { class: 'standard-sheet', style: { width: P.w + 'mm', height: P.h + 'mm' } })
      for (const v of ['--pw-w', '--pw-top', '--pw-bottom', '--pw-in', '--pw-out'])
        sheet.style.setProperty(v, paper.style.getPropertyValue(v))
      // A CSS page may be rounded to whole printer points. Reserve the exact
      // canvas inside a slightly shorter flow box to avoid an empty trailing sheet.
      const shell = el(
        'div',
        { class: 'standard-print-shell', style: { width: P.w + 'mm', height: P.h - 0.25 + 'mm' } },
        sheet
      )
      root.append(shell)
      while (first < blocks.length && blocks[first].rect.bottom <= top + 0.05) first++
      let last = first
      while (last < blocks.length && blocks[last].rect.top < bottom - 0.05) last++
      if (last > first) {
        const flow = editor.cloneNode(false)
        flow.removeAttribute('contenteditable')
        flow.removeAttribute('id')
        Object.assign(flow.style, {
          position: 'absolute',
          margin: '0',
          left: (box.left - bounds.left) / ratio + 'px',
          width: box.width / ratio + 'px',
          top: '0',
          minHeight: '0'
        })
        for (let i = first; i < last; i++) flow.append(copyForPrint(blocks[i].node))
        // טורים – העותק נשאר בזרימה אחת עם אותם טורים ואותם גבולות (מוסתרים), ולכן האיזון יוצא זהה למסך
        if (cols) flow.classList.add('pw-print-cols')
        sheet.append(flow)
        // Align after the clone is in the DOM, taking collapsing margins into account.
        const relative = flow.firstElementChild.getBoundingClientRect().top - sheet.getBoundingClientRect().top
        flow.style.top = (blocks[first].rect.top - top) / ratio - relative + 'px'
      }
      for (const { node, rect } of sides) {
        if (rect.bottom <= top || rect.top >= bottom) continue
        const margin = pw.margin.cloneNode(false)
        Object.assign(margin.style, { position: 'absolute', inset: '0 auto auto 0', width: '100%', height: '100%' })
        const side = copyForPrint(node)
        Object.assign(side.style, {
          position: 'absolute',
          right: 'auto',
          left: (rect.left - bounds.left) / ratio + 'px',
          top: (rect.top - top) / ratio + 'px',
          width: rect.width / ratio + 'px'
        })
        margin.append(side)
        sheet.append(margin)
      }
      // Print engines can fragment an inline-block editor widget even inside
      // a clipped sheet. Freeze each rendered block at its measured position
      // and put the notes and footer in independent boxes on this sheet.
      const flow = sheet.querySelector(':scope > .ProseMirror')
      if (flow && cols) {
        // טורים – רק התוכן של הגיליון הזה (חלקי פסקאות בין גבולות העמוד), בזרימה אחת: מה שנשאר מתאזן
        // בטורים בדיוק כמו קטע העמוד במסך, ולא חורג מהגיליון (מנוע ההדפסה לא מפצל אותו שוב).
        let align = null
        const elements = [...flow.children].map((n, i) => ({ n, src: blocks[first + i] }))
        for (const { n, src } of elements) {
          if (n.matches('.pw-w')) {
            n.remove()
            continue
          }
          const g = fragmentOnSheet(src.node, n, top)
          if (!align)
            align = g
              ? { src: g.source.top, copy: g.copy }
              : { src: src.rect.top, copy: () => n.getBoundingClientRect() }
        }
        if (align) {
          flow.style.top = '0'
          const fr = flow.getBoundingClientRect()
          flow.style.top = (align.src - top) / ratio - (align.copy().top - fr.top) + 'px'
        }
      }
      if (flow && !cols) {
        // כל פסקה במקום שבו היא נמצאת בדף הכתיבה (לפי המקור, לא לפי זרימת העותק): פסקה שהעותק שלה יצא
        // בגובה אחר (המשך פסקה, הזחה) לא מזיזה את כל מה שאחריה בגיליון.
        flow.style.top = '0'
        const flowRect = flow.getBoundingClientRect()
        const elements = [...flow.children].map((n, i) => ({ n, src: blocks[first + i] }))
        for (const { n, src } of elements) {
          const sr = src.rect
          if (n.matches('.pw-w') || sr.bottom <= top + 0.05 || sr.top >= bottom - 0.05) {
            n.remove()
            continue
          }
          const glyph = fragmentOnSheet(src.node, n, top)
          Object.assign(n.style, {
            position: 'absolute',
            boxSizing: 'border-box',
            width: sr.width / ratio + 'px',
            left: (sr.left - box.left) / ratio + 'px',
            top: (sr.top - top) / ratio + 'px',
            margin: '0',
            float: 'none'
          })
          if (glyph) {
            const correction = (glyph.source.top - top) / ratio - (glyph.copy().top - flowRect.top)
            n.style.top = parseFloat(n.style.top) + correction + 'px'
          }
        }
      }
      const header = index ? pw.pageEls.get(pw.pages[index - 1].uid).top : pw.firstHeader
      for (const part of [header, end.endBox, end.notesBox, end.foot]) {
        if (!part) continue
        if (part === header && !part.textContent) continue
        if (part.hidden) continue
        if (part === end.foot) {
          if (!end.num.textContent) continue
          const rect = end.num.getBoundingClientRect()
          const label = copyForPrint(end.num)
          Object.assign(label.style, {
            position: 'absolute',
            display: 'block',
            whiteSpace: 'nowrap',
            margin: '0',
            left: (rect.left - bounds.left) / ratio + 'px',
            top: (rect.top - top) / ratio + 'px'
          })
          sheet.append(label)
          continue
        }
        const r = part.getBoundingClientRect(),
          n = copyForPrint(part)
        for (const row of n.querySelectorAll('.pw-row[data-nid]')) {
          const record = pw.rows.get(row.dataset.nid)
          if (record?.live && record.node)
            row
              .querySelector('.pw-txt')
              ?.replaceChildren(pw.staticContent(docState.view.state.doc.nodeAt(pw.posOf(row.dataset.nid))))
        }
        const wrap = el('div', { class: 'pw-w pw-print-area' })
        Object.assign(wrap.style, {
          position: 'absolute',
          boxSizing: 'border-box',
          margin: '0',
          width: r.width / ratio + 'px',
          left: (r.left - bounds.left) / ratio + 'px',
          top: (r.top - top) / ratio + 'px'
        })
        if (part === header) {
          n.className = 'pw-running-print'
          n.style.height = r.height / ratio + 'px'
        }
        wrap.append(n)
        sheet.append(wrap)
      }
      for (const s of docState.meta.systems.filter(s => s.role === 'review')) {
        for (const item of sheet.querySelectorAll('[data-sys="' + CSS.escape(s.id) + '"]')) {
          item.style.visibility = 'hidden'
        }
      }
      // שוליים מראה – בעמוד זוגי כל התוכן של הגיליון זז (pagewrite/mirror.js)
      const dx = mirrorShift(docState.meta, index)
      if (dx) {
        const inner = el('div', {
          class: 'pw-mirror-box',
          style: { position: 'absolute', left: dx + 'px', top: '0', width: '100%', height: '100%' }
        })
        inner.append(...sheet.childNodes)
        sheet.append(inner)
      }
      top = end.gap.getBoundingClientRect().bottom
    }
  } catch (error) {
    root.replaceChildren()
    services.toast(error.message)
    return false
  } finally {
    root.classList.remove('preparing-sheets')
  }
  if (opts.into) {
    const shells = [...root.querySelectorAll(':scope > .standard-print-shell')]
    opts.into.append(...shells)
    root.replaceChildren()
    return { W: P.w, H: P.h, count: shells.length, from: 1 }
  }
  const cleanup = () => {
    if (root.firstElementChild?.nextElementSibling?.matches('.standard-print-shell')) root.replaceChildren()
  }
  window.addEventListener('afterprint', cleanup, { once: true })
  printRoot() // PDF ותצוגה מקדימה (במפעיל), אחרת חלון ההדפסה
  return true
}
