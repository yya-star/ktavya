// גיליון הדפסה של עמוד אחד מדפי הכתיבה (פריסת הדפסה): עותק של התוכן של העמוד במקומו המדויק, עם הכותרת,
// הביאורים ומספר העמוד. משמש להדפסה (standardprint.js) ולחלונית העימוד (printpane.js), שבונה מחדש רק עמודים
// שהשתנו – ולכן המידות של בלוקי העורך נקראות רק כשצריך. המיקומים ביחידות CSS של הדף, בלי זום.
import { docState } from '../../ctx/doc.js'
import { hideMarks } from '../../doc/objectmark.js'
import { el } from '../../util.js'
import { mirrorShift } from './pagewrite/mirror.js'
import { setSize } from './pagewrite/pagesizes.js'
import { MM } from './pagewrite/shared.js'
import { keepFloats } from './sheetfloats.js'
import { dressSheet } from './pagewrite/sheets.js'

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

// חלק שכולו בתוך פסקה אחת של רשימה או ציטוט מועתק עם העוטפים שלו
function piecesOf(range, source) {
  let out = range.cloneContents()
  for (let e = range.commonAncestorContainer; e !== source; e = e.parentElement) {
    if (e.nodeType !== 1) continue
    const box = e.cloneNode(false)
    box.append(out)
    out = box
  }
  return out
}
// פריט שהתחיל בעמוד הקודם ממשיך בלי התווית שלו ובלי הזחת השורה הראשונה. גבול שלפני תחילת הפסקה לא חותך אותה
function continueItem(source, copy, marker) {
  const block = marker.closest('p'),
    before = document.createRange()
  if (!block || !source.contains(block)) return
  before.selectNodeContents(block)
  before.setEndBefore(marker)
  if (!before.toString().trim()) return
  const first = copy.querySelector('p')
  first.style.textIndent = '0'
  for (let e = first.parentElement; e && e !== copy; e = e.parentElement) e.removeAttribute('data-label')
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
  copy.replaceChildren(piecesOf(range, source))
  // הרווח שלפני הפסקה ואחריה (גם של יישור הטורים) – רק בגיליון שבו היא מתחילה ובגיליון שבו היא נגמרת
  const bare = side => ['margin', 'padding'].forEach(k => copy.style.setProperty(k + '-' + side, '0', 'important'))
  if (continuation) {
    // ההזחה התלויה לפי הטקסט נקבעת בכלל שגובר על העיצוב של הפסקה (layout/typography.js)
    copy.style.setProperty('text-indent', '0', 'important')
    bare('top')
  }
  if (cut) bare('bottom')
  // השורה האחרונה בגיליון של פסקה שממשיכה אינה השורה האחרונה של הפסקה – מיושרת לשני הצדדים כמו בדף הכתיבה
  if (cut && getComputedStyle(source).textAlign === 'justify') {
    copy.style.textAlignLast = 'justify'
    hangSpace(copy)
  }
  if (continuation && source.matches('ol,ul,blockquote')) continueItem(source, copy, after)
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

// הרווח שבו נחתכה הפסקה עומד בדף הכתיבה מחוץ לשורה. בגיליון הוא סוף הטקסט, והיה מקצר את השורה ברוחב שלו
function hangSpace(copy) {
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT)
  let last = null
  while (walker.nextNode()) last = walker.currentNode
  if (last) last.data = last.data.replace(/ +$/, '')
}

// תיבה של כותרת מעוטרת רחבה כמו הטקסט שלה. הרוחב נמדד בזום של המסך, ובגודל ההדפסה הוא עלול להיות צר בשבריר פיקסל –
// והמילה האחרונה הייתה יורדת לשורה שנייה, על הטקסט שאחריה
const SLACK = 1
/** @param {HTMLElement} source @param {HTMLElement} copy @param {number} ratio */
function keepLines(source, copy, ratio) {
  const cs = getComputedStyle(source),
    inside = source.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
  if (inside < parseFloat(cs.lineHeight) * 1.6) copy.style.whiteSpace = 'nowrap'
  if (source.offsetWidth >= source.parentElement.clientWidth - 2) return
  copy.style.width = Math.ceil(parseFloat(copy.style.width)) + SLACK + 'px'
  copy.style.left =
    parseFloat(copy.style.left) -
    (parseFloat(copy.style.width) - source.getBoundingClientRect().width / ratio) / 2 +
    'px'
}

/** השם של כלל ‎@page לדף בגודל אחר @param {any} size */
const sheetPage = size => 'size' + Math.round(size.W) + 'x' + Math.round(size.H)
/** כללי ‎@page לדפים שגודלם שונה משל המסמך @param {any[]} pages */
export const sizedPages = pages =>
  [...new Map(pages.filter(pg => pg.g).map(({ g }) => [sheetPage(g), g]))]
    .map(([name, g]) => `@page ${name}{size:${g.W / MM}mm ${g.H / MM}mm;margin:0}`)
    .join('')

