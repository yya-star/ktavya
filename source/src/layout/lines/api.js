// מנוע השורות: כל פסקה נשברת לשורות פעם אחת, החלוקה לעמודים היא חשבון על גבהים (flow.js), ורק אז מציירים.
// המנוע עומד בפני עצמו; מה שמשותף לשני המנועים נמסר ב־opts (layout/choose.js)
import { computeNumbering } from '../../editor/plugins.js'
import { docCSS } from '../../doc/docstyles.js'
import { MM } from '../../util.js'
import { PAIR_GAP } from '../../doc/notelook.js'
import { collect, make } from './content.js'
import { Kept } from './kept.js'
import { Measure } from './measure.js'
import { Flow } from './flow.js'
import { Resume } from './resume.js'
import { Places } from './places.js'
import { Stream } from './notes.js'
import { pageFrame, outlinePage, fillPage, band, columnsBox } from './draw.js'
import { unsupported, notSupported } from './support.js'
import { SideNotes } from './side.js'
import { tocLevel } from '../../doc/outlinelevel.js'
import { collectIndex } from '../../doc/indexdata.js'

const COL_GAP = 4 * MM // .flow-ncols
const SLICE = 30 // אלפיות שנייה בין הפסקות לדפדפן
const REF_TURNS = 3 // כמה פעמים מעמדים עד שמספרי ההפניות יציבים

let fontsReady = false,
  fontTurn = 0
// גופן שנטען אחרי המדידה משנה את הרוחב של מה שכבר נמדד
document.fonts.addEventListener('loadingdone', () => fontTurn++)

/** @param {import('prosemirror-model').Node} doc @param {any} meta @param {HTMLElement} root
 * @param {any} opts makeSerializer, loadImages, typeset, geometry, pageNumText, pageLabel, writeRefs, finishPage, runningHeads,
 *   runIn, solo, alignCols, fullPages, stale, progress. reuse – מקום לשמור בו בין עימוד לעימוד; lazy – אילו עמודים לצייר מיד */
