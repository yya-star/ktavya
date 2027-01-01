// ציור עמודים מתוך השורות שחושבו. מבנה האלמנטים והמחלקות כמו בעמודי הספר, כדי שהלחיצה על העמוד, ההדפסה והחיפוש
// יעבדו בלי תלות במנוע. כל שורה היא אלמנט משלה, והדפדפן לא שובר אותה שוב
import { make, hasOwnRules } from './content.js'
import { MM } from '../../util.js'
import { hfFontStyle } from '../../doc/headers.js'
import { bookFoot, bookHead } from '../../doc/hfedges.js'
import { toraniRuleStyle } from '../../doc/notelook.js'
import { wrapped, rowSlice } from './blocks.js'
import { marginBox } from './side.js'
import { stackBox } from './marginstack.js'
import { catchPlaces } from './catchword.js'
import { facing } from './around.js'
import { SHRINK_SPARE, SOFT_HYPHEN } from './measure.js'

const px = v => v + 'px'

/** @param {any} meta @param {any} g geometry של העמוד @param {number} index מקום העמוד (מ־0) @param {string} label */
export function pageFrame(meta, g, index, label) {
  const P = meta.layout.page,
    page = make('article', 'page adaptive-page lines-page pv ky-doc')
  page.dataset.page = String(index)
  // כשיש מפריד לכל אזור או לכל מערכת – בלי הקו הקבוע מעל הביאורים
  page.dataset.rule = meta.layout.body.laneBySection || hasOwnRules(meta) ? 'none' : toraniRuleStyle(meta)
  page.style.setProperty('--rw', Math.max(0.05, Math.min(1, meta.layout.ruleWidth || 0.33)) * 100 + '%')
  Object.assign(page.style, { width: px(g.pw), height: px(g.ph) })
  const frame = make('div', 'flow-frame'),
    column = make('div', 'flow-column'),
    body = make('div', 'flow-bodybox'),
    notes = make('div', 'flow-notesbox')
  Object.assign(frame.style, { right: px(g.mR), top: px(g.top), width: px(g.cw), height: px(g.ch) })
  frame.style.gridTemplateColumns = 'minmax(0,1fr)'
  column.append(body, notes)
  frame.append(column)
  page.append(frame)
  if (P.header) {
    const h = make('div', 'phead' + (P.headerRule ? ' rule' : ''))
    h.append(make('span', '', P.headerText && !['title', 'auto'].includes(P.headerText) ? P.headerText : meta.title))
    Object.assign(h.style, {
      top: px(Math.max(2, bookHead(P, g.top, MM))),
      right: px(g.mR),
      width: px(g.cw),
      ...hfFontStyle(P)
    })
    page.append(h)
  }
  if (P.pageNum && P.pageNum !== 'none') {
    const num = make('div', 'pnum', label)
    num.style[P.pageNum.startsWith('top') ? 'top' : 'bottom'] = px(bookFoot(P) * MM)
    if (P.pageNum.includes('outer')) num.style[g.spineRight ? 'left' : 'right'] = px(g.mL)
    else if (P.pageNum.includes('inner')) num.style[g.spineRight ? 'right' : 'left'] = px(g.spineRight ? g.mR : g.mL)
    else Object.assign(num.style, { width: '100%', textAlign: 'center' })
    Object.assign(num.style, hfFontStyle(P))
    page.append(num)
  }
  return { page, body, notes }
}

/** רצועת טורים של אזור ביאורים: חלקו של כל טור ברוחב, וסוג הרצועה */
export function band(widths, kind = widths.length > 1 ? 'flow-bottom flow-ncols' : 'flow-bottom') {
  const row = make('div', 'flow-band ' + kind)
  row.style.gridTemplateColumns = widths.map(w => 'minmax(0,' + w + 'fr)').join(' ')
  const hosts = widths.map(() => make('div', 'flow-lane'))
  row.append(...hosts)
  return { row, hosts }
}

