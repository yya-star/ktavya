// מנוע השורות: כל פסקה נשברת לשורות פעם אחת, החלוקה לעמודים היא חשבון על גבהים (flow.js), ורק אז מציירים.
// המנוע עומד בפני עצמו; מה שמשותף לשני המנועים נמסר ב־opts (layout/choose.js)
import { Fragment } from 'prosemirror-model'
import { computeNumbering } from '../../editor/plugins.js'
import { measureCSS, shownCSS } from '../pagecss.js'
import { MM } from '../../util.js'
import { NOTE_GAP, PAIR_BELOW, PAIR_GAP } from '../../doc/notelook.js'
import { groupsOf } from '../../doc/notegroups.js'
import { flowMeta } from '../../doc/pagedecor.js'
import { noteGaps } from '../../doc/notecolgap.js'
import { collect, make } from './content.js'
import { rowsOf } from './blocks.js'
import { Kept } from './kept.js'
import { Measure } from './measure.js'
import { Flow } from './flow.js'
import { Around } from './around.js'
import { Resume, entry } from './resume.js'
import { Places } from './places.js'
import { Stream } from './notes.js'
import { pitchesOf, samePitches } from './grid.js'
import { pageFrame, outlinePage, fillPage, band, columnsBox } from './draw.js'
import { aroundModel, gapOf } from './sidemodel.js'
import { MarginStack } from './marginstack.js'
import { lateNotes } from './late.js'
import { catchwords } from './catchword.js'
import { unsupported, notSupported, hasSides } from './support.js'
import { SideNotes } from './side.js'
import { PageWindow, startAt } from './window.js'
import { tocEntries } from '../../doc/tocentries.js'
import { borderJoins } from '../../doc/borderjoin.js'
import { collectIndex } from '../../doc/indexdata.js'
import { pageMarks, pageNumbers, variedPages } from '../../doc/pagenumbers.js'
import { PAGES_FIELD } from '../../doc/pagefield.js'
import { pageTotal } from '../refpages.js'

const COL_GAP = 4 * MM // .flow-ncols
const SLICE = 30 // אלפיות שנייה בין הפסקות לדפדפן
const REF_TURNS = 3 // כמה פעמים מעמדים עד שמספרי ההפניות יציבים

let fontsReady = false,
  fontTurn = 0
// גופן שנטען אחרי המדידה משנה את הרוחב של מה שכבר נמדד
document.fonts.addEventListener('loadingdone', () => fontTurn++)

/** @param {import('prosemirror-model').Node} doc @param {any} meta @param {HTMLElement} root
 * @param {any} opts makeSerializer, loadImages, typeset, geometry, pageNumText, pageLabel, writeRefs, finishPage, runningHeads,
 *   part – קטע של החיבור שהדף שלו אחר, עמודים שלמים (parts.js); runIn, solo, alignCols, colGrid, evenLines, fullPages, noteGaps, shrink, sides, sideTitles, stale, progress. reuse – מקום לשמור בו בין עימוד לעימוד; lazy – אילו עמודים לצייר מיד; range – רק כמה עמודים מתוך החיבור (window.js) */
