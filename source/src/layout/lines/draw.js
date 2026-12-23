// ציור עמודים מתוך השורות שחושבו. מבנה האלמנטים והמחלקות כמו בעמודי הספר, כדי שהלחיצה על העמוד, ההדפסה והחיפוש
// יעבדו בלי תלות במנוע. כל שורה היא אלמנט משלה, והדפדפן לא שובר אותה שוב
import { make, hasOwnRules } from './content.js'
import { MM } from '../../util.js'
import { hfFontStyle } from '../../doc/headers.js'
import { toraniRuleStyle } from '../../doc/notelook.js'
import { wrapped, rowSlice } from './blocks.js'
import { marginBox } from './side.js'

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
      top: px(Math.max(2, g.top - (P.headerGap ?? 9) * MM)),
      right: px(g.mR),
      width: px(g.cw),
      ...hfFontStyle(P)
    })
    page.append(h)
  }
  if (P.pageNum && P.pageNum !== 'none') {
    const num = make('div', 'pnum', label)
    num.style[P.pageNum.startsWith('top') ? 'top' : 'bottom'] = px((P.footerGap ?? 3.5) * MM)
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

/** ממלא עמוד. near – הרווח בין הגוף לביאורים בעמוד קצר, או null כשהם בתחתית גם בו */
export function fillPage({ page, body, notes }, data, height, near) {
  if (data.blank) return
  body.replaceChildren()
  if (data.side?.groups.length) fillMargin(page, data.side)
  for (const place of ['top', 'bottom']) {
    const list = data.floats?.filter(b => b.float === place)
    if (!list?.length) continue
    const box = make('div', 'flow-floats ' + place)
    box.append(...list.map(b => piece({ block: b, from: 0, to: 1 })))
    place === 'top' ? body.before(box) : body.after(box)
    height -= data.floatHeight[place]
  }
  for (const run of data.body) body.append(...(run.columns ? [columns(run)] : run.pieces.map(p => piece(p))))
  if (!data.areas.length) {
    // תמונה בתחתית העמוד נשארת בתחתית גם בלי ביאורים
    if (data.floats?.length) body.style.height = px(height)
    return notes.remove()
  }
  for (const a of data.areas) {
    if (a.head) notes.append(a.head.cloneNode(true))
    const { row, hosts } = band(a.titles ? a.titles.map(() => 1) : a.widths, a.kind)
    if (a.gap != null) row.style.columnGap = px(a.gap)
    if (a.titles) hosts.forEach((h, i) => (h.textContent = a.titles[i]))
    else a.cols.forEach((col, i) => column(hosts[i], col, a.spread?.[i] || 0))
    notes.append(row)
  }
  // הביאורים צמודים לתחתית העמוד; notesHeight כולל את הרווח שמעליהם, והוא חלק מהשוליים כאן
  body.style.height = px(data.bodyHeight)
  const free = Math.max(0, height - data.bodyHeight - data.notesHeight),
    gap = free + data.notesGap
  if (data.floatHeight?.bottom) {
    body.style.height = px(data.bodyHeight + free)
    notes.style.marginTop = px(data.notesGap)
    return
  }
  notes.style.marginTop = px(near != null && data.short && data.body.length ? Math.min(gap, near) : gap)
}

// כותרות הצד של העמוד (side.js)
function fillMargin(page, { area, groups }) {
  const { row, group } = marginBox(area)
  group.remove()
  let y = 0
  for (const g of groups) {
    const box = make('div', 'margin-group'),
      host = make('div')
    box.style.paddingTop = px(g.y - y)
    host.append(piece({ block: g.block, lines: g.lines }))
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
  if (!p.line.last) ln.style.textAlignLast = 'justify'
  for (const { block: b, a, z, from, to } of p.line.parts) {
    const box = make('div', 'flow-piece runin'),
      el = b.el.cloneNode(false)
    Object.assign(box.dataset, { flowId: b.key, from: String(from), to: String(to) })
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
    if (l.cap) ln.append(capital(b, l.cap))
    if (!l.last) ln.style.textAlignLast = b.style.align === 'justify' ? 'justify' : 'auto'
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
function capital(b, cap) {
  const box = make('span', 'ln-cap')
  Object.assign(box.style, cap.style)
  fillLine(box, b, { a: 0, z: cap.len }, 0)
  return box
}

// הטקסט של השורה עם אותם עוטפים (הדגשה, גופן, ציון) שהיו לו בפסקה
function fillLine(ln, b, l, run) {
  const open = [] // [מקור, עותק]
  for (let i = run; i < b.runs.length && b.runs[i].start < l.z; i++) {
    const r = b.runs[i]
    if (r.br) continue
    const text = r.style.obj ? r.n.cloneNode(true) : r.n.data.slice(Math.max(l.a, r.start) - r.start, l.z - r.start)
    if (!text) continue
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
function ancestors(n, root) {
  const out = []
  for (let e = n.parentElement; e && e !== root; e = e.parentElement) out.unshift(e)
  return out
}