/** מה שמשותף לכל הגיליונות של עימוד אחד (נקרא אחרי שהעימוד של דפי הכתיבה הסתיים) */
export function sheetContext(pw) {
  pw.near.release()
  const paper = pw.paper,
    editor = docState.view.dom
  return {
    pw,
    paper,
    editor,
    ratio: pw.ratio(),
    bounds: paper.getBoundingClientRect(),
    box: editor.getBoundingClientRect(),
    geom: pw.geom(),
    P: docState.meta.layout.page,
    cols: !!pw.colInfo,
    nodes: [...editor.children],
    rects: [],
    scan: { top: -Infinity, at: 0 }, // מאיפה להמשיך לחפש את הבלוק הראשון של העמוד הבא
    sides: [...pw.margin.querySelectorAll('.pw-side')].map(node => ({ node, rect: node.getBoundingClientRect() }))
  }
}

function blockAt(ctx, i) {
  const rect = ctx.rects[i] || (ctx.rects[i] = ctx.nodes[i].getBoundingClientRect())
  return { node: ctx.nodes[i], rect }
}

/** ראש העמוד index על המסך: סוף הרווח שאחרי העמוד הקודם */
export function sheetTop(ctx, index) {
  const pw = ctx.pw
  return index ? pw.pageEls.get(pw.pages[index - 1].uid).gap.getBoundingClientRect().bottom : ctx.bounds.top
}

/**
 * התוכנית של הגיליון של העמוד index: קוראת רק מדפי הכתיבה ובונה את הגיליון מחוץ לדף. המיקומים בתוך העותק נמדדים
 * אחר כך, לכל הגיליונות יחד (placeSheets) – כל מדידה אחרי שינוי בדף פורסת אותו מחדש, ובחיבור גדול לכל פריסה יש מחיר קבוע.
 * flowClass – המחלקה של זרימת הטורים בגיליון: 'pw-print-cols' בהדפסה (כללי "יישור טורים" של העורך חלים עליה),
 * 'pw-pane-cols' בחלונית העימוד (שמיישרת כל גיליון בעצמה).
 */