export async function layoutLines(doc, meta, root, opts) {
  const start = performance.now(),
    L = meta.layout,
    profile = (meta.profiles || []).find(x => x.id === meta.profile) || {}
  const sections = L.sections.map(s => ({ ...s, position: profile.hide?.includes(s.id) ? 'hidden' : s.position })),
    sectionFor = new Map(sections.flatMap(s => s.systems.map(id => [id, s]))),
    sys = id => meta.systems.find(s => s.id === id) || {}
  const why = unsupported(doc, meta, { sectionFor, sides: opts.sides, parted: !!opts.part })
  if (why) throw notSupported(why)

  const pause = breather(opts)
  await loadFonts()
  const range = opts.range ? new PageWindow(opts.range) : null,
    part = opts.part || null,
    span = range || part,
    offset = part?.offset || 0, // כמה עמודים לפני הקטע
    gapOf = noteGaps(doc, meta, part || {}),
    noteGap = [2, 3].map(gapOf)
  const sig = JSON.stringify([
      flowMeta(meta),
      noteGap,
      opts.runIn,
      opts.solo,
      opts.alignCols,
      opts.colGrid,
      opts.evenLines,
      opts.fullPages,
      opts.noteGaps,
      opts.shrink,
      opts.isolateMeasure,
      opts.lineAtoms,
      opts.longBlocks,
      opts.printedParity,
      opts.sideTitles,
      fontTurn,
      devicePixelRatio
    ]),
    reuse = opts.reuse || {},
    /** @type {any} */
    kept = reuse.lines?.sig === sig ? reuse.lines : (reuse.lines = new Kept(sig))
  await loadImages(span ? doc.copy(Fragment.from(doc.children.slice(span.from, span.to))) : doc, kept, opts)

  const num = computeNumbering(doc, meta),
    blocks = doc.children,
    has = type => blocks.some(n => n.type.name === type),
    toc = tocEntries(doc, meta, num),
    index = has('index_block') ? collectIndex(doc, meta) : []
  const ctx = {
    doc,
    range: span,
    meta,
    noteGap: gapOf,
    num,
    sys,
    sections,
    sectionFor,
    runIn: opts.runIn,
    lineAtoms: opts.lineAtoms,
    refs: kept.refs,
    joins: borderJoins(doc, meta),
    tocKey: JSON.stringify(toc),
    ixKey: JSON.stringify(index),
    ser: null
  }
  const stage = openStage(root, kept, meta, opts),
    { g } = stage
  try {
    // הפניה לעמוד נמדדת עם המספר של העימוד הקודם. אם הוא השתנה מעמדים שוב, כדי שהשורות יתאימו לרוחב שלו
    const varied = variedPages(doc, meta) && !span
    let measured, flow, places, targets, numbers
    for (let turn = 1; ; turn++) {
      ctx.ser = opts.makeSerializer({
        meta,
        num,
        refs: ctx.refs,
        headings: [],
        tocEntries: toc,
        ixData: index,
        joins: ctx.joins,
        secOf: id => sectionFor.get(id),
        sys
      })
      const { items, lanes } = await collect(ctx, kept, pause)
      await measureAll(items, lanes, { ctx, kept, stage, opts, pause })
      measured = performance.now()
      flow = await paginate(items, lanes, { kept, stage, meta, opts, pause, range })
      // העמוד המבוקש זוגי במקומו, כדי שיעמוד בצד שלו: עמוד ריק אחד לפני הכול
      if (range && range.first(flow.log) % 2)
        flow = await paginate(items, lanes, { kept, stage, meta, opts, pause, range, shift: true })
      places = new Places(
        flow.log.map(e => e.data),
        flow.items,
        lanes
      )
      if (!range) places.check()
      if (part) break // מספרי העמודים של כל הקטעים יחד – parts.js
      const refs = new Set(blocks.flatMap(n => kept.factsOf(n).refs))
      const marks = varied ? pageMarks(doc, meta) : [],
        count = flow.log.length
      targets = places.find(new Set([...refs, ...toc.map(e => e.id), ...indexTargets(index), ...marks]))
      numbers = varied ? pageNumbers(doc, meta, { pageOf: targets, heads: num.heads, count }) : null
      const label = i => (numbers ? numbers.label(i) : opts.pageLabel(meta, i))
      ctx.refs = new Map([...refs].map(to => [to, targets.has(to) ? label(targets.get(to)) : '?']))
      if (refs.has(PAGES_FIELD)) ctx.refs.set(PAGES_FIELD, pageTotal(meta, count))
      const stable = [...ctx.refs].every(([to, text]) => kept.refs.get(to) === text)
      if (stable || range || turn === REF_TURNS) break
      kept.refs = ctx.refs
      remember(kept, flow, flow.items, lanes)
    }
    const paged = performance.now()

    // עמוד שהתוכן שלו והמקום שלו לא השתנו נשאר כמו שהוא
    const first = range ? range.first(flow.log) : 0,
      old = kept.sheets || [],
      catches = catchwords(flow, stage.around),
      log = range ? flow.log.slice(first, first + range.count) : flow.log,
      number = range ? range.number : offset,
      sheets = log.map(({ data }, k) => {
        const i = first + k
        const same =
          old[i]?.data === data &&
          old[i].index === number + k &&
          JSON.stringify(old[i].catches) === JSON.stringify(catches[i])
        return same ? old[i] : new Sheet(data, number + k, { meta, opts, g, stage, catches: catches[i] })
      })
    const refs = part ? null : { targets, numbers, total: flow.log.length }
    for (const s of sheets) {
      if (!opts.lazy || opts.lazy(s.index) || s.title) s.draw(refs)
      if (s.index % 20 === 19) opts.progress?.(s.index + 1)
      await pause()
    }
    // מכאן עד הסוף בלי הפסקות: העמודים שנשארו כבר מוצגים, ומשתנים יחד עם החדשים
    for (const s of sheets) s.refs = refs
    const pages = sheets.map(s => s.page)
    if (refs) {
      opts.writeRefs(
        sheets.filter(s => s.drawn).map(s => s.page),
        meta,
        targets,
        numbers,
        refs.total
      )
      opts.runningHeads(pages, meta, numbers)
    }
    if (!range) {
      remember(kept, flow, flow.items, flow.lanes)
      kept.sheets = sheets
    }
    const end = performance.now()
    return {
      pages,
      els: pages,
      issues: [
        ...sheets
          .filter(s => s.data.clipped)
          .map(s => ({ kind: 'clip', page: s.index, msg: 'קטע או ביאור גדולים מדי לעמוד' })),
        ...(range ? [] : lateNotes(flow.items, flow.lanes, places, offset))
      ],
      ledger: places.ledger,
      style: stage.style,
      stage: stage.el,
      partial: !!range,
      /** איפה מתחיל עמוד בחיבור, כדי לחזור אליו אחרי שינוי בעימוד */
      startOf: i => startAt(flow.log, i),
      window: range && {
        // הקטע שנמסר נגמר לפני שהעמודים התמלאו
        short: range.to < doc.childCount && !range.full(flow.log),
        next: startAt(flow.log, first + range.count),
        last: flow.done && range.to >= doc.childCount && flow.log.length <= first + range.count
      },
      engine: 'lines',
      /** לקטע (parts.js): איפה כל מזהה, ומה מציגות ההפניות לעמוד @param {Set<string>} ids */
      find: ids => places.find(ids),
      wanted: new Set(blocks.slice(span?.from || 0, span?.to).flatMap(n => kept.factsOf(n).refs)),
      setRefs: value => sheets.forEach(s => (s.refs = value)),
      /** מצייר עמוד שעוד לא צויר; true – אם צויר עכשיו */
      draw: i => !!sheets[i]?.draw(),
      drawn: i => sheets[i].drawn,
      /** מה שיש בעמוד (flow.js), גם אם עוד לא צויר */
      dataOf: i => sheets[i].data,
      /** העמוד שבו נמצאת פסקה או ביאור, גם אם עוד לא צויר */
      pageOf: (id, off = 0) => places.page(id, off) ?? places.find(new Set([id])).get(id) ?? null,
      timing: {
        measure: measured - start,
        paginate: paged - measured,
        build: end - paged,
        reused: flow.reused,
        converged: flow.met ? flow.met.at : null
      }
    }
  } catch (e) {
    // עימוד שהופסק באמצע הכתיבה משאיר את מה שכבר נמדד; אחרי תקלה מתחילים מחדש
    if (!e.stale) reuse.lines = null
    throw e
  } finally {
    stage.model.page.remove()
  }
}