export async function layoutLines(doc, meta, root, opts) {
  const start = performance.now(),
    L = meta.layout,
    profile = (meta.profiles || []).find(x => x.id === meta.profile) || {}
  const sections = L.sections.map(s => ({ ...s, position: profile.hide?.includes(s.id) ? 'hidden' : s.position })),
    sectionFor = new Map(sections.flatMap(s => s.systems.map(id => [id, s]))),
    sys = id => meta.systems.find(s => s.id === id) || {}
  const why = unsupported(doc, meta, { sectionFor })
  if (why) throw notSupported(why)

  const pause = breather(opts)
  await loadFonts()
  const sig = JSON.stringify([meta, opts.runIn, opts.solo, opts.alignCols, opts.fullPages, fontTurn, devicePixelRatio]),
    reuse = opts.reuse || {},
    /** @type {any} */
    kept = reuse.lines?.sig === sig ? reuse.lines : (reuse.lines = new Kept(sig))
  await loadImages(doc, kept, opts)

  const num = computeNumbering(doc, meta),
    blocks = doc.children,
    has = type => blocks.some(n => n.type.name === type),
    toc = has('toc')
      ? blocks.filter(tocLevel).map(n => ({ id: n.attrs.id, level: tocLevel(n), text: n.textContent }))
      : [],
    index = has('index_block') ? collectIndex(doc, meta) : []
  const ctx = {
    doc,
    meta,
    num,
    sys,
    sections,
    sectionFor,
    runIn: opts.runIn,
    refs: kept.refs,
    tocKey: JSON.stringify(toc),
    ixKey: JSON.stringify(index),
    ser: null
  }
  const stage = openStage(root, kept, meta, opts),
    { g } = stage
  try {
    // הפניה לעמוד נמדדת עם המספר של העימוד הקודם. אם הוא השתנה מעמדים שוב, כדי שהשורות יתאימו לרוחב שלו
    let measured, flow, places, targets
    for (let turn = 1; ; turn++) {
      ctx.ser = opts.makeSerializer({
        meta,
        num,
        refs: ctx.refs,
        headings: [],
        tocEntries: toc,
        ixData: index,
        secOf: id => sectionFor.get(id),
        sys
      })
      const { items, lanes } = await collect(ctx, kept, pause)
      await measureAll(items, lanes, { ctx, kept, stage, opts, pause })
      measured = performance.now()
      flow = await paginate(items, lanes, { kept, stage, meta, opts, pause })
      places = new Places(
        flow.log.map(e => e.data),
        items,
        lanes
      )
      places.check()
      const refs = new Set(blocks.flatMap(n => kept.factsOf(n).refs))
      targets = places.find(new Set([...refs, ...toc.map(e => e.id), ...indexTargets(index)]))
      ctx.refs = new Map([...refs].map(to => [to, targets.has(to) ? opts.pageLabel(meta, targets.get(to)) : '?']))
      const stable = [...ctx.refs].every(([to, text]) => kept.refs.get(to) === text)
      if (stable || turn === REF_TURNS) break
      kept.refs = ctx.refs
      remember(kept, flow, items, lanes)
    }
    const paged = performance.now()

    // עמוד שהתוכן שלו והמקום שלו לא השתנו נשאר כמו שהוא
    const old = kept.sheets || [],
      sheets = flow.log.map(({ data }, i) =>
        old[i]?.data === data ? old[i] : new Sheet(data, i, { meta, opts, g, stage })
      )
    for (const s of sheets) {
      if (!opts.lazy || opts.lazy(s.index) || s.title) s.draw(targets)
      if (s.index % 20 === 19) opts.progress?.(s.index + 1)
      await pause()
    }
    // מכאן עד הסוף בלי הפסקות: העמודים שנשארו כבר מוצגים, ומשתנים יחד עם החדשים
    for (const s of sheets) s.targets = targets
    const pages = sheets.map(s => s.page)
    opts.writeRefs(
      sheets.filter(s => s.drawn).map(s => s.page),
      meta,
      targets
    )
    opts.runningHeads(pages, meta)
    remember(kept, flow, flow.items, flow.lanes)
    kept.sheets = sheets
    const end = performance.now()
    return {
      pages,
      els: pages,
      issues: sheets
        .filter(s => s.data.clipped)
        .map(s => ({ kind: 'clip', page: s.index, msg: 'קטע או ביאור גדולים מדי לעמוד' })),
      ledger: places.ledger,
      style: stage.style,
      stage: stage.el,
      partial: false,
      engine: 'lines',
      /** מצייר עמוד שעוד לא צויר; true – אם צויר עכשיו */
      draw: i => !!sheets[i]?.draw(),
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
  kept.last = { items, notes: lanes.map(l => l.notes), log: flow.log }
}

// שטח המדידה: עמוד לדוגמה, וכל המידות נלקחות בו, במקום שבו התוכן יצויר
function openStage(root, kept, meta, opts) {
  if (!kept.stage) {
    const g = opts.geometry(meta, 0)
    if (g.ch < 80 || g.cw < 100) throw Error('השוליים אינם משאירים די שטח בעמוד')
    const style = make('style'),
      model = pageFrame(meta, g, 0, '')
    style.textContent = docCSS(meta, '.pv')
    model.page.style.visibility = 'hidden'
    kept.stage = { style, el: make('div', 'flow-stage'), g, model, pair: null }
  }
  const { style, el, model } = kept.stage
  if (style.parentNode !== root || el.parentNode !== root) root.replaceChildren(style, el)
  el.replaceChildren(model.page)
  return kept.stage
}

// מודד את מה שלא נמדד בעימוד קודם
async function measureAll(items, lanes, { ctx, kept, stage, opts, pause }) {
  const { model, g } = stage,
    L = ctx.meta.layout,
    fresh = items.filter(x => !x.brk && !x.ready)
  await readImages([...fresh, ...lanes.flatMap(l => l.notes.filter(b => !b.ready && !l.side))])
  for (const b of new Set(fresh.map(x => x.band))) {
    let at = kept.measures.get(b)
    if (!at) {
      const box = b.cols > 1 ? columnsBox(b) : null
      at = { box, m: new Measure(box?.hosts[0] || model.body, (g.cw - (b.cols - 1) * b.gap) / b.cols, opts.typeset) }
      at.m.tallRow = g.ch / 2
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
  if (L.template === 'mb') stage.pair ||= pairModel(model, lanes, g.cw, L.body, opts)
  const { pair } = stage
  for (const lane of lanes) {
    if (!lane.notes.length) continue
    if (lane.side) {
      lane.notesAt ||= new SideNotes(ctx, lane, opts.geometry, model.page)
      lane.notesAt.begin(ctx)
      continue
    }
    if (!lane.m) {
      // בזוג – הטור הצר, כדי שמילה ארוכה ממנו תיחתך
      const width = lane.width || (g.cw - (lane.cols - 1) * COL_GAP) / lane.cols,
        others = [...model.notes.childNodes],
        host = laneModel(model, lane)
      lane.m = new Measure(host, width)
      // שורות של ביאורים נמדדות גם בזמן החלוקה לעמודים, ולכן המקומות של כל האזורים נשארים
      model.notes.replaceChildren(...others, host.parentElement)
    }
    await inBatches(
      lane.notes.filter(b => !b.ready),
      lane.m,
      pause
    )
    lane.stream = new Stream(lane.notes, lane.m)
    if (pair?.lanes[lane.index]) {
      const at = (width, cols) => ({ ...lane, cols, stream: new Stream(lane.notes, lane.m, width) })
      pair.lanes[lane.index] = { side: lane, half: at((g.cw - COL_GAP) / 2, 2), wide: at(g.cw, 1) }
    }
  }
}

async function paginate(items, lanes, { kept, stage, meta, opts, pause }) {
  const L = meta.layout,
    // בתבנית הרגילה הרווח שמעל הביאורים מתכווץ מעט כשזה מכניס עוד שורה, כמו במנוע הקודם
    gap = notesGap(L),
    least = L.body.laneBySection ? gap : gap - Math.min(4.5, gap * 0.4)
  const conf = {
    pair: stage.pair,
    height: stage.g.ch,
    gap: least,
    widows: Math.max(1, L.widows || 2),
    orphans: Math.max(1, L.orphans || 2),
    fill: L.fillPage !== false,
    full: opts.fullPages && L.fillPage !== false,
    spare: gap - least,
    align: opts.alignCols
  }
  const flow = new Flow(items, lanes, conf, kept.last && new Resume(kept.last, items, lanes))
  while (!flow.done) {
    flow.next()
    await pause()
  }
  if (!flow.log.length) flow.blank()
  return flow
}
const notesGap = L => (L.notesGap ?? 3) * MM

/** עמוד בחלונית: המסגרת נבנית מיד, והתוכן – כשצריך אותו */
class Sheet {
  constructor(data, index, { meta, opts, g, stage }) {
    Object.assign(this, { data, index, meta, opts, g, stage, drawn: !!data.blank, targets: null })
    this.frame = pageFrame(meta, opts.geometry(meta, index), index, opts.pageNumText(meta, index))
    this.page = this.frame.page
    // דף שער מצויר מיד: הגובה שלו נקבע לפי המידות בשטח המדידה, בלי ההקטנה של החלונית
    this.title = data.body.some(run => run.pieces?.some(p => p.block.node.type.name === 'title_page'))
    outlinePage(this.frame, data)
  }
  draw(targets = this.targets) {
    if (this.drawn) return false
    this.drawn = true
    const L = this.meta.layout
    fillPage(this.frame, this.data, this.g.ch, L.notesShort === 'body' ? notesGap(L) : null)
    if (targets) this.opts.writeRefs([this.page], this.meta, targets)
    this.opts.finishPage(this.page, this.index, this.stage.el)
    return true
  }
}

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
    gap = (body.pairGap ?? PAIR_GAP) * MM
  widths.forEach((w, i) => (lanes[i].width = (width - gap) * w))
  const titles = band([1, 1], 'flow-titles')
  for (const h of titles.hosts) h.textContent = 'א'
  model.notes.replaceChildren(titles.row)
  const title = model.notes.getBoundingClientRect().height
  const tops = {}
  for (const kind of ['flow-pair', 'flow-wide', 'flow-bottom flow-ncols'])
    tops[kind] = { first: topOf(model, [1], kind), after: topOf(model, [1], kind, null, true) }
  return {
    lanes: [{}, {}],
    widths,
    gap,
    titles: lanes.slice(0, 2).map(l => l.title),
    title,
    tops,
    expand: body.expand !== false,
    solo: opts.solo,
    align: opts.alignCols
  }
}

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
