// מהחיבור לרשימת הבלוקים של העימוד: כל פסקה וביאור כאלמנט DOM במראה הסופי שלו, עם מה שהחלוקה לעמודים צריכה לדעת
import { MM } from '../../util.js'
import { leadRange, listLabels } from '../../editor/plugins.js'
import { Bidi } from '../../editor/bidi.js'
import { ctxSpaceMap } from '../../doc/ctxspace.js'
import { headingStart, headingKeepLines } from '../../doc/pagerules.js'
import { colsFor, applySection } from '../../doc/sections.js'
import { ruleStyle, decorateRule, styleSide } from '../../doc/notelook.js'
import { endTab } from '../../doc/paraframe.js'
import { leaves, rowsOf, splitIndex } from './blocks.js'

const LONG_SOLID = 600 // תווים: כותרת או שורת טאבים ארוכה מזה נשברת לשורות כמו פסקה, כדי שתוכל להיחתך בין עמודים
const INDEX_GAP = 5 // מ״מ בין הטורים של מפתח העניינים
const PARITY = { odd: 'odd', even: 'even' }

export const make = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}

/** @param {any} ctx doc, meta, num, ser, sys, sectionFor, refs, tocKey, ixKey
 * @param {import('./kept.js').Kept} kept @param {() => Promise<void>} pause
 * @returns {Promise<{ items: any[], lanes: any[] }>} */