/** עמוד שעוד לא צויר: רק מה שהכותרת הרצה נקבעת לפיו – הקטע שבראש העמוד, והפרקים שמתחילים בו */
export function outlinePage({ page, body, notes }, data) {
  if (data.section) page.dataset.sectFirst = '1'
  if (data.blank) {
    page.classList.add('blank-page')
    return notes.remove()
  }
  const stub = (p, into) => {
    const b = p.block,
      box = make('div', 'flow-piece')
    box.dataset.from = String(p.from)
    if (chapter(b) && !p.from) box.append(b.el.cloneNode(true))
    into.append(box)
  }
  let first = true
  for (const run of data.body) {
    if (run.columns) {
      const box = body.appendChild(make('div'))
      for (const p of run.columns.flat()) if (chapter(p.block)) stub(p, box)
      continue
    }
    for (const p of run.pieces) {
      if (first || chapter(p.block)) stub(p, body)
      first = false
    }
  }
}
const chapter = b => b.heading && b.node.attrs.level <= 2

/** ממלא עמוד. near – הרווח בין הגוף לביאורים בעמוד קצר, או null כשהם בתחתית גם בו. beside – כשיש פירושים בצדי הגוף:
 * הרוחב של טור ומה שהוא תופס, ו־swap – הפירוש הראשון משמאל */
export function fillPage({ page, body, notes }, data, height, near, beside) {
  if (data.blank) return
  // המקום של שומרי הדף: בין התוכן לביאורים שבתחתית
  const strip = beside?.catching.h || 0
  height -= strip
  if (beside?.catches) {
    const swap = beside.swap,
      at = data.floatHeight?.top || 0
    for (const c of catchPlaces(beside.catches, data, beside, swap, beside.bodyLook)) {
      const e = make('div', 'flow-catch', c.text)
      Object.assign(e.style, c.look, { top: px(at + c.y), right: px(c.x), width: px(c.width) })
      body.closest('.flow-frame').append(e)
    }
  }
  body.replaceChildren()
  for (const area of new Set(data.side?.groups.map(g => g.area)))
    fillMargin(
      page,
      area,
      data.side.groups.filter(g => g.area === area)
    )
  for (const place of ['top', 'bottom']) {
    const list = data.floats?.filter(b => b.float === place)
    if (!list?.length) continue
    const box = make('div', 'flow-floats ' + place)
    box.append(...list.map(b => piece({ block: b, from: 0, to: 1 })))
    place === 'top' ? body.before(box) : body.after(box)
    height -= data.floatHeight[place]
  }
  if (data.wrap) body.append(...around(data, beside))
  else for (const run of data.body) body.append(...(run.columns ? [columns(run)] : run.pieces.map(p => piece(p))))
  const push = data.push || 0
  if (push) body.style.marginTop = px(push)
  if (!data.areas.length) {
    // תמונה בתחתית העמוד נשארת בתחתית גם בלי ביאורים
    if (data.floats?.length) body.style.height = px(height - push)
    return notes.remove()
  }
  for (const a of data.areas) {
    if (a.head) notes.append(a.head.cloneNode(true))
    if (a.head && a.lead) notes.lastElementChild.style.marginTop = px(a.lead)
    notes.append(area(a))
  }
  // הביאורים צמודים לתחתית העמוד (חוץ מעמוד שאין בו גוף – atTop); notesHeight כולל את הרווח שמעליהם, והוא חלק מהשוליים כאן
  body.style.height = px(data.bodyHeight)
  const free = Math.max(0, height - push - data.bodyHeight - data.notesHeight),
    gap = free + data.notesGap + strip
  if (data.floatHeight?.bottom) {
    body.style.height = px(data.bodyHeight + free)
    notes.style.marginTop = px(data.notesGap + strip)
    return
  }
  if (data.atTop) {
    notes.style.marginTop = px(data.notesGap)
    return
  }
  notes.style.marginTop = px(near != null && data.short && data.body.length ? Math.min(gap, near + strip) : gap)
}

function area(a) {
  const { row, hosts } = band(a.widths || a.titles.map(() => 1), a.kind)
  if (a.gap != null) {
    row.style.columnGap = px(a.gap)
    row.style.setProperty('--gap', px(a.gap))
  }
  if (a.lead && !a.head) row.style.marginTop = px(a.lead)
  if (a.ruled && hosts.length > 1) row.classList.add('note-ruled')
  if (a.titles)
    hosts.forEach((h, i) => {
      h.textContent = a.titles[i]
      Object.assign(h.style, a.looks?.[i])
    })
  else a.cols.forEach((col, i) => column(hosts[i], col, a.spread?.[i] || 0))
  return row
}

