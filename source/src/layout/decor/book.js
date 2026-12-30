// @ts-check
// רקע ומספרי שורות בעמודי הספר, אחרי העימוד ובלי לגעת בו. עמודים של כל המנועים בנויים מאותם אלמנטים, ולכן קובץ אחד
// מספיק לכולם. שינוי ברקע בלבד קורא לכאן שוב על העמודים שכבר מוצגים (ui/pages/pageview.js)
import { decorOf, hasBackdrop } from '../../doc/pagedecor.js'
import { basicMeta, isBasicLayout } from '../../doc/basiclayout.js'
import { geometry } from '../engine/measure.js'
import { measureCSS } from '../pagecss.js'
import { pageDecor, putDecor } from './draw.js'
import { labelsLayer, putLabels } from './labels.js'
import { LineCount, UNNUMBERED, columnsAt, columnsOf, sectionsOf, textLines } from './linecount.js'

const size = v => parseFloat(v) || 0
const at = page => +(page.dataset.page || 0)

/** מידות העמוד, לפי העמוד עצמו והמסגרת שלו (מקטע יכול להיות בדף או בשוליים משלו); במנוע הישן – לפי הגדרות העמוד
 * @returns {import('./draw.js').PageBox} */
function boxOf(page, meta) {
  const g = geometry(meta, at(page)),
    w = size(page.style.width) || g.pw,
    h = size(page.style.height) || g.ph,
    frame = page.querySelector(':scope > .flow-frame')?.style,
    top = frame ? size(frame.top) : g.top,
    right = frame ? size(frame.right) : g.mR,
    bottom = frame ? h - top - size(frame.height) : g.bottom,
    left = frame ? w - right - size(frame.width) : g.mL,
    head = page.querySelector(':scope > .phead'),
    num = page.querySelector(':scope > .pnum'),
    // מספר העמוד עומד למעלה או למטה
    above = [head?.style.top, num?.style.top].filter(Boolean).map(size)
  return {
    ...{ w, h, top, right, bottom, left },
    headTop: Math.min(top, ...above),
    footBottom: num?.style.bottom ? Math.min(bottom, size(num.style.bottom)) : bottom
  }
}

/** @param {any} r תוצאת העימוד @param {import('prosemirror-model').Node} doc @param {any} meta
 * @param {HTMLElement} stage שטח המדידה, לעמודים שעוד לא מוצגים */
export function dressBook(r, doc, meta, stage) {
  const m = isBasicLayout(meta) ? basicMeta(meta) : meta
  const backdrop = hasBackdrop(decorOf(meta))
  for (const page of r.els) putDecor(page, backdrop ? pageDecor(meta, at(page), boxOf(page, m)) : null)
  numberBook(r, doc, m, stage)
}

/** מספרי השורות בלבד – גם אחרי יישור הטורים, שמזיז שורות
 * @param {any} r @param {import('prosemirror-model').Node} doc @param {any} meta @param {HTMLElement} stage */
export function numberBook(r, doc, meta, stage) {
  const conf = decorOf(meta).lines
  r.plainDraw ||= r.draw
  r.draw = r.plainDraw
  if (!conf) return r.els.forEach(page => putLabels(page, null))
  const m = isBasicLayout(meta) ? basicMeta(meta) : meta,
    count = new LineCount(conf, sectionsOf(doc)),
    label = page => putLabels(page, labelsLayer(readPage(page, boxOf(page, m), count), conf, m))
  if (r.engine !== 'lines')
    return staged(r.els, stage, m, () =>
      r.els.forEach(page => {
        count.page()
        label(page)
      })
    )
  // במנוע השורות רק עמודים שליד המסך מצוירים. איפה הספירה עומדת בתחילת כל עמוד – לפי השורות שחושבו
  const starts = r.els.map((_, i) => {
    count.page()
    const state = count.state
    countLines(r.dataOf(i), count)
    return state
  })
  const one = i => {
    count.state = starts[i]
    label(r.els[i])
  }
  const drawn = r.els.flatMap((_, i) => (r.drawn(i) ? [i] : []))
  staged(
    drawn.map(i => r.els[i]),
    stage,
    m,
    () => drawn.forEach(one)
  )
  r.draw = i => {
    const fresh = r.plainDraw(i)
    if (fresh) staged([r.els[i]], stage, m, () => one(i))
    return fresh
  }
}