export async function collect(ctx, kept, pause) {
  const { doc, meta, num } = ctx,
    spaces = ctxSpaceMap(doc, meta),
    lanes = (kept.lanes ||= buildLanes(ctx)),
    laneOf = new Map(lanes.flatMap(l => l.systems.map(id => [id, l]))),
    labels = listLabels(doc)
  let label = 0
  const items = [],
    ends = [] // הערות סוף
  const breakPage = parity => {
    if (items.length || parity) items.push({ brk: true, parity: parity || null })
  }
  // רוחב משותף לפסקאות באותו מספר טורים: { cols, gap, rule }. אותו רצף בעמוד = אותו אובייקט
  const { bands } = kept
  const bandOf = (cols, set, kind = '') => {
    const gap = cols > 1 ? (+set.colGap || 4) * MM : 0,
      rule = cols > 1 && !!set.colRule,
      key = kind + [cols, gap, rule].join()
    if (!bands.has(key)) bands.set(key, { key, cols, gap, rule })
    return bands.get(key)
  }
  kept.turn++
  for (const l of lanes) l.notes = []
  let columns = meta, // מספר הטורים והרווח של המקטע
    cont = null, // מקטע רציף: טורים אחרים באותו עמוד
    colStart = false
  const keys = new Set()
  // מזהה שחוזר על עצמו (קטע שהועתק בתוך רשימה) – המפתח בעימוד צריך להיות יחיד
  const keyOf = id => (id && !keys.has(id) ? id : 'line-' + ++kept.seq)
  let figure = null // תמונה שהטקסט של הפסקה הבאה עוטף אותה

  // כל מה שמשפיע על המראה של הבלוק ולא כתוב בו עצמו
  const tagOf = (node, wrap, band, more) => {
    const { id } = node.attrs,
      near = spaces.get(id),
      f = kept.factsOf(node)
    return [
      band.key,
      colStart,
      !!near?.top,
      !!near?.bottom,
      num.heads.get(id),
      num.paras.get(id),
      figure && kept.idOf(figure),
      node.type.name === 'toc' ? ctx.tocKey : more?.tag,
      ...wrap.map(w => (w.tag ||= w.el.outerHTML + w.first + w.last)),
      ...f.notes.map(n => num.labels.get(n)?.mark + '/' + num.labels.get(n)?.label),
      ...f.refs.map(to => ctx.refs.get(to))
    ].join('|')
  }

  // בלוק אחד של העימוד: פסקה, או יחידה כמו תמונה וטבלה. בלוק שלא השתנה מאז העימוד הקודם נלקח ממנו כמו שהוא
  const add = (node, wrap, band, more) => {
    const store = more?.title ? kept.titles : kept.blocks,
      tag = tagOf(node, wrap, band, more),
      id = more?.title ? node.attrs.id + ':title' : node.attrs.id,
      own = !!node.attrs.id && !keys.has(id)
    let got = store.get(node)
    if (!got || got.turn === kept.turn || got.tag !== tag || got.own !== own) {
      got = { tag, own, turn: 0, notes: [], ends: [], item: null }
      got.item = build(node, wrap, band, more, own ? id : keyOf(null), got)
      store.set(node, got)
    }
    got.turn = kept.turn
    figure = null
    colStart = false
    keys.add(got.item.key)
    for (const { lane, block } of got.notes) lanes[lane].notes.push(block)
    ends.push(...got.ends)
    items.push(got.item)
  }
  const build = (node, wrap, band, more, key, got) => {
    const type = node.type.name,
      attrs = { ...node.attrs },
      near = spaces.get(node.attrs.id),
      style = type === 'paragraph' ? meta.styles.para[attrs.style || meta.settings.defaultStyle] || {} : {}
    if (near?.top) attrs.spaceBefore = 0
    if (near?.bottom) attrs.spaceAfter = 0
    const source = node.inlineContent && near ? node.type.create(attrs, node.content, node.marks) : node,
      part = more?.split?.(),
      el = part ? (more.title ? part.top : part.list) : Bidi.isolateDOM(ctx.ser.serializeNode(source)),
      rows = part ? (more.title ? null : part.rows) : rowsOf(node, el),
      pic = figure && ctx.ser.serializeNode(figure),
      long = node.isTextblock && node.content.size > LONG_SOLID,
      solid =
        !(type === 'paragraph' || (long && type === 'heading')) ||
        !node.content.size ||
        (!long && !!endTab(attrs.tabs) && node.textContent.includes('\t')),
      shape = solid
        ? null
        : shapeOf({
            cap: attrs.dropcap,
            second: !attrs.dropcap && (attrs.indent2 ?? style.indent2),
            goblet: attrs.ending === 'goblet',
            figure: pic
          })
    if (pic) {
      el.classList.add('has-float')
      if (solid) el.prepend(pic)
    }
    const item = {
      key,
      node,
      el,
      wrap,
      size: rows && !rows.ends ? rows.list.length : Math.max(1, node.content.size),
      // כותרת (קצרה), קו, תמונה ופסקה ריקה לא מתחלקות – נמדדות ומצוירות כיחידה אחת
      solid,
      rows,
      shape,
      heading: type === 'heading',
      keepLines: headingKeepLines(meta, node),
      keepNext: type === 'heading' || !!node.attrs.keepNext || !!more?.title,
      keep: !!node.attrs.keepTogether,
      widow: node.attrs.widow,
      nudge: node.attrs.nudge || 0,
      band,
      colStart,
      notes: []
    }
    // תמונה בראש העמוד או בתחתיתו – לרוחב כל הטורים
    if (type === 'image' && ['top', 'bottom'].includes(attrs.anchor))
      Object.assign(item, { float: attrs.anchor, band: bandOf(1, {}) })
    collectNotes(node, item, got)
    return item
  }
  const collectNotes = (node, item, got) =>
    node.descendants((n, off) => {
      if (n.type.name !== 'note') return true
      if (ctx.sys(n.attrs.sys).nestedOnly) return false
      const section = ctx.sectionFor.get(n.attrs.sys)
      if (!section || section.position === 'hidden') return false
      if (section.position === 'inline') return true
      if (section.position === 'end') {
        const b = noteBlock(ctx, n, section)
        got.ends.push({
          ...b,
          runIn: false,
          note: false,
          end: true,
          wrap: [],
          band: bandOf(1, {}),
          nudge: 0,
          notes: []
        })
        return true
      }
      const lane = laneOf.get(n.attrs.sys)
      // כותרת צד נבנית לכל צד של הגיליון לחוד (side.js)
      const block = lane.side
        ? { key: n.attrs.id, size: Math.max(1, n.content.size), node: n, section }
        : noteBlock(ctx, n, section)
      got.notes.push({ lane: lane.index, block })
      item.notes.push({ lane: lane.index, off, id: n.attrs.id })
      return true
    })

  // הפסקאות שבתוך רשימה או ציטוט, לפי התוויות שלהם
  const partsOf = (block, pos) => {
    const own = [],
      end = pos + block.nodeSize
    while (labels[label]?.pos < pos) label++
    while (labels[label]?.pos < end) own.push(labels[label++])
    const tag = own.map(l => l.label).join('|')
    let got = kept.lists.get(block)
    if (got?.tag !== tag) {
      got = { tag, list: leaves(ctx.ser, new Map(own.map(l => [l.pos, l.label])), block, pos) }
      kept.lists.set(block, got)
    }
    return got.list
  }

  const one = (block, pos, i) => {
    const type = block.type.name
    if (type === 'page_break') return items.push({ brk: true, parity: null })
    if (type === 'section_break') {
      if (block.attrs.start === 'continuous') return (cont = block.attrs)
      cont = null
      columns = applySection(meta, block.attrs)
      if (items.length) items.push({ brk: true, parity: PARITY[block.attrs.start] || null, section: true })
      return
    }
    let cols = colsFor(columns, block, cont?.cols ?? null)
    if (type === 'column_break') return cols > 1 ? (colStart = true) : items.push({ brk: true, parity: null })
    // כותרת – לרוחב כל הטורים; בעימוד הבסיסי – לפי הסגנון שלה
    if (type === 'heading' && !meta.layout.body.headInCols) cols = 1
    if (block.attrs.breakBefore) breakPage()
    const start = headingStart(meta, block)
    if (start && items.length) breakPage(start === 'page' ? null : start)
    if (type === 'image' && block.attrs.wrap === 'around' && block.attrs.anchor === 'para') {
      const next = doc.maybeChild(i + 1)
      if (next?.isTextblock && !next.attrs.breakBefore) return (figure = block)
    }
    const set = {
      colGap: cont?.colGap ?? columns.layout.body.colGap,
      colRule: cont?.colRule ?? columns.layout.body.colRule
    }
    if (type === 'title_page') {
      breakPage()
      add(block, [], bandOf(1, set))
      return items.push({ brk: true, parity: null })
    }
    if (type === 'index_block') {
      let parts
      const split = () => (parts ||= splitIndex(ctx.ser.serializeNode(block))),
        more = { split, tag: ctx.ixKey }
      add(block, [], bandOf(1, set), { ...more, title: true })
      return add(block, [], bandOf(+block.attrs.cols || 2, { colGap: INDEX_GAP }, 'index'), more)
    }
    const band = bandOf(cols, set)
    for (const { node, wrap } of partsOf(block, pos)) add(node, wrap, band)
  }
  for (let i = 0, pos = 0; i < doc.childCount; i++) {
    one(doc.child(i), pos, i)
    pos += doc.child(i).nodeSize
    if (i % 20 === 19) await pause()
  }
  items.push(...ends)
  while (items.at(-1)?.brk) items.pop()
  for (const lane of lanes) chainNotes(lane)
  return { items, lanes }
}

