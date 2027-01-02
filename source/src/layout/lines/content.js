// מהחיבור לרשימת הבלוקים של העימוד: כל פסקה וביאור כאלמנט DOM במראה הסופי שלו, עם מה שהחלוקה לעמודים צריכה לדעת
import { MM } from '../../util.js'
import { leadRange } from '../../editor/plugins.js'
import { itemAttrs, listLabels } from '../../doc/listlabels.js'
import { Bidi } from '../../editor/bidi.js'
import { ctxSpaceMap } from '../../doc/ctxspace.js'
import { applyJoin } from '../../doc/borderjoin.js'
import { headingStart, headingKeepLines } from '../../doc/pagerules.js'
import { bookColsFor, applySection } from '../../doc/sections.js'
import { ruleStyle, decorateRule, styleSide, markSettings } from '../../doc/notelook.js'
import { spacingCss, stripPoints } from '../../doc/spacing.js'
import { groupsOf } from '../../doc/notegroups.js'
import { isBeside } from '../../doc/placelook.js'
import { tabPlan } from '../../doc/tabplan.js'
import { leaves, rowsOf, splitIndex } from './blocks.js'
import { hasSides, OBJECTS } from './support.js'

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
  const { doc, meta, num, sections, range } = ctx,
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
  // הסימן שבו הביאורים: כשסוף הרצף במרכז, כל סימן הוא רצף לעצמו
  const centerRuns = sections.some(s => s.lastCenter === 'run')
  let siman = '',
    opens = false // הפסקה הבאה היא הראשונה אחרי כותרת סימן
  const opener = meta.layout.body.opener || 0
  let nth = 0 // מספר הפסקה בחיבור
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
      ctx.joins.get(node)?.above,
      ctx.joins.get(node)?.below,
      num.heads.get(id),
      num.paras.get(id),
      num.drops.get(id),
      figure && kept.idOf(figure),
      node.type.name === 'toc' ? ctx.tocKey : more?.tag,
      ...wrap.map(w => (w.tag ||= w.el.outerHTML + w.first + w.last)),
      ...f.notes.map(n => num.labels.get(n)?.mark + '/' + num.labels.get(n)?.label),
      ...f.refs.map(to => ctx.refs.get(to)),
      f.notes.length && centerRuns ? siman : '',
      opener && opens && node.type.name === 'paragraph' ? opener : ''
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
    got.item.nth = nth
    figure = null
    colStart = false
    opens = node.type.name === 'heading' ? isSiman(node) || opens : false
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
    const first = opener && opens && type === 'paragraph' && !attrs.dropcap
    if (first) Object.assign(attrs, { dropcap: opener, capLook: meta.layout.body.openerLook || null })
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
        // A marker-only paragraph has model positions but no printable line to split.
        (ctx.lineAtoms && !el.textContent && !el.querySelector('br, ' + OBJECTS)) ||
        (!long && !!tabPlan(node, meta)?.end),
      shape = solid
        ? null
        : shapeOf({
            cap: attrs.dropcap,
            // פסקה קצרה מהאות: הבאה מתחילה מתחת לאות. באות פתיחה שנקבעה בפסקה עצמה – כמו שהיה
            hold: first || !!attrs.capLook,
            second: !attrs.dropcap && (attrs.indent2 ?? style.indent2),
            goblet: attrs.ending === 'goblet',
            figure: pic
          })
    if (source !== node) applyJoin(el, ctx.joins.get(node))
    if (first) {
      el.dataset.dropcap = String(opener)
      if (attrs.capLook) el.dataset.cap = attrs.capLook
      // האות עומדת בתחילת הטור, גם בפסקה שהשורה הראשונה שלה מוזחת
      el.style.textIndent = '0'
    }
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
      flat: !!more?.flat, // בעמוד משלו, בלי פירושים בצדדים
      heading: type === 'heading',
      figure: figure?.attrs.id, // התמונה שהפסקה עוטפת, ליעדים של הפניות ושל רשימת האיורים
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
  const collectNotes = (node, item, got) => {
    const last = new Map() // אזור ← הסוף של ההערה האחרונה שלו
    const open = [] // הביאורים שהסריקה נמצאת בתוכם
    let ended = 0 // הסוף של הערת הסיום שהסריקה נמצאת בתוכה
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
        ended = Math.max(ended, off + n.nodeSize)
        return true
      }
      const lane = laneOf.get(n.attrs.sys)
      // כותרת צד נבנית לכל צד של הגיליון לחוד (side.js)
      const block = lane.side
        ? { key: n.attrs.id, size: Math.max(1, n.content.size), node: n, section }
        : noteBlock(ctx, n, section)
      block.siman = siman
      const before = last.get(lane)
      // הערה שצמודה לקודמת מאותו אזור: שתיהן על אותה מילה
      block.same = !!before && !node.textBetween(before, off, ' ', ' ').trim()
      last.set(lane, off + n.nodeSize)
      while (open.length && off >= open.at(-1).end) open.pop()
      const around = open.at(-1)
      block.inside = around ? { note: around.block, at: off - around.off - 1 } : null
      open.push({ block, off, end: off + n.nodeSize })
      got.notes.push({ lane: lane.index, block })
      item.notes.push({ lane: lane.index, off, id: n.attrs.id, inner: !!around || off < ended })
      return true
    })
  }

  // הפסקאות שבתוך רשימה או ציטוט, לפי התוויות שלהם
  const partsOf = (block, pos) => {
    const own = [],
      end = pos + block.nodeSize
    while (labels[label]?.pos < pos) label++
    while (labels[label]?.pos < end) own.push(labels[label++])
    const tag = own.map(l => Object.values(itemAttrs(l)).join()).join('|')
    let got = kept.lists.get(block)
    if (got?.tag !== tag) {
      got = { tag, list: leaves(ctx.ser, new Map(own.map(l => [l.pos, l])), block, pos) }
      kept.lists.set(block, got)
    }
    return got.list
  }

  const enter = ({ attrs }) => {
    const flows = attrs.start === 'continuous'
    cont = flows ? attrs : null
    if (!flows) columns = applySection(meta, attrs)
  }
  const isSiman = block => block.type.name === 'heading' && block.attrs.level <= 2
  // מה שלפני הקטע שמעמדים קובע רק את המצב שבו הוא מתחיל
  const pass = (block, pos) => {
    if (block.type.name === 'section_break') enter(block)
    if (isSiman(block)) siman = block.attrs.id || String(pos)
  }

  const one = (block, pos, i) => {
    const type = block.type.name
    if (type === 'page_break') return items.push({ brk: true, parity: null })
    if (type === 'section_break') {
      enter(block)
      if (block.attrs.start !== 'continuous' && items.length)
        items.push({ brk: true, parity: PARITY[block.attrs.start] || null, section: true })
      return
    }
    let cols = bookColsFor(columns, block, cont?.cols ?? null)
    if (type === 'column_break') return cols > 1 ? (colStart = true) : items.push({ brk: true, parity: null })
    if (isSiman(block)) siman = block.attrs.id || String(pos)
    // כותרת – לרוחב כל הטורים; בעימוד הבסיסי – לפי הסגנון שלה
    if (type === 'heading' && !meta.layout.body.headInCols) cols = 1
    if (block.attrs.breakBefore) breakPage()
    const start = headingStart(meta, block)
    if (start && items.length) breakPage(start === 'page' ? null : start)
    if (type === 'image' && isBeside(block.attrs)) {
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
        flat = hasSides(meta.layout),
        more = { split, tag: ctx.ixKey, flat }
      if (flat) breakPage()
      add(block, [], bandOf(1, set), { ...more, title: true })
      add(block, [], bandOf(+block.attrs.cols || 2, { colGap: INDEX_GAP }, 'index'), more)
      if (flat) breakPage()
      return
    }
    const band = bandOf(cols, set)
    for (const { node, wrap } of partsOf(block, pos)) {
      if (node !== block && node.attrs.breakBefore) breakPage() // פריט ברשימה שמתחיל עמוד חדש
      add(node, wrap, band)
    }
  }
  const until = range?.to ?? doc.childCount
  for (let i = 0, pos = 0; i < until; i++) {
    nth = i
    if (i < (range?.from || 0)) pass(doc.child(i), pos)
    else one(doc.child(i), pos, i)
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
    systems = list => list.flatMap(s => s.systems),
    gapIn = n => {
      const gap = ctx.noteGap(n)
      return gap && gap * MM
    }
  const lane = (systems, columns, head, rules = null) => ({
    ...{ systems, cols: columns, gap: gapIn(columns), head, rules, notes: [], index: 0 }
  })
  const groups = groupsOf(meta.layout),
    named = s => (s.showTitle && s.title) || ''
  // כל קבוצה היא אזור לעצמה, או שני אזורים זה לצד זה
  const grouped = () =>
    groups.flatMap(([s, other]) =>
      other
        ? [s, other].map((m, k) => ({
            ...{ ...lane(m.systems || [], 1, null, ownRules(meta)), title: named(m), titleLook: titleLook(m) },
            ...{ pair: !k, above: k ? null : groupHead(meta, s, '') }
          }))
        : {
            ...lane(s.systems, cols(s), groupHead(meta, s, named(s)), ownRules(meta)),
            ...{ gap: s.colGap ? s.colGap * MM : gapIn(cols(s)), ruled: s.colRule === true }
          }
    )
  let lanes
  if (meta.layout.body.laneBySection) lanes = bottom.map(s => lane(s.systems, cols(s), areaHead(meta, s.systems[0])))
  else if (groups && !hasSides(meta.layout)) lanes = grouped()
  else if (meta.layout.template === 'mb') {
    // משנה ברורה: שני המדורים הראשונים זוג, וכל השאר מתחתם לרוחב העמוד
    const pair = ['x1', 'x2'].map(id => bottom.find(s => s.id === id)),
      rest = bottom.filter(s => !pair.includes(s)),
      rules = ownRules(meta)
    lanes = [
      ...pair.map((s, k) => ({
        ...lane(s?.systems || [], 1, null, rules),
        title: s ? named(s) : '',
        titleLook: titleLook(s),
        pair: !k
      })),
      lane(systems(rest), 1, null, rules || sectionRules(meta, rest))
    ]
  } else if (hasSides(meta.layout)) {
    // גמרא ושולחן ערוך: הפירוש הפנימי והחיצוני בצדי הגוף, וכל השאר בתחתית
    const rules = ownRules(meta),
      at = (...places) => sections.filter(s => places.includes(s.position) && s.systems?.length)
    lanes = [
      ...[at('inner', 'right'), at('outer', 'left')].map(list => ({
        ...lane(systems(list), 1, null, rules),
        title: list.find(s => s.showTitle)?.title || '',
        look: lookOf(list)
      })),
      ...(groups ? grouped() : [lane(systems(bottom), bottom.length ? Math.min(...bottom.map(cols)) : 1, null, rules)])
    ]
  } else lanes = [lane(systems(bottom), bottom.length ? Math.min(...bottom.map(cols)) : 1, null, ownRules(meta))]
  const margin = sections.filter(s => s.position === 'margin' && s.systems?.length)
  // כשלאחד מהם נקבע צד – כל אחד הוא מדור לעצמו (marginstack.js)
  if (margin.some(s => s.marginSide))
    lanes.push(...margin.map(s => ({ ...lane(s.systems, 1, null), side: true, section: s })))
  else if (margin.length)
    lanes.push({ ...lane(systems(sections.filter(s => s.position === 'margin')), 1, null), side: true })
  lanes.forEach((l, i) => (l.index = i))
  return lanes
}