/** סופר את השורות של עמוד שעוד לא צויר @param {any} data (layout/lines/flow.js) @param {LineCount} count */
function countLines(data, count) {
  for (const { block, from, to } of data.body.flatMap(run => run.pieces || run.columns.flat())) {
    const { node } = block
    if (!node.isTextblock || node.attrs.noLineNum || block.note || block.end) continue
    count.take(node.attrs.id, block.solid ? block.textLines : to - from)
  }
}

/** קורא את השורות של הגוף מהעמוד עצמו, וממספר אותן
 * @param {HTMLElement} page @param {import('./draw.js').PageBox} box @param {LineCount} count
 * @returns {import('./labels.js').Label[]} */
function readPage(page, box, count) {
  const sheet = page.getBoundingClientRect(),
    scale = sheet.width / box.w || 1,
    whole = columnsAt(sheet.right - box.right * scale, 1, 0, 1),
    /** @type {Map<Element, ReturnType<typeof columnsAt>>} */
    known = new Map(),
    out = []
  const columns = block => {
    const cols = block.closest('.flow-span') ? null : block.closest('.ln-col,.flow-cols')
    if (!cols) return whole
    if (!known.has(cols)) known.set(cols, cols.matches('.ln-col') ? lineColumn(cols) : columnsOf(cols, scale))
    return /** @type {ReturnType<typeof columnsAt>} */ (known.get(cols))
  }
  for (const block of page.querySelectorAll('.blk')) {
    if (block.closest(UNNUMBERED)) continue
    const cols = columns(block),
      own = block.querySelectorAll(':scope > .ln'),
      win = block.closest('.bodywin')?.getBoundingClientRect()
    let lines = own.length
      ? [...own].map(ln => {
          const r = ln.getBoundingClientRect()
          return { top: r.top, bottom: r.bottom, col: cols.of(r.right - 1) }
        })
      : textLines(block, cols.of)
    // במנוע הישן העמוד הוא חלון לתוך הטקסט, וחלק מהפסקה מחוץ לו
    if (win) lines = lines.filter(l => (l.top + l.bottom) / 2 > win.top && (l.top + l.bottom) / 2 < win.bottom)
    const numbers = count.take(/** @type {HTMLElement} */ (block).dataset.bid || '', lines.length)
    lines.forEach((l, i) => {
      if (!numbers[i]) return
      out.push({
        n: numbers[i],
        top: (l.top - sheet.top) / scale,
        height: (l.bottom - l.top) / scale,
        edge: (cols.edge(l.col) - sheet.left) / scale,
        room: l.col ? cols.gap / scale : box.right,
        inner: l.col > 0
      })
    })
  }
  return out
}
// טור של מנוע השורות הוא אלמנט משלו; המקום שלו לפי האחים שלפניו
function lineColumn(col) {
  const r = col.getBoundingClientRect(),
    index = [...col.parentElement.children].indexOf(col),
    before = col.previousElementSibling?.getBoundingClientRect()
  return { gap: before ? before.left - r.right : 0, edge: () => r.right, of: () => index }
}

// עמודים שלא מוצגים עכשיו (חדשים, או בחלונית מוסתרת) נמדדים בשטח המדידה, בעיצוב של החיבור, וחוזרים למקומם
function staged(pages, stage, meta, read) {
  const away = pages.filter(page => !page.isConnected || !page.offsetWidth)
  if (!away.length) return read()
  const area = document.createElement('div'),
    style = document.createElement('style'),
    places = away.map(page => {
      const mark = document.createComment('')
      page.replaceWith(mark)
      return mark
    })
  style.textContent = measureCSS(meta, area)
  area.append(style, ...away)
  stage.append(area)
  try {
    read()
  } finally {
    away.forEach((page, i) => (places[i].parentNode ? places[i].replaceWith(page) : page.remove()))
    area.remove()
  }
}