const indexTargets = terms =>
  terms.flatMap(t => [...t.refs, ...t.subs.flatMap(s => s.refs)].map(r => r.bid)).filter(Boolean)

function remember(kept, flow, items, lanes) {
  kept.last = { items, notes: lanes.map(l => l.notes), log: flow.log, pitches: flow.C.pitches }
}

// שטח המדידה: עמוד לדוגמה, וכל המידות נלקחות בו, במקום שבו התוכן יצויר
function openStage(root, kept, meta, opts) {
  if (!kept.stage) {
    const g = opts.geometry(meta, 0)
    if (g.ch < 80 || g.cw < 100) throw Error('השוליים אינם משאירים די שטח בעמוד')
    const style = make('style'),
      model = pageFrame(meta, g, 0, '')
    style.textContent = shownCSS(meta)
    model.page.style.visibility = 'hidden'
    const el = make('div', 'flow-stage'),
      sheet = make('style')
    sheet.textContent = measureCSS(meta, el)
    kept.stage = { style, sheet, el, g, model, pairs: null, around: null }
  }
  const { sheet, el, model } = kept.stage
  if (sheet.parentNode !== root || el.parentNode !== root) root.replaceChildren(sheet, el)
  el.replaceChildren(model.page)
  return kept.stage
}

// מודד את מה שלא נמדד בעימוד קודם
async function measureAll(items, lanes, { ctx, kept, stage, opts, pause }) {
  const { model, g } = stage,
    L = ctx.meta.layout,
    fresh = items.filter(x => !x.brk && !x.ready),
    beside = hasSides(L)
  if (beside)
    stage.around ||= aroundModel(model, lanes, g.cw, L, {
      ...opts,
      bodySize: ctx.meta.styles.para.body?.size || 12
    })
  await readImages([...fresh, ...lanes.flatMap(l => l.notes.filter(b => !b.ready && !l.side))])
  for (const b of new Set(fresh.map(x => x.band))) {
    let at = kept.measures.get(b)
    if (!at) {
      const box = b.cols > 1 ? columnsBox(b) : null
      at = { box, m: new Measure(box?.hosts[0] || model.body, (g.cw - (b.cols - 1) * b.gap) / b.cols, opts.typeset) }
      at.m.tallRow = g.ch / 2
      if (opts.longBlocks) at.m.pageHeight = g.ch
      at.m.shrink = opts.shrink
      // בטורים השורות קצרות, ושם שבירה של "כמה שנכנס" משאירה רווחים גדולים בין המילים
      at.m.even = !!opts.evenLines && b.cols > 1
      at.m.tight = beside ? stage.around.outer[0] + stage.around.outer[1] : 0
      kept.measures.set(b, at)
    }
    model.body.replaceChildren(...(at.box ? [at.box.row] : []))
    await inBatches(
      fresh.filter(x => x.band === b),
      at.m,
      pause
    )
    model.body.replaceChildren()
  }
  if (beside) await fitSolid(items, stage, opts, pause)
  if (!stage.pairs) {
    // בגמרא ובשולחן ערוך: במידות של ההמשך הרחב של הפירושים
    const pairGap = L.body.crownGap == null ? undefined : gapOf(L.body.crownGap, L.body, g.cw) / MM,
      body = beside ? { ...L.body, pairGap, pairRatio: 0.5 } : L.body
    stage.pairs = lanes.flatMap((l, at) =>
      l.pair ? [{ ...pairModel(model, lanes.slice(at, at + 2), g.cw, body, opts), at }] : []
    )
  }
  const pairs = [...stage.pairs, stage.around?.pair].filter(Boolean)
  for (const pair of pairs) pair.tilted = null
  const margins = lanes.filter(l => l.section)
  if (margins.length) {
    stage.margins ||= new MarginStack(ctx, margins, opts.geometry, model.page)
    stage.margins.begin(ctx)
  }
  for (const lane of lanes) {
    if (!lane.notes.length) continue
    if (lane.section) continue
    if (lane.side) {
      lane.notesAt ||= new SideNotes(ctx, lane, opts.geometry, model.page)
      lane.notesAt.begin(ctx)
      continue
    }
    lane.noteGap = opts.noteGaps ? (L.body.noteGap ?? NOTE_GAP) * MM : 0
    if (!lane.m) {
      // בזוג – הטור הצר, כדי שמילה ארוכה ממנו תיחתך
      const width = lane.width || (g.cw - (lane.cols - 1) * (lane.gap ?? COL_GAP)) / lane.cols,
        others = [...model.notes.childNodes],
        host = laneModel(model, lane)
      lane.m = new Measure(host, width)
      lane.m.shrink = opts.shrink
      // שורות של ביאורים נמדדות גם בזמן החלוקה לעמודים, ולכן המקומות של כל האזורים נשארים
      model.notes.replaceChildren(...others, host.parentElement)
    }
    await inBatches(
      lane.notes.filter(b => !b.ready),
      lane.m,
      pause
    )
    lane.stream = new Stream(lane.notes, lane.m)
    for (const pair of pairs) {
      const k = lane.index - (pair.at || 0)
      if (!pair.lanes[k]) continue
      const at = (width, cols) => ({ ...lane, cols, stream: new Stream(lane.notes, lane.m, width) })
      pair.lanes[k] = {
        side: pair === stage.around?.pair ? at((g.cw - pair.gap) / 2, 1) : lane,
        half: at((g.cw - COL_GAP) / 2, 2),
        wide: at(g.cw, 1)
      }
    }
  }
}