// מה שהפירוש שבצד קובע לעצמו (doc/pagefields.js). כשכמה מדורים באותו צד – הראשון שקבע
function lookOf(list) {
  const look = { name: (list.find(s => s.titleAt) || list[0])?.title || '', fontSize: list[0]?.fontSize }
  for (const k of [
    'sideW',
    'sideGap',
    'sideLine',
    'crown',
    'titleAt',
    'titleSize',
    'titleFont',
    'soloWrap',
    'catchword'
  ])
    look[k] = list.find(s => s[k] != null)?.[k]
  look.title = titleLook(list.find(s => s.showTitle))
  return look
}

// ביאורים ברצף שבאים זה אחרי זה – רצף אחד; מערכת עם מפריד משלה פותחת רצף חדש. כשסוף הרצף במרכז – גם כותרת סימן
// ומספור שמתחיל מחדש, כדי שלכל סימן תהיה שורה אחרונה משלו
function chainNotes({ notes, rules, side }) {
  if (side) return
  let chain = 0
  notes.forEach((b, i) => {
    const prev = notes[i - 1]
    if (
      !prev?.runIn ||
      !b.runIn ||
      (rules && prev.sys !== b.sys) ||
      (b.centerEnd && (b.restarts || b.siman !== prev.siman))
    )
      chain++
    b.chain = b.runIn ? chain : null
    if (b.runIn || prev?.runIn || !b.same || !b.joins || prev.solid || b.solid) return
    prev.chain ??= ++chain
    b.chain = prev.chain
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

// קו מעל מדור שהתבנית מפרידה (sec.sep), עם שם המדור כשמסומן "כותרת המדור". בחירה של מפריד לכל העימוד קודמת לו
function sectionRules(meta, sections) {
  const marked = sections.filter(s => s.sep && (s.sep === 'name' || !markSettings(meta).toraniRule))
  if (!marked.length) return null
  return new Map(
    marked.flatMap(s => {
      // 'name' – רק השם, כמו השמות שמעל זוג הביאורים
      const plain = s.sep === 'name',
        sep = make('div', plain ? 'flow-titles' : 'pw-sep series-rule')
      if (plain) sep.textContent = s.showTitle ? s.title : ''
      else {
        sep.dataset.k = s.sep
        if (s.showTitle) decorateRule(sep, { sepLabel: s.title })
      }
      const el = make('div', 'ln-rule')
      el.append(sep)
      const rule = { el, h: 0 }
      return s.systems.map(id => [id, rule])
    })
  )
}

// העיצוב של השם שמעל מדור, או ריק כשלא נקבע לו עיצוב
export const titleLook = s => ({
  ...(s?.titleFont ? { fontFamily: '"' + s.titleFont + '",serif' } : {}),
  ...(s?.titleSize ? { fontSize: s.titleSize + 'pt' } : {}),
  ...(s?.titleAlign ? { textAlign: s.titleAlign } : {})
})

// מה שמעל קבוצה בתחתית: המפריד שלה והשם. במפריד של כל מערכת – רק השם
function groupHead(meta, s, name) {
  const rule = s.sep && s.sep !== 'name' && !hasOwnRules(meta) && !markSettings(meta).toraniRule ? s.sep : ''
  if (!rule && !name) return null
  const head = make('div', 'flow-group')
  if (rule) {
    const sep = make('div', 'pw-sep series-rule')
    sep.dataset.k = rule
    if (name) decorateRule(sep, { sepLabel: name })
    head.append(sep)
  } else head.append(Object.assign(make('div', 'flow-titles', name)))
  Object.assign(head.lastElementChild.style, titleLook(s))
  return head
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
  p.style.cssText += ';' + spacingCss(sec).join(';')
  if (sec.align && sec.align !== 'justify') p.style.textAlign = sec.align
  if (look) {
    p.classList.add('side-note')
    styleSide(p, look, system.color || '#555')
  }
  const { label, n: count } = num.labels.get(n.attrs.id) || {}
  if (label) p.append(make('span', 'sl', label + '\u00a0'))
  const lead = leadRange(n, sec.lead === 'words' ? sec.leadN : 0, sec.lead === 'until' ? sec.leadTo || '.' : null)
  if (lead?.to > 0) {
    const span = make('span', 'lead')
    // האות הגדולה לא מגביהה את השורה
    if (sec.leadSize) Object.assign(span.style, { fontSize: sec.leadSize / 100 + 'em', lineHeight: '0' })
    if (sec.leadFont) span.style.fontFamily = '"' + sec.leadFont + '",serif'
    span.append(ser.serializeFragment(n.content.cut(0, lead.to)))
    p.append(span, ser.serializeFragment(n.content.cut(lead.to)))
  } else p.append(ser.serializeFragment(n.content))
  // הזחת שורה שנייה או שורה אחרונה במרכז – כל ביאור פסקה משלו; במרכז רק בסוף הרצף ('run') – הביאורים נשארים ברצף
  const second = system.smartIndent ? true : sec.indent2 || false,
    centerEnd = sec.lastCenter === 'run' && !system.lastCenter,
    runIn = ctx.runIn && !look && !!sec.runIn && !second && (!sec.lastCenter || centerEnd) && !system.lastCenter
  if (!runIn && (system.lastCenter || sec.lastCenter)) p.style.textAlignLast = 'center'
  if (!runIn && !second && sec.firstIndent) {
    p.style.textIndent = sec.firstIndent + 'em'
    // הזחה תלויה: שאר השורות נכנסות פנימה, והראשונה לא יוצאת מהטור
    if (sec.firstIndent < 0) p.style.paddingInlineStart = -sec.firstIndent + 'em'
  }
  if (sec.color) p.style.color = sec.color
  if (sec.bold) p.style.fontWeight = '700'
  return {
    key: n.attrs.id,
    sys: n.attrs.sys,
    runIn,
    centerEnd: runIn && centerEnd,
    restarts: count === 1,
    ...{ gap: sec.noteGap == null ? undefined : sec.noteGap * MM, startLines: sec.startLines, joins: !!sec.joinSame },
    node: n,
    el: stripPoints(Bidi.isolateDOM(p), sec.points),
    size: Math.max(1, n.content.size),
    solid: !p.textContent && !p.querySelector(OBJECTS) && !runIn,
    shape: shapeOf({ second }),
    note: true
  }
}

// פסקה ששורות שלה צרות מהאחרות (shape.js), או null
const shapeOf = s => (s.cap || s.second || s.goblet || s.figure ? s : null)