// אזורי הביאורים בתחתית: בעימוד הבסיסי אזור לכל מדור עם מפריד משלו, ובתבנית הרגילה אזור אחד לכולם
function buildLanes(ctx) {
  const { meta, sections } = ctx,
    bottom = sections.filter(s => s.position === 'bottom' && s.systems?.length),
    cols = s => Math.max(1, Math.min(3, +s.columns || 1)),
    systems = list => list.flatMap(s => s.systems)
  const lane = (systems, columns, head, rules = null) => ({ systems, cols: columns, head, rules, notes: [], index: 0 })
  let lanes
  if (meta.layout.body.laneBySection) lanes = bottom.map(s => lane(s.systems, cols(s), areaHead(meta, s.systems[0])))
  else if (meta.layout.template === 'mb') {
    // משנה ברורה: שני המדורים הראשונים זוג, וכל השאר מתחתם לרוחב העמוד
    const pair = ['x1', 'x2'].map(id => bottom.find(s => s.id === id)),
      rules = ownRules(meta)
    lanes = [
      ...pair.map(s => ({ ...lane(s?.systems || [], 1, null, rules), title: s?.showTitle ? s.title || '' : '' })),
      lane(systems(bottom.filter(s => !pair.includes(s))), 1, null, rules)
    ]
  } else lanes = [lane(systems(bottom), bottom.length ? Math.min(...bottom.map(cols)) : 1, null, ownRules(meta))]
  const side = sections.find(s => s.position === 'margin' && s.systems?.length)
  if (side) lanes.push({ ...lane(systems(sections.filter(s => s.position === 'margin')), 1, null), side: true })
  lanes.forEach((l, i) => (l.index = i))
  return lanes
}