async function paginate(items, lanes, { kept, stage, meta, opts, pause, range = null, shift = false }) {
  const L = meta.layout,
    { offset = 0, parity = null } = opts.part || {},
    // בתבנית הרגילה הרווח שמעל הביאורים מתכווץ מעט כשזה מכניס עוד שורה, כמו במנוע הקודם
    gap = notesGap(L),
    least = L.body.laneBySection ? gap : gap - Math.min(4.5, gap * 0.4)
  const pitches = opts.colGrid ? pitchesOf(items) : new Map(),
    // גובה שורה אחר ברשת מזיז את כל העמודים
    last = kept.last && samePitches(pitches, kept.last.pitches) ? kept.last : null
  const conf = {
    pairs: new Map(stage.pairs.map(p => [p.at, p])),
    grouped: !!groupsOf(L),
    between: groupsOf(L) && opts.noteGaps ? (L.body.pairBelow ?? PAIR_BELOW) * MM : stage.pairs[0]?.below || 0,
    around: stage.around,
    margins: stage.margins,
    // שומרי הדף עומדים מתחת לתוכן
    height: stage.g.ch - (stage.around?.catching.h || 0),
    gap: least,
    longBlocks: opts.longBlocks,
    firstPage: (opts.printedParity ? L.page.firstPage || 1 : 1) + offset,
    pageOffset: offset,
    widows: Math.max(1, L.widows || 2),
    orphans: Math.max(1, L.orphans || 2),
    fill: L.fillPage !== false,
    full: opts.fullPages && L.fillPage !== false,
    spare: gap - least,
    align: opts.alignCols,
    respace: !!opts.respace,
    pitches,
    vertical: stage.around ? null : verticalOf(L),
    measureOf: band => kept.measures.get(band)?.m
  }
  const Builder = stage.around ? Around : Flow,
    flow = new Builder(items, lanes, conf, last && new Resume(last, items, lanes))
  if (parity && !flow.log.length) flow.parity = parity
  if (shift) flow.log.push({ ...entry(flow), data: { blank: true, body: [], areas: [] } })
  range?.reset()
  while (!flow.done && !range?.full(flow.log)) {
    flow.next()
    await pause()
  }
  if (!flow.log.length) flow.blank()
  return flow
}
// פריסת הטקסט לגובה העמוד (layout.body.vAlign); null – כרגיל
const verticalOf = ({ body }) =>
  body.vAlign
    ? { mode: body.vAlign, lines: Math.max(0, body.vLines ?? 50), paras: Math.max(0, body.vParas ?? 50) }
    : null
