// שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts).
// מדידה וחלוקה לעמודים: שורות, גבהים, פיצול ביאורים.
import { joinedRows } from '../../../doc/tablegrid.js'
import { schema } from '../../../doc/schema.js'
import { docState } from '../../../ctx/doc.js'
import { el } from '../../../util.js'
import { measureIndent } from '../../../layout/typography.js'
import { ruleStyle } from '../../../doc/notelook.js'
import { ORPHANS, WIDOWS, lowerBound, headRows, noteCols, noteGapsPx, lineOf } from './shared.js'
import { NotesAcc } from './notesacc.js'
import { ManyNotes } from './manynotes.js'
import { colsAt } from './cols.js'
import { printLayoutOn } from '../printlayout.js'
import { sizeAt } from './pagesizes.js'
import { columnBreaks, noteColumns, wordRuns } from './wordcols.js'
import { headingStart, headingKeepLines, pageIsOdd } from '../../../doc/pagerules.js'
import { placedAttrs } from '../../../doc/placelook.js'

// בטורים בלוק נחתך לכמה מלבנים (אחד בכל טור) – הראשון והאחרון; x באמצע המלבן (לזיהוי הטור, pagewrite/cols.js)
const OFF = 3 // פיקסלים: סטייה של גבול שורה במדידה
const cx = r => (r.left + r.right) / 2
function edgeRects(dom) {
  const rs = dom.getClientRects()
  if (rs.length < 2) {
    const box = dom.getBoundingClientRect()
    return [box, box]
  }
  return [rs[0], rs[rs.length - 1]]
}

/** גובה הכותרת שחוזרת בראש כל עמוד של טבלה @type {WeakMap<Element, { sig: any, height: number }>} */
const repeated = new WeakMap()

export class PWMeasure {
  markWidth(pos, ratio) {
    const d = docState.view.nodeDOM(pos)
    const nl = d?.querySelector?.(':scope > .nl')
    return nl ? nl.getBoundingClientRect().width / ratio : null
  }
  // רוחב כל ציון בגוף (לזיהוי מספור מחדש שמשנה שורות)
  recordMarks(all, ratio, full) {
    if (full) this.markW = new Map()
    for (const n of all) {
      const mark = docState.labels.get(n.id)?.mark || ''
      const cached = this.markW.get(n.id)
      if (cached && cached.mark === mark) continue
      const width = this.markWidth(n.pos, ratio)
      if (width != null) this.markW.set(n.id, { mark, w: width })
    }
  }
  // חלון מדידה: גבולות העמודים win.from..win.to יוצאים מהזרימה; מה שאחריהם נשאר במקומו (הוא מתחת, ולא משפיע)
  extendWindow(win, old, to, ctx) {
    if (win.all) return
    const prevTo = win.to
    win.to = Math.min(old.length - 1, Math.max(win.to, to))
    for (let j = win.from; j <= win.to; j++) this.pageEls.get(old[j]?.uid)?.el.parentElement?.classList.add('pw-m')
    if (win.to >= old.length - 1) win.all = true
    if (ctx && win.to !== prevTo) {
      ctx.rects.clear()
      ctx.lineCache.clear()
      const b = docState.view.dom.getBoundingClientRect().top
      ctx.Y = v => (v - b) / ctx.ratio
    }
  }
  windowEndPos(win, old, mapped) {
    if (win.all) return Infinity
    const p = old[win.to + 1]
    if (!p || !p.brk) return Infinity
    const b = mapped.get(p.uid)
    return b == null ? Infinity : b
  }
  // העמודים הישנים מ־j והלאה: האם גובה הביאורים שלהם לא השתנה (למשל מספור חדש שמשנה רוחב תווית)
  tailSame(old, j, heights) {
    for (let q = j; q < old.length; q++) {
      const acc = new NotesAcc(heights)
      acc.addItems(old[q].notes)
      if (Math.abs(acc.h - (old[q].est || 0)) > 0.5) return false
    }
    return true
  }
  // מצב ההתחלה של עמוד שמתחיל בגבול ישן (במיקום pos)
  stateAt(ctx, kind, pos) {
    if (pos == null) return null
    const { leaves } = ctx
    if (kind === 'block') {
      const i = leaves.findIndex(L => L.blockPos === pos || L.pos >= pos)
      if (i < 0) return null
      const e = this.blockEdges(ctx, leaves[i].blockPos)
      return e ? { i, li: 0, y0: e.top } : null
    }
    const i = lowerBound(leaves, pos + 1) - 1
    const leaf = leaves[i]
    if (!leaf || !leaf.text || pos <= leaf.pos || pos >= leaf.end) return null
    const lines = this.linesOf(ctx, leaf)
    for (let li = 1; li < lines.length; li++) {
      const s = this.lineStart(ctx, leaf, lines, li)
      if (s === pos) {
        leaf.lineStarts = leaf.lineStarts || []
        leaf.lineStarts[li] = s
        return { i, li, y0: this.lineEdge(ctx, leaf, lines, li - 1) }
      }
      if (s != null && s > pos) break
    }
    return null
  }