function planSheet(ctx, index, flowClass) {
  const { pw, paper, ratio, box, cols, sides } = ctx
  const top = sheetTop(ctx, index)
  const pg = pw.pages[index],
    // מקטע של Word שהדף שלו בגודל אחר (pagewrite/pagesizes.js) יוצא משני צדי הדף באותה מידה
    size = pg.g,
    geom = size || ctx.geom,
    P = size ? { w: size.W / MM, h: size.H / MM } : ctx.P,
    bounds = { left: ctx.bounds.left - ((geom.W - ctx.geom.W) / 2) * ratio }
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
  for (const v of ['--pw-w', '--pw-top', '--pw-bottom', '--pw-room', '--pw-in', '--pw-out'])
    sheet.style.setProperty(v, paper.style.getPropertyValue(v))
  if (size) setSize(sheet.style, size)
  // A CSS page may be rounded to whole printer points. Reserve the exact
  // canvas inside a slightly shorter flow box to avoid an empty trailing sheet.
  const shell = el(
    'div',
    { class: 'standard-print-shell', style: { width: P.w + 'mm', height: P.h - 0.25 + 'mm' } },
    sheet
  )
  if (size) shell.style.setProperty('page', sheetPage(size))
  // מה שנמדד בעותק אחרי שהוא בדף: מחזיר פונקציה שמזיזה אותו למקומו
  let measure = () => () => {}
  // הבלוקים לפי הסדר: חיפוש מהמקום שבו נעצר העמוד הקודם (בהדפסה – כל העמודים ברצף)
  const n = ctx.nodes.length
  let first = top >= ctx.scan.top ? ctx.scan.at : 0
  while (first < n && blockAt(ctx, first).rect.bottom <= top + 0.05) first++
  ctx.scan = { top, at: first }
  let last = first
  while (last < n && blockAt(ctx, last).rect.top < bottom - 0.05) last++
  if (last > first) {
    const flow = ctx.editor.cloneNode(false)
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
    for (let i = first; i < last; i++) flow.append(copyForPrint(ctx.nodes[i]))
    // טורים – העותק נשאר בזרימה אחת עם אותם טורים ואותם גבולות (מוסתרים), ולכן האיזון יוצא זהה למסך
    if (cols) flow.classList.add(...flowClass.split(' '))
    sheet.append(flow)
    const elements = [...flow.children].map((e, i) => ({ e, src: blockAt(ctx, first + i) }))
    if (cols) {
      // טורים – רק התוכן של הגיליון הזה (חלקי פסקאות בין גבולות העמוד), בזרימה אחת: מה שנשאר מתאזן
      // בטורים בדיוק כמו קטע העמוד במסך, ולא חורג מהגיליון (מנוע ההדפסה לא מפצל אותו שוב).
      // Align the first glyph of the copy with the editor, taking collapsing margins into account.
      let align = null
      for (const { e, src } of elements) {
        if (e.matches('.pw-w')) {
          e.remove()
          continue
        }
        const g = fragmentOnSheet(src.node, e, top)
        if (!align)
          align = g ? { src: g.source.top, copy: g.copy } : { src: src.rect.top, copy: () => e.getBoundingClientRect() }
      }
      if (align)
        measure = () => {
          const d = align.copy().top - flow.getBoundingClientRect().top
          return () => (flow.style.top = (align.src - top) / ratio - d + 'px')
        }
    } else {
      // כל פסקה במקום שבו היא נמצאת בדף הכתיבה (לפי המקור, לא לפי זרימת העותק): פסקה שהעותק שלה יצא
      // בגובה אחר (המשך פסקה, הזחה) לא מזיזה את כל מה שאחריה בגיליון.
      const glyphs = []
      for (const { e, src } of elements) {
        const sr = src.rect
        if (e.matches('.pw-w') || sr.bottom <= top + 0.05 || sr.top >= bottom - 0.05) {
          e.remove()
          continue
        }
        const glyph = fragmentOnSheet(src.node, e, top)
        Object.assign(e.style, {
          position: 'absolute',
          boxSizing: 'border-box',
          width: sr.width / ratio + 'px',
          left: (sr.left - box.left) / ratio + 'px',
          top: (sr.top - top) / ratio + 'px',
          margin: '0',
          float: 'none'
        })
        if (src.node.matches('h1,h2,h3,h4,h5,h6') && src.node.className.includes('deco-')) keepLines(src.node, e, ratio)
        if (glyph) glyphs.push({ e, glyph })
      }
      keepFloats(elements, ratio)
      measure = () => {
        const flowTop = flow.getBoundingClientRect().top
        const moves = glyphs.map(({ e, glyph }) => [
          e,
          parseFloat(e.style.top) + (glyph.source.top - top) / ratio - (glyph.copy().top - flowTop)
        ])
        return () => moves.forEach(([e, y]) => (e.style.top = y + 'px'))
      }
    }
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
  const header = index ? pw.pageEls.get(pw.pages[index - 1].uid).top : pw.firstHeader
  for (const part of [header, end.endBox, end.notesBox, end.foot]) {
    if (!part) continue
    if (part === header && !part.textContent) continue
    if (part.hidden) continue
    if (part === end.foot) {
      if (!end.num.textContent) continue
      const rect = end.num.getBoundingClientRect()
      const label = copyForPrint(end.num),
        // שלושה אזורים עומדים ברשת לרוחב הטקסט, ומספר לבדו – במקום שנמדד
        zones = label.classList.contains('pw-zones')
      Object.assign(label.style, {
        position: 'absolute',
        ...(zones ? { boxSizing: 'border-box', width: rect.width / ratio + 'px' } : { display: 'block' }),
        whiteSpace: 'nowrap',
        margin: '0',
        left: (rect.left - bounds.left) / ratio + 'px',
        top: (rect.top - top) / ratio + 'px'
      })
      sheet.append(label)
      continue
    }
    const r = part.getBoundingClientRect(),
      copy = copyForPrint(part)
    for (const row of copy.querySelectorAll('.pw-row[data-nid]')) {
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
      copy.className = 'pw-running-print'
      copy.style.height = r.height / ratio + 'px'
    }
    wrap.append(copy)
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
  dressSheet(pw, index, sheet)
  return { index, shell, measure }
}

/**
 * בונה את הגיליונות של העמודים indices לתוך host (בדף ולא מוסתר – המיקומים נמדדים), ומחזיר את המעטפות
 * (standard-print-shell) לפי הסדר. קודם כל הקריאות מדפי הכתיבה, אחר כך הגיליונות נכנסים לדף, ומדידה אחת לכולם.
 * failed(index, error) – מעטפת במקום עמוד שאי אפשר לבנות; בלעדיה – השגיאה נזרקת.
 */
export function buildSheets(ctx, indices, host, flowClass = 'pw-print-cols', failed = null) {
  const plans = indices.map(index => {
    try {
      return planSheet(ctx, index, flowClass)
    } catch (e) {
      if (!failed) throw e
      return { index, shell: failed(index, e), measure: () => () => {} }
    }
  })
  for (const p of plans) host.append(p.shell)
  const moves = plans.map(p => p.measure())
  for (const move of moves) move()
  for (const p of plans) hideMarks(p.shell)
  return plans.map(p => p.shell)
}