// ביאורים ברצף שבאים זה אחרי זה – רצף אחד; מערכת עם מפריד משלה פותחת רצף חדש
function chainNotes({ notes, rules, side }) {
  if (side) return
  let chain = 0
  notes.forEach((b, i) => {
    const prev = notes[i - 1]
    if (!prev?.runIn || !b.runIn || (rules && prev.sys !== b.sys)) chain++
    b.chain = b.runIn ? chain : null
  })
}

export const hasOwnRules = meta =>
  meta.systems.some(s => s.separator || s.ruleWidth || s.ruleColor || s.ruleThickness || s.ruleSpace || s.sepLabel)

// מפריד לפני הביאורים של כל מערכת, אם נקבע מפריד לאחת מהן
function ownRules(meta) {
  if (!hasOwnRules(meta)) return null
  return new Map(
    meta.systems.map(s => {
      const el = make('div', 'ln-rule'),
        sep = make('div', 'pw-sep series-rule')
      sep.dataset.k = ruleStyle(meta, s.id)
      decorateRule(sep, s)
      el.append(sep)
      return [s.id, { el, h: 0 }]
    })
  )
}

function areaHead(meta, sysId) {
  const sys = meta.systems.find(s => s.id === sysId),
    head = make('div', 'pw-shead flow-shead'),
    sep = make('div', 'pw-sep')
  sep.dataset.k = ruleStyle(meta, sysId)
  decorateRule(sep, sys)
  if (!sep.classList.contains('sep-label') && meta.settings?.pwTitles !== false && sys?.name) {
    sep.classList.add('sep-label')
    sep.replaceChildren(make('i', ''), make('span', 'sep-text', sys.name), make('i', ''))
  }
  head.append(sep)
  return head
}

/** look – העיצוב של כותרת צד (doc/notelook.js sideConf) */
export function noteBlock(ctx, n, sec, look = null) {
  const { ser, num } = ctx,
    system = ctx.sys(n.attrs.sys),
    p = make('div', 'flow-note')
  p.dataset.nid = n.attrs.id
  p.style.fontFamily = '"' + String(sec.font).replaceAll('"', '') + '",serif'
  p.style.fontSize = sec.fontSize + 'pt'
  p.style.lineHeight = String(sec.lh || 1.45)
  if (sec.align && sec.align !== 'justify') p.style.textAlign = sec.align
  if (look) {
    p.classList.add('side-note')
    styleSide(p, look, system.color || '#555')
  }
  if (system.lastCenter || sec.lastCenter) p.style.textAlignLast = 'center'
  const label = num.labels.get(n.attrs.id)?.label
  if (label) p.append(make('span', 'sl', label + '\u00a0'))
  const lead = leadRange(n, sec.lead === 'words' ? sec.leadN : 0, sec.lead === 'until' ? '.' : null)
  if (lead?.to > 0) {
    const span = make('span', 'lead')
    span.append(ser.serializeFragment(n.content.cut(0, lead.to)))
    p.append(span, ser.serializeFragment(n.content.cut(lead.to)))
  } else p.append(ser.serializeFragment(n.content))
  // הזחת שורה שנייה או שורה אחרונה במרכז – כל ביאור פסקה משלו
  const second = !!(system.smartIndent || sec.indent2),
    runIn = ctx.runIn && !look && !!sec.runIn && !second && !sec.lastCenter && !system.lastCenter
  return {
    key: n.attrs.id,
    sys: n.attrs.sys,
    runIn,
    node: n,
    el: Bidi.isolateDOM(p),
    size: Math.max(1, n.content.size),
    solid: !p.textContent && !runIn,
    shape: shapeOf({ second }),
    note: true
  }
}

// פסקה ששורות שלה צרות מהאחרות (shape.js), או null
const shapeOf = s => (s.cap || s.second || s.goblet || s.figure ? s : null)