  // היחידות שאפשר לשבור ביניהן: פסקה/כותרת (נחתכת בין שורות) או בלוק אטומי (תמונה, טבלה, מפריד, דף שער)
  // בפריסת הדפסה (rows) טבלה נחתכת בין שורות: כל שורה היא יחידה, וגבול עמוד בין שורות הוא שורת טבלה (render.js wrap)
  // info – הטורים: טבלה שעומדת בטור לא נחתכת (coltables.js)
  leaves(doc, rows = false, info = null) {
    const out = []
    let opens = null // מקטע שמתחיל בעמוד זוגי או אי־זוגי: הבלוק הראשון שלו
    // joined – שורה שתא ממוזג מחבר לשורה שמעליה
    const visit = (node, pos, blockPos, depth, joined = false) => {
      const name = node.type.name,
        role = node.type.spec.tableRole
      if (
        node.isTextblock ||
        node.isAtom ||
        node.isLeaf ||
        (role === 'table' && (!rows || colsAt(info, pos, true) > 0)) ||
        (role === 'row' && rows) ||
        name === 'title_page'
      ) {
        // עמוד חדש לפני פסקה ("מתחילה בעמוד חדש") ולפני כותרת לפי סגנונה או "פתיחת פרק" (doc/pagerules.js); parity – אי־זוגי/זוגי
        const top = pos === blockPos && depth <= 1,
          start = top ? headingStart(docState.meta, node) : null
        out.push({
          pos,
          end: pos + node.nodeSize,
          node,
          blockPos,
          depth,
          text: node.isTextblock,
          heading: name === 'heading',
          row: role === 'row',
          joined,
          parity: start === 'odd' || start === 'even' ? start : opens,
          keepLines: top ? headingKeepLines(docState.meta, node) : 0,
          forceBefore: name === 'title_page' || !!node.attrs.breakBefore || !!start,
          keep: !!node.attrs.keepTogether,
          keepNext: !!node.attrs.keepNext,
          forceAfter:
            name === 'page_break' ||
            name === 'title_page' ||
            (name === 'section_break' && node.attrs.start !== 'continuous')
        }) // מקטע רציף – בלי עמוד חדש
        opens = name === 'section_break' && /^(odd|even)$/.test(node.attrs.start) ? node.attrs.start : null
        return
      }
      let first = true
      const joins = role === 'table' ? joinedRows(node) : null
      node.forEach((child, off, i) => {
        const cp = pos + 1 + off
        visit(child, cp, first ? blockPos : cp, depth + 1, !!joins?.has(i))
        first = false
      })
    }
    doc.forEach((node, off) => visit(node, off, off, 1))
    if (docState.meta.word) this.wordLeaves(doc, out)
    return out
  }
  // מסמך Word: מקטע שמתחיל בעמוד חדש, ומעבר טור בתוך פסקה
  wordLeaves(doc, out) {
    const pkg = docState.tab?.wordPkg
    for (const leaf of out) leaf.colAt = leaf.text ? columnBreaks(leaf.node, leaf.pos, pkg) : []
    for (const run of wordRuns(doc, pkg)) {
      if (!/^(page|odd|even)$/.test(run.next)) continue
      const i = out.findIndex(leaf => leaf.blockPos >= run.to)
      if (i < 1) continue
      out[i - 1].forceAfter = true
      if (run.next !== 'page') out[i].parity = run.next
    }
  }
  // מדידת יחידה (בעצלות, רק כשצריך)
  rect(ctx, leaf) {
    if (leaf.end > ctx.maxEnd) ctx.maxEnd = leaf.end
    let lineRects = ctx.rects.get(leaf)
    if (lineRects) return lineRects
    const dom = ctx.flow ? ctx.flow.dom(leaf.pos) : ctx.view.nodeDOM(leaf.pos)
    if (!(dom instanceof HTMLElement))
      lineRects = { top: 0, bottom: 0, mt: 0, mb: 0, rtl: true, dom: null, missing: true }
    else {
      const style = getComputedStyle(dom),
        [f, l] = edgeRects(dom)
      lineRects = {
        dom,
        top: ctx.Y(f.top, cx(f)),
        bottom: ctx.Y(l.bottom, cx(l)),
        mt: parseFloat(style.marginTop) || 0,
        mb: parseFloat(style.marginBottom) || 0,
        rtl: style.direction !== 'ltr'
      }
    }
    ctx.rects.set(leaf, lineRects)
    return lineRects
  }