/** טור של פירוש בצד הגוף: right – בצד ימין. space – חצי הרווח שבינו לבין הגוף, או null כמו בעיצוב הרגיל
 * @param {boolean} right @param {{ width: number, space: number | null, line: boolean }} size @param {string} [title] */
export function sideBox(right, { width, space, line, look }, title) {
  const side = make('div', 'flow-side ' + (right ? 'side-a' : 'side-b')),
    host = make('div', 'flow-side-text'),
    inner = right ? 'Left' : 'Right'
  side.style.width = px(width)
  if (space != null) {
    side.style['margin' + inner] = px(space)
    side.style['padding' + inner] = px(space - 1)
  }
  if (!line) side.style['border' + inner + 'Color'] = 'transparent'
  if (title) {
    const name = make('div', 'flow-side-title', title)
    Object.assign(name.style, look)
    side.append(name)
  }
  side.append(host)
  return { side, host }
}

/** שמות הפירושים בראש העמוד: כל שם באמצע הרוחב שלו, מהקצה שלו @param {any[]} spec @param {boolean} swap */
export function headRow(spec, swap) {
  const row = make('div', 'flow-heads')
  spec.forEach((s, i) => {
    if (!s?.name) return
    const e = make('div', 'flow-side-title', s.name)
    e.style.width = px(s.width)
    e.style[(i === 0) !== swap ? 'right' : 'left'] = '0'
    if (s.size) e.style.fontSize = s.size + 'pt'
    if (s.font) e.style.fontFamily = '"' + s.font + '",serif'
    row.append(e)
  })
  return row
}

// שורות הפתיחה, הגוף בין הפירושים, וההמשך שלהם מתחתיו (around.js)
function around({ wrap, body }, { sides, outer, swap, pair, heads }) {
  const box = make('div', 'flow-wrap'),
    turn = list => (swap && list?.length === 2 ? [list[1], list[0]] : list),
    out = []
  if (wrap.heads) {
    const row = headRow(wrap.heads, swap)
    row.style.height = px(heads.h)
    out.push(row)
  }
  if (wrap.crown)
    out.push(
      wrap.solo < 0
        ? area({ kind: 'flow-crown', widths: [1, 1], gap: pair.gap, cols: turn(wrap.crown.map(c => c?.cols[0] || [])) })
        : area({ kind: 'flow-crown', widths: [1], cols: wrap.crown[wrap.solo].cols })
    )
  box.style.height = px(wrap.below ? wrap.base : wrap.h)
  if (wrap.lead) box.style.marginTop = px(wrap.lead)
  wrap.cols.forEach((c, i) => {
    if (!c) return
    const { side, host } = sideBox((i === 0) !== swap, sides[i], c.title)
    if (c.start) side.style.marginTop = px(c.start)
    // הקו שבין הפירוש לגוף יורד עד סוף הגוף, כשהפירוש ממשיך מתחתיו
    if (wrap.below?.got[wrap.solo < 0 ? i : wrap.solo]) side.style.minHeight = px(wrap.low - c.start)
    column(host, c.cols[0], wrap.spread?.[i] || 0)
    box.append(side)
  })
  for (const p of body.flatMap(run => run.pieces)) {
    const { part, right, left } = facing(p, swap, outer),
      el = piece(part)
    if (right) el.style.marginRight = px(right)
    if (left) el.style.marginLeft = px(left)
    box.append(el)
  }
  out.push(box)
  for (const a of wrap.below?.bands || [])
    out.push(area({ ...a, cols: turn(a.cols), titles: turn(a.titles), widths: turn(a.widths), spread: turn(a.spread) }))
  return out
}