const notesGap = L => (L.notesGap ?? 3) * MM

/** עמוד בחלונית: המסגרת נבנית מיד, והתוכן – כשצריך אותו */
class Sheet {
  constructor(data, index, { meta, opts, g, stage, catches }) {
    Object.assign(this, { data, index, meta, opts, g, stage, catches, drawn: !!data.blank, refs: null })
    this.frame = pageFrame(meta, opts.geometry(meta, index), index, opts.pageNumText(meta, index))
    this.page = this.frame.page
    // דף שער מצויר מיד: הגובה שלו נקבע לפי המידות בשטח המדידה, בלי ההקטנה של החלונית
    this.title = data.body.some(run => run.pieces?.some(p => p.block.node.type.name === 'title_page'))
    outlinePage(this.frame, data)
  }
  draw(refs = this.refs) {
    if (this.drawn) return false
    this.drawn = true
    const L = this.meta.layout
    const { around } = this.stage,
      swap = !!L.page.mirror && !this.opts.geometry(this.meta, this.index).spineRight
    fillPage(
      this.frame,
      this.data,
      this.g.ch,
      L.notesShort === 'body' ? notesGap(L) : null,
      around && { ...around, swap, catches: this.catches, bodyLook: bodyLook(this.meta) }
    )
    if (refs) this.opts.writeRefs([this.page], this.meta, refs.targets, refs.numbers, refs.total)
    this.opts.finishPage(this.page, this.index, this.stage.el)
    return true
  }
}