  // שורות של פסקה (במצב מדידה): מקבצים את המלבנים לפי גובה
  linesOf(ctx, leaf) {
    if (ctx.lineCache.has(leaf)) return ctx.lineCache.get(leaf)
    const leafRect = this.rect(ctx, leaf)
    const lines = []
    if (leafRect.dom) {
      // רק צומתי טקסט של הפסקה עצמה (לא תוכן של גבול עמוד שנמצא בתוכה)
      const range = document.createRange(),
        rects = []
      const walker = document.createTreeWalker(leafRect.dom, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode: n =>
          n.nodeType === 1
            ? /** @type {Element} */ (n).classList.contains('pw-w')
              ? NodeFilter.FILTER_REJECT
              : NodeFilter.FILTER_SKIP
            : NodeFilter.FILTER_ACCEPT
      })
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        range.selectNodeContents(node)
        const mark = !!node.parentElement.closest('.nref')
        for (const r of range.getClientRects()) {
          const t = ctx.Y(r.top, cx(r))
          if (r.height > 0) rects.push({ t, b: ctx.Y(r.bottom, cx(r)), text: mark ? NaN : t })
        }
      }
      rects.sort((a, b) => a.t - b.t)
      for (const r of rects) {
        const last = lines[lines.length - 1]
        if (last && r.t < last.b - 2) {
          last.b = Math.max(last.b, r.b)
          last.t = Math.min(last.t, r.t)
          if (!(last.text <= r.text)) last.text = Number.isNaN(r.text) ? last.text : r.text
        } else lines.push({ ...r })
      }
    }
    ctx.lineCache.set(leaf, lines)
    return lines
  }

  // המיקום שבו מתחילה שורה j של הפסקה: חיפוש בינארי על המיקומים (סדר השורות עולה עם המיקום)
  lineStart(ctx, leaf, lines, j) {
    const { view, doc, Y } = ctx
    const line = lines[j]
    const out = p => {
      const $p = doc.resolve(p)
      return $p.depth > leaf.depth ? $p.before(leaf.depth + 1) : p
    }
    const after = p => {
      const $p = doc.resolve(p)
      return $p.depth > leaf.depth ? $p.after(leaf.depth + 1) : p
    }
    const midY = p => {
      try {
        const coords = ctx.flow ? ctx.flow.coords(p) : view.coordsAtPos(p, 1)
        return Y((coords.top + coords.bottom) / 2, cx(coords))
      } catch (e) {
        return null
      }
    }
    const pred = p => {
      const y = midY(p)
      return y != null && y >= line.t - 0.5
    }
    let lo = leaf.pos + 1,
      hi = leaf.end - 1
    for (let guard = 0; lo < hi && guard < 64; guard++) {
      const m = (lo + hi) >> 1,
        a = out(m)
      if (pred(a)) hi = a
      else lo = after(m + 1)
    }
    lo = out(lo)
    const y = midY(lo)
    if (y == null || y < line.t - 0.5 || y > line.b + 0.5 || lo <= leaf.pos + 1) return null
    return lo
  }

  // גבולות מדויקים לשבירה לפני בלוק: סוף העמוד (תחתית האח הקודם + השוליים שלו) ותחילת העמוד הבא
  blockEdges(ctx, blockPos) {
    const { view, Y } = ctx
    const dom = ctx.flow ? ctx.flow.dom(blockPos) : view.nodeDOM(blockPos)
    if (!(dom instanceof HTMLElement)) return null
    const blockNode = ctx.doc.nodeAt(blockPos)
    if (blockNode && blockPos + blockNode.nodeSize > ctx.maxEnd) ctx.maxEnd = blockPos + blockNode.nodeSize
    const style = getComputedStyle(dom)
    const firstEdge = edgeRects(dom)[0]
    const top = Y(firstEdge.top, cx(firstEdge)) - (parseFloat(style.marginTop) || 0)
    let prev = ctx.flow ? ctx.flow.before(dom) : dom.previousElementSibling
    while (prev && prev.classList.contains('pw-w')) prev = prev.previousElementSibling
    let end = top
    if (prev) {
      const l = edgeRects(prev)[1]
      end = Y(l.bottom, cx(l)) + (parseFloat(getComputedStyle(prev).marginBottom) || 0)
    }
    return { end, top }
  }

  // גובה שורות הכותרת של טבלה שחוזרות בראש עמוד שמתחיל באמצע הטבלה
  headRepH(ctx, L) {
    if (!L?.row || L.blockPos !== L.pos) return 0
    const info = headRows(ctx.doc, L.blockPos)
    if (!info) return 0
    const tbl = docState.view.nodeDOM(info.tablePos)
    const table = tbl?.matches?.('table') ? tbl : tbl?.querySelector?.('table')
    if (!table) return 0
    if (!table.getClientRects().length) {
      // בכתיבה בחיבור גדול עמודים רחוקים מוסתרים (near.js), והכותרת שלהם לא השתנתה
      const known = repeated.get(table)
      if (known?.sig === info.sig) return known.height
      this.near.release()
    }
    const rows = [...table.rows].filter(r => !r.classList.contains('pw-w')).slice(0, info.count),
      height = rows.reduce((a, r) => a + r.getBoundingClientRect().height, 0) / this.ratio()
    repeated.set(table, { sig: info.sig, height })
    return height
  }

  colPen(ctx) {
    return ctx.colLh && !ctx.exact ? (ctx.colLh * (ctx.colInfo.n - 1)) / ctx.colInfo.n : 0
  }
  // עמוד אחד: מוסיפים כל עוד הגוף והביאורים שעוגנו בו נכנסים
  /** @param {any} ctx @param {{i: number, li: number, y0: number, carry?: {n: any, from: number}}} st */
  onePage(ctx, state) {
    let { i, li, y0, carry, ei = 0, endOnly = false, flushPos = Infinity, skip = 0 } = state
    const { leaves, notes, heights, slot } = ctx,
      own = sizeAt(this.sized, leaves[i]?.pos ?? leaves.at(-1)?.pos),
      g = own || ctx.g
    // slot – טור אחד במסמך Word (fillcols.js): room – המקום לטקסט ולהערות, body – גובה הטקסט לכל היותר, end – סוף המקטע
    const stop = slot?.end ?? leaves.length,
      tall = slot?.body ?? Infinity
    const endNotes = ctx.endNotes || []
    // בטורים – capCut (עמוד שיצא ארוך מהמחושב, render.js colFix), ומרווח ביטחון: האיזון מעגל לשורות שלמות בכל טור.
    // בהערכה המדויקת (exactfit.js) אין מרווח ביטחון: כל עמוד נבדק מיד, ו־capAdj – כמה מקום להוריד בחישוב החוזר
    // עמוד שמתחיל באמצע טבלה עם שורת כותרת – העותק של הכותרת בראש העמוד תופס מקום
    const headH = endOnly ? 0 : this.headRepH(ctx, leaves[i])
    const capacity = slot
      ? slot.room
      : g.contentH - (ctx.cap ?? (this.capCut?.get(ctx.k) || 0)) - this.colPen(ctx) - headH - (ctx.capAdj || 0)
    const notesIn = (a, b) => notes.slice(lowerBound(notes, a), lowerBound(notes, b))
    // כותרת שצריכה עמוד אי־זוגי/זוגי והעמוד הזה הפוך – עמוד ריק לפניה (כמו בספרים). ctx.k – מספר העמוד מ־0
    const blank = slot ? null : this.blankBefore(ctx, state)
    if (blank) return blank
    const notesAcc = ctx.many || carry?.also ? new ManyNotes(heights, !!ctx.many) : new NotesAcc(heights)
    // המשך ביאור מהעמוד הקודם: עד 60% מהעמוד, והשאר ממשיך הלאה. אחרי סוף הטקסט כל העמוד פנוי
    if (carry && heights.lh) {
      const room = capacity * (endOnly ? 1 : 0.6),
        forRows = room - heights.pad - (heights.head.get(carry.n.sys) || 0),
        most = endOnly
          ? notesAcc.linesIn(carry.n, forRows, Infinity)
          : Math.floor((forRows - heights.rowPad) / heights.lh)
      notesAcc.resume(carry, Math.max(2, most), room)
    }
    let endY = y0,
      pageBreak = null,
      placedAny = !!slot?.placed,
      nextY0 = null,
      floatEnd = y0 // תחתית תמונה שהטקסט עוטף: היא יכולה לרדת מתחת לפסקה האחרונה שלידה
    const hist = []
    // הערות סיום שהגיע זמנן (לפני המיקום P) – אחרי הטקסט בעמוד, כל עוד יש מקום; false = נשארו לעמוד הבא
    const endList = []
    let endH = 0,
      endState = null
    const flushEnd = P => {
      const seen = new Set(endList.map(n => n.sys))
      while (ei < endNotes.length && endNotes[ei].pos < P) {
        const n = endNotes[ei],
          h =
            (heights.row.get(n.id) || 0) +
            (seen.has(n.sys) ? 0 : heights.head.get(n.sys) || 0) +
            (endList.length ? 0 : heights.pad)
        if (endY - y0 + notesAcc.h + endH + h > capacity + 0.5 && (endList.length || placedAny)) return false
        endList.push(n)
        endH += h
        seen.add(n.sys)
        ei++
        placedAny = true
      }
      return true
    }
    const endPage = (pos, P) => {
      pageBreak = { kind: 'endpage', pos }
      endState = { flushPos: P }
    }
    if (endOnly) {
      if (!flushEnd(flushPos)) endPage(i < leaves.length ? leaves[i].blockPos : ctx.doc.content.size, flushPos)
      else if (i < leaves.length) {
        pageBreak = { kind: 'block', pos: leaves[i].blockPos, forced: true }
        nextY0 = y0
      }
      i = pageBreak ? i : leaves.length
    }
    const blockBreak = idx => {
      const L = leaves[idx],
        e = this.blockEdges(ctx, L.blockPos)
      pageBreak = { kind: 'block', pos: L.blockPos }
      if (L.row && L.blockPos === L.pos) pageBreak.row = true
      if (e) {
        endY = e.end
        nextY0 = e.top
      }
    }
    while (!endOnly && i < stop) {
      const leaf = leaves[i],
        leafRect = this.rect(ctx, leaf)
      if (leafRect.missing) {
        i++
        li = 0
        continue
      }
      if (leaf.forceBefore && placedAny) {
        blockBreak(i)
        pageBreak.forced = true
        break
      } // forced – עמוד חדש מכוון (כותרת 'עמוד ראשון שונה')
      const from = skip || (li ? (leaf.lineStarts?.[li] ?? leaf.pos) : leaf.pos)
      // "מעבר טור" של Word בתוך הפסקה: מה שאחריו עובר לטור הבא, ובטור אחד – לעמוד הבא
      const colPos = leaf.colAt?.find(p => p > from)
      if (colPos) {
        const cut = this.columnCut(ctx, leaf, li, colPos),
          before = cut && notesIn(from, colPos),
          fits = cut && cut.y - y0 <= tall + 0.5 && notesAcc.fit(before, capacity + 0.5 - (cut.y - y0))
        if (fits) {
          notesAcc.add(before, fits)
          endY = Math.max(endY, cut.y)
          pageBreak = { kind: 'inline', pos: colPos, col: true, line: lineOf(leafRect.dom, leaf.node) }
          li = cut.li
          nextY0 = cut.y
          placedAny = true
          skip = colPos
          break
        }
      }
      skip = 0
      const notesHere = notesIn(from, leaf.end)
      const whole = leafRect.bottom + leafRect.mb
      const over = whole - y0 > tall + 0.5
      let fitW = over ? null : notesAcc.fit(notesHere, capacity + 0.5 - (whole - y0))
      // הפסקה נכנסת רק אם ביאור נחתך: קודם חיתוך בתוך הפסקה שבו כל הביאורים נשלמים בעמוד
      // "שמור את שורות הפסקה יחד": נחתכת רק פסקה שלא נכנסת גם בעמוד ריק
      const cuttable = leaf.text && !(leaf.keep && placedAny)
      if (fitW?.split && cuttable) {
        const done = this.trySplit(ctx, leaf, li, y0, notesAcc, capacity, notesIn, true, true)
        if (done) {
          notesAcc.add(done.notes, done.res)
          endY = done.endY
          pageBreak = { kind: 'inline', pos: done.pos, ...(slot && { line: lineOf(leafRect.dom, leaf.node) }) }
          li = done.next
          nextY0 = done.nextTop
          placedAny = true
          break
        }
      }
      if (fitW) {
        hist.push({ i, endY, snap: notesAcc.snap() })
        notesAcc.add(notesHere, fitW)
        endY = whole
        if (placedAttrs(leaf.node.attrs).wrap === 'around') floatEnd = Math.max(floatEnd, whole)
        placedAny = true
        i++
        li = 0
        // ביאור נחתך בעמוד: עוד גוף רק היה מקצר אותו (עד שתי שורות) – העמוד נגמר כאן
        if (fitW.split && i < stop) {
          blockBreak(i)
          break
        }
        if (leaf.forceAfter && i < stop) {
          if (endNotes.length && leaf.node.type.name === 'section_break' && !flushEnd(leaf.pos)) {
            endPage(leaves[i].blockPos, leaf.pos)
            break
          }
          blockBreak(i)
          pageBreak.forced = true
          break
        }
        continue
      }
      let split = cuttable ? this.trySplit(ctx, leaf, li, y0, notesAcc, capacity, notesIn, true) : null
      if (cuttable && !slot && !docState.meta.word && leaf.node.attrs.widow !== true)
        split = this.loosen(ctx, leaf, li, y0, notesAcc, capacity, notesIn, split, endY)
      if (!split && !placedAny && leaf.text) {
        split = this.trySplit(ctx, leaf, li, y0, notesAcc, capacity, notesIn, false)
        if (slot && carry && (!split?.res || split.res.keep != null)) split = null
      }
      // "לפחות N שורות אחרי הכותרת" – אם הפסקה שאחרי הכותרת נחתכת עם פחות שורות, הכותרת עוברת לעמוד הבא
      const keepN = li === 0 && hist.length > 1 && hist[hist.length - 1].i === i - 1 ? leaves[i - 1]?.keepLines || 0 : 0
      if (split && keepN && split.next < keepN) {
        const last = hist[hist.length - 1]
        i = last.i
        notesAcc.restore(last.snap)
        endY = last.endY
        blockBreak(i)
        break
      }
      if (split) {
        notesAcc.add(split.notes, split.res)
        endY = split.endY
        pageBreak = { kind: 'inline', pos: split.pos, ...(slot && { line: lineOf(leafRect.dom, leaf.node) }) }
        li = split.next
        nextY0 = split.nextTop
        placedAny = true
        break
      }
      // טור של Word שעוד לא נכנס אליו טקסט: אם הוא מתחיל בהמשך של הערה או באמצע פסקה, הטקסט מחכה לטור או לעמוד הבא
      if (slot && !hist.length && (carry || (li && placedAny))) {
        if (li) pageBreak = { kind: 'inline', pos: from }
        else blockBreak(i)
        endY = nextY0 = y0
        break
      }
      if (!placedAny) {
        // שום דבר לא נכנס והעמוד ריק: לוקחים את היחידה כולה (העמוד מתארך) כדי לא להיתקע
        notesAcc.add(notesHere, slot && notesAcc.defer(notesHere, capacity + 0.5 - (whole - y0)))
        endY = whole
        placedAny = true
        i++
        li = 0
        if (i < stop) blockBreak(i)
        break
      }
      // כותרת, ופסקה עם "שמור עם הפסקה הבאה", לא נשארות אחרונות בעמוד. רצף של פסקאות כאלה עובר יחד
      const all = { i, endY, snap: notesAcc.snap() }
      for (let held = !!leaves[i - 1]?.heading; li === 0 && hist.length > 1 && hist.at(-1).i === i - 1; held = false) {
        if (!held && !leaves[i - 1].keepNext) break
        const last = hist.pop()
        i = last.i
        notesAcc.restore(last.snap)
        endY = last.endY
      }
      // רצף שתופס את כל העמוד לא יכול לעבור יחד, ו־Word מתעלם בו מההוראה. אחרת היתה נשארת בעמוד פסקה אחת
      if (docState.meta.word && i < all.i && hist.length === 1 && leaves[i - 1].keepNext) {
        notesAcc.restore(all.snap)
        ;({ i, endY } = all)
      }
      // שורות שתא ממוזג מחבר ביניהן עוברות יחד, אלא אם הן פותחות את העמוד או שאין להן מקום גם בעמוד ריק
      let group = i,
        groupEnd = i
      while (group > 0 && leaves[group].joined) group--
      while (group < i && leaves[groupEnd + 1]?.joined) groupEnd++
      if (this.rect(ctx, leaves[groupEnd]).bottom - this.rect(ctx, leaves[group]).top > capacity) group = i
      const at = group < i ? hist.findIndex(h => h.i === group) : -1
      if (at > 0) {
        i = group
        notesAcc.restore(hist[at].snap)
        endY = hist[at].endY
      }
      blockBreak(i)
      break
    }
    if (!pageBreak && ei < endNotes.length && !flushEnd(Infinity)) endPage(ctx.doc.content.size, Infinity)
    // הערה בסוף החיבור שארוכה מהעמוד ממשיכה בעמוד של הערות בלבד
    if (!pageBreak && !slot && !docState.meta.word && printLayoutOn() && notesAcc.carryOut())
      endPage(ctx.doc.content.size, Infinity)
    if (!pageBreak && !slot) notesAcc.unsplit() // בטור של Word ההמשך עובר לטור הבא
    endY = Math.max(endY, floatEnd)
    const carryOut = pageBreak || slot ? notesAcc.carryOut() : null
    if (pageBreak?.kind === 'inline' && ctx.colInfo && !slot)
      pageBreak.line = lineOf(this.rect(ctx, leaves[i]).dom, leaves[i].node)
    const page = {
      uid: ++this.uidSeq,
      y0,
      endY,
      notes: notesAcc.list,
      est: notesAcc.h,
      brk: pageBreak,
      carryIn: carry || null,
      carryOut,
      endList,
      endH,
      headH,
      ...(own && { g: own })
    }
    if (!pageBreak) return { page, next: null }
    if (endState)
      return {
        page,
        next: {
          i,
          li: 0,
          y0: endOnly ? y0 : i < leaves.length ? this.blockTop(ctx, leaves[i], endY) : endY,
          carry: carryOut,
          ei,
          endOnly: true,
          flushPos: endState.flushPos
        }
      }
    if (nextY0 == null) {
      const leafRect = leaves[i] && this.rect(ctx, leaves[i])
      nextY0 = leafRect ? leafRect.top - leafRect.mt : endY
    }
    return { page, next: { i, li, y0: nextY0, carry: carryOut, ei, ...(pageBreak.col && { skip }) } }
  }
  blankBefore(ctx, state) {
    const { i, li, y0, carry, endOnly } = state,
      L0 = ctx.leaves[i]
    if (
      endOnly ||
      li !== 0 ||
      !L0?.parity ||
      !(ctx.k > 0) ||
      state.blankDone ||
      (L0.parity === 'odd') === pageIsOdd(docState.meta, ctx.k)
    )
      return null
    const page = {
      uid: ++this.uidSeq,
      y0,
      endY: y0,
      notes: [],
      est: 0,
      brk: { kind: 'block', pos: L0.blockPos, forced: true, blank: true },
      carryIn: carry || null,
      carryOut: carry || null,
      endList: [],
      endH: 0,
      headH: 0,
      g: sizeAt(this.sized, L0.pos)
    }
    return { page, next: { ...state, blankDone: true } }
  }
  blockTop(ctx, L, dflt) {
    const R = this.rect(ctx, L)
    return R && !R.missing ? R.top - R.mt : dflt
  }

  // גובה השורה של הפסקה כפי שנמדדה, לשורה שלפני מעבר (render.js lineEnd)
  lineH(ctx, leaf) {
    const { dom } = this.rect(ctx, leaf)
    return (dom && parseFloat(getComputedStyle(dom).lineHeight)) || 0
  }
  // השורה שמתחילה במקום pos (אחרי מעבר טור), והגובה שבו היא מתחילה
  columnCut(ctx, leaf, li, pos) {
    const lines = this.linesOf(ctx, leaf)
    for (let k = li; k < lines.length; k++) {
      const s = this.lineStart(ctx, leaf, lines, k)
      if (s === pos) {
        leaf.lineStarts = leaf.lineStarts || []
        leaf.lineStarts[k] = s
        return { li: k, y: lines[k].t - Math.max(0, (this.lineH(ctx, leaf) - (lines[k].b - lines[k].t)) / 2) }
      }
      if (s != null && s > pos) break
    }
    return null
  }

  // הגבול בין השורה k לשורה שאחריה: באמצע בין המלבנים שלהן (המלבן של הטקסט קטן מגובה השורה). ציון גבוה או נמוך מהטקסט
  // מזיז את האמצע בפיקסל או שניים, ולכן קודם לפי הטקסט של השורה הבאה: הוא עומד מראש השורה כמו בשורה הראשונה של הפסקה
  lineEdge(ctx, leaf, lines, k) {
    const mid = (lines[k].b + lines[k + 1].t) / 2
    if (ctx.slot || ctx.colInfo || docState.meta.word) return mid
    const byText = lines[k + 1].text - (lines[0].text - this.rect(ctx, leaf).top)
    return Math.abs(byText - mid) < OFF ? byText : mid
  }

  // רווח של יותר משתי שורות בסוף העמוד גרוע משורה בודדת של פסקה, כמו בתבניות (layout/lines/flow.js, loose)
  loosen(ctx, leaf, li, y0, acc, cap, notesIn, split, endY) {
    const left = cut =>
      cut ? cap - (cut.endY - y0) - (cut.res?.split ? Infinity : acc.with(cut.notes)) : cap - (endY - y0) - acc.h
    const blank = left(split)
    if (blank <= this.lineH(ctx, leaf) * 2) return split
    const other = this.trySplit(ctx, leaf, li, y0, acc, cap, notesIn, true, false, true)
    return other && left(other) < blank ? other : split
  }

  // החיתוך הגדול ביותר בתוך פסקה שנכנס עם הביאורים שלו. strict: כללי אלמנה ויתומה וביאורים.
  // חיתוך שבו ביאור נחתך לעמוד הבא – רק אם אין חיתוך נמוך יותר שבו כל הביאורים נשלמים בלי להשאיר רווח ריק;
  // whole: רק חיתוך כזה
  trySplit(ctx, leaf, li, y0, acc, cap, notesIn, strict, whole = false, single = false) {
    const lines = this.linesOf(ctx, leaf)
    const lineCount = lines.length
    if (lineCount - li < 2) return null
    let splitCut = null
    const pairs = strict && !single && leaf.node.attrs.widow !== false // בפסקה שמותר בה, שורה בודדת נשארת לבדה
    leaf.lineStarts = leaf.lineStarts || []
    const from = li ? (leaf.lineStarts[li] ?? leaf.pos) : leaf.pos
    for (let k = lineCount - 2; k >= li; k--) {
      const onPage = k - li + 1,
        rest = lineCount - 1 - k
      if (pairs && li === 0 && onPage < ORPHANS && lineCount > ORPHANS) continue
      if (pairs && rest < WIDOWS && lineCount > WIDOWS) continue
      const mid = this.lineEdge(ctx, leaf, lines, k)
      if (mid - y0 + acc.minH() > cap + 0.5 || mid - y0 > (ctx.slot?.body ?? Infinity) + 0.5) continue
      let pos = leaf.lineStarts[k + 1]
      if (pos == null) {
        pos = this.lineStart(ctx, leaf, lines, k + 1)
        if (pos == null) continue
        leaf.lineStarts[k + 1] = pos
      }
      if (pos <= from) continue
      const notesHere = notesIn(from, pos)
      const room = cap + 0.5 - (mid - y0)
      const res = acc.fit(notesHere, room)
      const cutHere = { pos, endY: mid, notes: notesHere, res: res || null, next: k + 1, nextTop: mid }
      // בטור של Word, שורה אחת עם הציון שלה עדיפה על כמה הערות ארוכות שלא נכנסות: האחרונות מתחילות בטור הבא
      if (!strict && (res || !ctx.slot)) return cutHere
      if (!strict) {
        splitCut = { ...cutHere, res: acc.defer(notesHere, room) }
        continue
      }
      if (!res) continue
      if (!res.split) {
        // כל הביאורים נשלמים; מתקבל אם הרווח הריק שנשאר קטן משורה וחצי של גוף
        const gap = room - acc.with(notesHere)
        if (gap < (lines[k + 1].t - lines[k].t) * 1.5) return cutHere
        return whole ? null : (!docState.meta.word && splitCut) || cutHere
      }
      if (!splitCut && !whole) return cutHere
    }
    return splitCut
  }

  // ---------- מדידת ביאורים ----------
  sysSig(sysId, settings) {
    const sys = docState.sys(sysId)
    return [
      sys.name,
      sys.color,
      sys.ruleWidth,
      sys.ruleColor,
      sys.ruleThickness,
      sys.ruleSpace,
      sys.sepLabel,
      !!sys.smartIndent,
      !!sys.lastCenter,
      docState.meta.layout.sections.find(sec => sec.systems?.includes(sysId))?.align,
      settings.showNestedOnWritingPages === true,
      ruleStyle(docState.meta, sysId),
      settings.pwTitles !== false,
      noteCols(sysId)
    ].join('|')
  }
  labelOf(n) {
    const label = docState.labels.get(n.id)
    return label ? label.label || label.mark || '' : ''
  }
  measureNotes(notes, settings) {
    const todo = [],
      heads = new Map()
    const res = { row: new Map(), head: new Map(), pad: 0, cols: new Map(), gaps: new Map() }
    const gaps = noteGapsPx(),
      wide = this.mnotes.style.width + '|' + [2, 3].map(gaps)
    for (const n of notes) {
      const fill = noteColumns(this.colInfo, n.pos),
        size = sizeAt(this.sized, n.pos)
      const key =
        [n.sys, this.labelOf(n), this.sysSig(n.sys, settings), wide].join('|') +
        (fill > 1 ? '|' + fill + '|' + this.colInfo.gap : '') +
        (size ? '|' + size.cw : '')
      const cached = this.hcache.get(n.node)
      if (cached && cached.key === key) res.row.set(n.id, cached.h)
      else todo.push({ n, key, fill, size })
      if (!heads.has(n.sys)) heads.set(n.sys, this.sysSig(n.sys, settings) + '|' + wide)
    }
    const headTodo = [...heads].filter(([s, k]) => this.headCache.get(s)?.key !== k)
    if (todo.length || headTodo.length || this.padH == null) {
      const els = []
      this.mnotes.replaceChildren()
      const box = el('div', { class: 'pw-sys' })
      this.mnotes.append(box)
      for (const t of todo) {
        const row = this.buildRow(t.n, false)
        const group = el('div', { class: 'pw-sys', 'data-sys': t.n.sys }, row.el)
        // מערכת בטורים: הביאור נמדד ברוחב טור
        const c = noteCols(t.n.sys)
        if (c > 1) group.style.width = `calc((100% - ${(c - 1) * gaps(c)}px) / ${c})`
        // מסמך Word: ההערה בתחתית הטור של הציון, וברוחב שלו
        else if (t.fill > 1) group.style.width = `calc((100% - ${(t.fill - 1) * this.colInfo.gap}mm) / ${t.fill})`
        // ההערה ברוחב של הדף שלה
        else if (t.size) group.style.width = t.size.cw + 'px'
        box.append(group)
        els.push([t, row.el])
      }
      const hEls = headTodo.map(([s, k]) => {
        const head = this.buildHead(s, settings)
        box.append(head)
        return [s, k, head]
      })
      const ratio = this.ratio()
      const padTop = parseFloat(getComputedStyle(this.mnotes).paddingTop) || 0,
        padBot = parseFloat(getComputedStyle(this.mnotes).paddingBottom) || 0
      this.padH = padTop + padBot
      // גובה שורה בביאור ומרווח השורה (לחלוקת ביאור ארוך בין עמודים)
      const probeRow = this.buildRow(
        { id: '_', sys: notes[0]?.sys || 's1', node: schema.nodes.note.create({ id: '_' }, schema.text('א')) },
        false
      )
      box.append(probeRow.el)
      const lineH = parseFloat(getComputedStyle(probeRow.txt).lineHeight)
      const rcs = getComputedStyle(probeRow.el)
      this.lhPx = lineH > 0 ? lineH : 0
      this.rowPadPx = (parseFloat(rcs.paddingTop) || 0) + (parseFloat(rcs.paddingBottom) || 0)
      // הזחת שורה שנייה: נמדדת בשורה עצמה לפני מדידת הגובה (היא יכולה להוסיף שורות)
      for (const [t, e] of els) {
        const txt = e.querySelector('.pw-txt.smart-indent')
        if (!txt) continue
        const indent = measureIndent(txt, false)
        txt.style.setProperty('--ky-indent', indent + 'px')
        this.indentCache.set(t.n.node, indent)
      }
      for (const [t, e] of els) {
        const height = e.getBoundingClientRect().height / ratio
        this.hcache.set(t.n.node, { key: t.key, h: height })
        res.row.set(t.n.id, height)
      }
      for (const [s, k, e] of hEls) this.headCache.set(s, { key: k, h: e.getBoundingClientRect().height / ratio })
      this.mnotes.replaceChildren()
    }
    for (const s of heads.keys()) {
      res.head.set(s, this.headCache.get(s)?.h || 0)
      const c = noteCols(s)
      if (c > 1) {
        res.cols.set(s, c)
        res.gaps.set(s, gaps(c))
      }
    }
    res.pad = this.padH || 0
    res.lh = this.lhPx || 0
    res.rowPad = this.rowPadPx || 0
    return res
  }
}