// כותרות הצד של העמוד (side.js)
function fillMargin(page, area, groups) {
  const { row, group } = area.edge == null ? marginBox(area) : stackBox(area)
  group.remove()
  let y = 0
  for (const g of groups) {
    const box = make('div', g.col ? 'margin-stack' : 'margin-group'),
      host = make('div', g.col ? 'flow-lane' : '')
    box.style.paddingTop = px(g.y - y)
    if (g.head) box.append(g.head.cloneNode(true))
    if (g.col) column(host, g.col, 0)
    else host.append(piece({ block: g.block, lines: g.lines }))
    box.append(host)
    row.append(box)
    y = g.y + g.h
  }
  page.append(row)
}

/** רצף של הגוף בטורים, בלי תוכן */
export function columnsBox({ cols, gap, rule }) {
  const row = make('div', 'flow-run ln-cols' + (rule ? ' ruled' : ''))
  row.dataset.cols = String(cols)
  row.style.gridTemplateColumns = Array(cols).fill('minmax(0,1fr)').join(' ')
  row.style.columnGap = px(gap)
  row.style.setProperty('--gap', px(gap))
  const hosts = Array.from({ length: cols }, () => make('div', 'ln-col'))
  row.append(...hosts)
  return { row, hosts }
}

function columns(run) {
  const { row, hosts } = columnsBox(run.band)
  Object.assign(row.style, { height: px(run.height), marginTop: px(run.top), marginBottom: px(run.bottom) })
  run.columns.forEach((col, i) => hosts[i].append(...col.map(p => piece(p))))
  return row
}

// spread – תוספת אחרי כל שורה חוץ מהאחרונה, ליישור התחתית של זוג טורים
function column(host, col, spread) {
  col.forEach((p, i) => host.append(notePiece(p, i + 1 < col.length ? { spread, tail: spread } : { spread })))
}
function notePiece(p, { spread, tail = 0 }) {
  if (p.rule) return p.rule.cloneNode(true)
  if (!p.line) return piece({ ...p, spread, tail })
  // שורה של ביאורים ברצף: קטע לכל ביאור שיש בה
  const ln = make('div', 'ln run')
  ln.style.height = px(p.line.h + tail)
  if (p.lead) ln.style.marginTop = px(p.lead)
  if (!p.line.last) ln.style.textAlignLast = 'justify'
  else if (p.line.center) ln.style.textAlignLast = 'center'
  for (const { block: b, a, z, from, to } of p.line.parts) {
    const box = make('div', 'flow-piece runin'),
      el = b.el.cloneNode(false)
    Object.assign(box.dataset, { flowId: b.key, from: String(from), to: String(to) })
    if (p.line.squeeze) el.style.wordSpacing = px(b.style.word - p.line.squeeze - SHRINK_SPARE)
    let run = 0
    while (run < b.runs.length - 1 && b.runs[run].start + b.runs[run].len <= a) run++
    fillLine(el, b, { a, z }, run)
    box.append(el)
    ln.append(box)
  }
  return ln
}

// above – הרווח שמעל הפסקה בתוך טור (כולל של זו שלפניה); lead – תוספת לרווח שלה, למילוי העמוד; spread – תוספת אחרי כל שורה, ו־tail אחרי האחרונה, ליישור
// תחתית הטורים. lines – שורות של ביאור; בגוף – from ו־to בשורות של הפסקה
function piece({ block: b, from, to, lines, above, lead = 0, spread = 0, tail = 0 }) {
  const box = make('div', 'flow-piece' + (b.end ? ' flow-end' : '')),
    opens = lines ? lines[0].opens : !from,
    closes = lines ? lines.at(-1).closes : to === b.lines.length
  lines ||= b.lines.slice(from, to)
  const first = lines[0],
    last = lines.at(-1)
  Object.assign(box.dataset, { flowId: b.key, from: String(first.from), to: String(last.to) })
  const el = b.rows ? rowSlice(b, from, to) : b.el.cloneNode(b.solid)
  box.append(margins(b, el, opens, closes, above, lead))
  if (b.solid) return box
  el.style.textIndent = '0'
  if (b.fig) {
    el.style.position = 'relative'
    if (opens) el.append(b.fig.el.cloneNode(true))
  }
  let run = 0
  lines.forEach((l, i) => {
    const ln = make('div', 'ln')
    ln.style.height = px(l.h + (i + 1 < lines.length ? spread : tail))
    if (!i && opens && b.style.indent) ln.style.textIndent = px(b.style.indent)
    if (l.start) ln.style.paddingInlineStart = px(l.start)
    if (l.end) ln.style.paddingInlineEnd = px(l.end)
    if (l.squeeze) ln.style.wordSpacing = px(b.style.word - l.squeeze - SHRINK_SPARE)
    if (l.cap) ln.append(capital(b, l.cap, l.capAt))
    // שורה שנקטעה בסוף העמוד היא השורה האחרונה שבו, ולכן היא מיושרת כמו שורה אחרונה של פסקה
    const cut = b.style.lastAlign === 'center' ? 'center' : 'start'
    if (!l.last) ln.style.textAlignLast = b.style.align !== 'justify' ? 'auto' : l.short ? cut : 'justify'
    while (run < b.runs.length - 1 && b.runs[run].start + b.runs[run].len <= l.a) run++
    fillLine(ln, b, l.cap ? { a: l.cap.len, z: l.z } : l, run)
    if (!ln.firstChild) ln.append(document.createElement('br'))
    el.append(ln)
  })
  return box
}