const bodyLook = ({ styles: { para } }) => ({
  fontFamily: '"' + (para.body?.font || 'Frank Ruhl Libre') + '",serif',
  fontSize: (para.body?.size || 12) + 'pt'
})

// מודד את מה שמעל האזור (מפריד, רווח) ומחזיר את הטור הראשון שלו למדידת הביאורים
function laneModel(model, lane) {
  const widths = Array(lane.cols).fill(1)
  lane.top = topOf(model, widths, undefined, lane.head)
  // אזור שיש מעליו אזור אחר: בלי הקו והרווח של ראש הביאורים
  lane.topAfter = lane.head ? lane.top : topOf(model, widths, undefined, null, true)
  const { row, hosts } = band(widths)
  model.notes.replaceChildren(row)
  for (const rule of lane.rules?.values() || []) {
    hosts[0].append(rule.el)
    rule.h = rule.el.getBoundingClientRect().height
    rule.el.remove()
  }
  return hosts[0]
}

// כמה תופסת רצועה מלבד התוכן שלה; after – כשהיא לא הראשונה
function topOf(model, widths, kind, head, after) {
  const { row, hosts } = band(widths, kind),
    probe = make('div')
  probe.style.height = '10px'
  hosts[0].append(probe)
  model.notes.replaceChildren(...(after ? [make('div')] : []), ...(head ? [head] : []), row)
  const h = model.notes.getBoundingClientRect().height - 10
  model.notes.replaceChildren()
  return h
}

// זוג הביאורים של משנה ברורה (pair.js): הרוחב של כל טור, ומה שתופסות הכותרות והקווים
function pairModel(model, lanes, width, body, opts) {
  const ratio = body.pairRatio || 0.5,
    widths = [ratio, 1 - ratio],
    gap = (body.pairGap ?? PAIR_GAP) * MM,
    below = opts.noteGaps ? (body.pairBelow ?? PAIR_BELOW) * MM : 0
  widths.forEach((w, i) => (lanes[i].width = (width - gap) * w))
  const titles = band([1, 1], 'flow-titles')
  titles.hosts.forEach((h, i) => {
    h.textContent = 'א'
    Object.assign(h.style, lanes[i].titleLook)
  })
  model.notes.replaceChildren(titles.row)
  const title = model.notes.getBoundingClientRect().height
  const head = lanes[0].above || null
  if (head) model.notes.replaceChildren(head)
  const headHeight = head ? model.notes.getBoundingClientRect().height : 0,
    tops = {}
  for (const kind of ['flow-pair', 'flow-wide', 'flow-bottom flow-ncols'])
    tops[kind] = { first: topOf(model, [1], kind), after: topOf(model, [1], kind, null, true) }
  return {
    lanes: [{}, {}],
    widths,
    gap,
    below,
    titles: lanes.slice(0, 2).map(l => l.title),
    looks: lanes.slice(0, 2).map(l => l.titleLook || {}),
    title,
    head,
    headHeight,
    tops,
    lines: below ? body.pairLines || 0 : 0,
    expand: body.expand !== false,
    solo: opts.solo,
    align: opts.alignCols
  }
}