// המרווחים של הבלוק: בתוך רשימה או ציטוט – על הפסקה עצמה, ומה שמוסיף העוטף – על העוטף
function margins(b, el, opens, closes, above, lead) {
  const top = (above ?? (opens ? (b.outTop ?? b.marginTop) : 0)) + lead,
    bottom = above == null && closes ? (b.outBottom ?? b.marginBottom) : 0
  if (!b.wrap?.length) {
    if (above != null || lead || !opens) el.style.marginTop = px(top)
    if (above != null || !closes) el.style.marginBottom = '0'
    return el
  }
  const outer = wrapped(b.wrap, el, opens),
    own = b.wrap[0].first ? Math.min(top, b.marginTop) : top,
    under = b.wrap[0].last ? Math.min(bottom, b.marginBottom) : bottom
  Object.assign(el.style, { marginTop: px(own), marginBottom: px(under) })
  for (let e = el.parentElement; e; e = e.parentElement) {
    e.style.marginTop = px(e === outer ? top - own : 0)
    e.style.marginBottom = px(e === outer ? bottom - under : 0)
  }
  return outer
}

// האות הפותחת: מונחת בראש הפסקה, והשורות שלידה צרות ממנה (shape.js)
function capital(b, cap, at) {
  const box = make('span', 'ln-cap')
  Object.assign(box.style, cap.style)
  if (at) box.style.insetInlineStart = px(at)
  fillLine(box, b, { a: 0, z: cap.len }, 0)
  return box
}

// הטקסט של השורה עם אותם עוטפים (הדגשה, גופן, ציון) שהיו לו בפסקה
function fillLine(ln, b, l, run) {
  const open = [], // [מקור, עותק]
    cutWord = l.z < b.text.length && b.text[l.z - 1] === SOFT_HYPHEN
  for (let i = run; i < b.runs.length && b.runs[i].start < l.z; i++) {
    const r = b.runs[i]
    if (r.br) continue
    let text = r.style.obj ? r.n.cloneNode(true) : r.n.data.slice(Math.max(l.a, r.start) - r.start, l.z - r.start)
    if (!text) continue
    if (cutWord && r.start + r.len >= l.z && !r.style.obj) text = shownHyphen(text)
    const chain = r.style.chain.length ? ancestors(r.n, b.el) : []
    let same = 0
    while (same < chain.length && same < open.length && open[same][0] === chain[same]) same++
    open.length = same
    for (const e of chain.slice(same)) {
      const c = e.cloneNode(false)
      ;(open.at(-1)?.[1] || ln).append(c)
      open.push([e, c])
    }
    ;(open.at(-1)?.[1] || ln).append(text)
  }
}
// מקף אופציונלי שהשורה נשברה בו. במילה לועזית המקף צמוד לסוף המילה גם בשורה עברית
const shownHyphen = text => text.slice(0, -1) + (/[A-Za-z\u00c0-\u024f]\u00ad$/.test(text) ? '-\u200e' : '-')
function ancestors(n, root) {
  const out = []
  for (let e = n.parentElement; e && e !== root; e = e.parentElement) out.unshift(e)
  return out
}