// כותרת, קו, תמונה או טבלה נמדדים בכל אחד מהרוחבים: לבד, ליד פירוש אחד ובין שניים.
// עימוד שהופסק יכול להשאיר בלוק שנמדד (ready) בלי הרוחבים, ולכן בוחרים לפי fits
async function fitSolid(items, { around, model, g }, opts, pause) {
  const list = items.filter(b => b.solid && !b.flat && !b.float && !b.fits),
    all = list.map(b => [fitOf(b, around.cw)])
  // 1 – ליד הפירוש הראשון, 2 – ליד השני, 3 – בין שניהם
  const [one, two] = around.outer
  for (const [k, taken] of [
    [1, one],
    [2, two],
    [3, one + two]
  ]) {
    if (k === 2 && one === two) {
      for (const fits of all) fits[2] = fits[1]
      continue
    }
    const host = make('div'),
      width = around.cw - taken
    host.style.width = width + 'px'
    model.body.replaceChildren(host)
    const copies = list.map(b => {
        const el = b.el.cloneNode(true)
        return { ...b, el, rows: b.rows && rowsOf(b.node, el) }
      }),
      m = new Measure(host, width, opts.typeset)
    m.tallRow = g.ch / 2
    await inBatches(copies, m, pause)
    copies.forEach((b, i) => (all[i][k] = fitOf(b, width)))
    model.body.replaceChildren()
  }
  list.forEach((b, i) => (b.fits = all[i]))
}
// wide – הטבלה רחבה מהמקום שלה
const fitOf = ({ el, rows, lines, top, bottom, enter, padTop, padBottom, boxWidth }, width) => ({
  ...{ el, rows, lines, top, bottom, enter, padTop, padBottom },
  wide: !!rows && boxWidth > width + 1
})

async function loadFonts() {
  await document.fonts.ready
  if (fontsReady) return
  await Promise.all([...document.fonts].map(f => (f.status === 'unloaded' ? f.load().catch(() => {}) : null)))
  fontsReady = true
}

// תמונות שעוד לא נטענו בעימודים הקודמים
async function loadImages(doc, kept, opts) {
  const fresh = new Set(doc.children.flatMap(n => kept.factsOf(n).images).filter(src => !kept.images.has(src)))
  if (!fresh.size) return
  await opts.loadImages(doc)
  for (const src of fresh) kept.images.add(src)
}

// יחס הממדים של תמונה נקבע מראש, כדי שגם בעותק שלה הגובה יהיה ידוע מיד
async function readImages(blocks) {
  const images = blocks.flatMap(b => [
    ...(b.el?.querySelectorAll('img') || []),
    ...(b.shape?.figure?.querySelectorAll('img') || [])
  ])
  await Promise.all(
    images.map(async img => {
      try {
        await img.decode()
      } catch {
        throw notSupported('תמונה שלא נטענת')
      }
      if (img.style.position !== 'absolute') img.style.aspectRatio = img.naturalWidth + '/' + img.naturalHeight
    })
  )
}

async function inBatches(list, measure, pause, size = 200) {
  for (let i = 0; i < list.length; i += size) {
    const part = list.slice(i, i + size)
    measure.run(part)
    for (const b of part) b.ready = true
    await pause()
  }
}

// הפסקה קצרה לדפדפן, כדי שהכתיבה לא תיתקע; אם החיבור השתנה בינתיים – מפסיקים
function breather(opts) {
  let last = performance.now()
  return async () => {
    if (!opts.stale || performance.now() - last < SLICE) return
    await new Promise(r => setTimeout(r, 0))
    if (opts.stale()) throw Object.assign(Error('החיבור השתנה במהלך העימוד'), { stale: true })
    last = performance.now()
  }
}
