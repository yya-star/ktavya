// עימוד מסתגל: המסמך הופך לרשומות זרימה (flow/records.js), והן נשפכות לעמודים (flow/pageflow.js)
// לפי אחת משתי אסטרטגיות: "גוף למעלה, ביאורים למטה" (flow/footlayout.js) או לפי קבוצות (flow/grouplayout.js).
// כל קטע מחזיק טווח חצי־פתוח בצומת המקור, ובסוף נבדק שכל הטווחים מכוסים ברצף בלי פערים.
import { sideConf, hasSideVariants, restyleSide } from '../doc/notelook.js'
import { computeNumbering } from '../editor/plugins.js'
import { measureCSS, shownCSS } from './pagecss.js'
import { makeSerializer } from './layout.js'
import { elem, Stream, cutOpts } from './flow/stream.js'
import { FootLanes } from './flow/footlanes.js'
import { fillOpts } from './flow/pagefill.js'
import { userPrefs } from '../ctx/prefs.js'
import { FlowRecords } from './flow/records.js'
import { PageFlow } from './flow/pageflow.js'
import { FootLayout } from './flow/footlayout.js'
import { GroupLayout } from './flow/grouplayout.js'
import { BandLayout } from './flow/bandlayout.js'
import { PageFinish } from './flow/pagefinish.js'
import { tocEntries as entriesOf } from '../doc/tocentries.js'
import { ImageFigure } from '../editor/figure.js'
import { justifyPages } from './justify.js'
import { fillRefPages } from './refpages.js'
import { collectIndex } from '../doc/indexdata.js'
import { borderJoins } from '../doc/borderjoin.js'
import { flowMeta } from '../doc/pagedecor.js'
import { noteGaps } from '../doc/notecolgap.js'
import { isPicture } from '../doc/inlinepicture.js'

const hasNode = (doc, name) => {
  let f = false
  doc.forEach(n => {
    if (n.type.name === name) f = true
  })
  return f
}

let fontsReady = false
export async function adaptiveLayout(doc, meta, measureRoot, pagesRoot, opts = {}) {
  const checkCurrent = () => {
    if (opts.stale?.()) throw Object.assign(Error('החיבור השתנה במהלך העימוד'), { stale: true })
  }
  checkCurrent()
  const pageOff = opts.pageOffset || 0,
    range = opts.range || [0, Infinity]
  const start = performance.now(),
    L = meta.layout,
    template = L.template
  const profile = meta.profiles.find(x => x.id === meta.profile) || {}
  const sections = L.sections.map(s => ({ ...s, position: profile.hide?.includes(s.id) ? 'hidden' : s.position }))
  const sectionFor = new Map(sections.flatMap(s => s.systems.map(id => [id, s])))
  const sys = id => meta.systems.find(s => s.id === id) || {}
  const num = computeNumbering(doc, meta),
    tocEntries = entriesOf(doc, meta, num)
  const ser = makeSerializer({
    meta,
    num,
    headings: [],
    tocEntries,
    ixData: hasNode(doc, 'index_block') ? collectIndex(doc, meta) : [],
    joins: borderJoins(doc, meta),
    secOf: id => sectionFor.get(id),
    sys
  })
  const issues = []

  // ביאורים ברצף – בביאורים שבתחתית העמוד (משנה ברורה, רגיל); בדף גמרא ובשולחן ערוך הפירושים בצדדים נשארים כמו שהם
  FlowRecords.runIn = userPrefs.prefs?.notesRunIn !== 'off' && (template === 'mb' || template === 'regular')
  FlowRecords.justifyCut = userPrefs.prefs?.bookColAlign !== false
  cutOpts.long = FootLayout.longChains = longParts()
  const records = new FlowRecords({ doc, meta, num, ser, sys, sectionFor, template })
  const groups = records.groups(range)
  // מקטע שמתחיל בעמוד אי־זוגי/זוגי – עמוד ריק לפניו אם צריך (FootLayout/GroupLayout מטפלים ב־parity)
  if (opts.startParity && pageOff > 0) groups.unshift({ break: true, parity: opts.startParity })

  const style = elem('style', '')
  const stage = elem('div', 'flow-stage')
  style.textContent = measureCSS(meta, stage)
  measureRoot.replaceChildren(style, stage)
  await loadImages(doc)
  await document.fonts.ready
  // כל הגופנים נטענים לפני המדידה הראשונה. קודם גופן שעוד לא שימש (למשל רש״י בפירושי הצד)
  // נמדד בגופן חלופי, ואחרי שנטען הטקסט בעמוד זז מהמקום שנמדד
  if (!fontsReady) {
    await Promise.all([...document.fonts].map(f => (f.status === 'unloaded' ? f.load().catch(() => {}) : null)))
    fontsReady = true
  }

  checkCurrent()
  const cols = template === 'regular' ? Math.max(1, Math.min(6, L.body.columns || 1)) : 1
  // הביאורים בתחתית העמוד בכל התבניות; "אחרי כל פסקה" (notesPlace='group') משאיר את העימוד הישן לפי קבוצות
  const byGroup = L.body.notesPlace === 'group' && template !== 'mb' && !(template === 'regular' && cols === 1)
  Stream.widows = Math.max(1, L.widows || 2)
  FootLanes.solo = soloNotes()
  setFill(L)
  const flow = new PageFlow({ meta, stage, pageOff, lanes: byGroup ? cols : 1 })
  flow.noteGap = noteGaps(doc, meta, { from: range[0], to: range[1] })
  let partial = false,
    converged = null
  const resume = byGroup ? null : Reuse.plan(opts.reuse, doc, meta, groups, pageOff, range, tocEntries)
  // התכנסות – רק במשנה ברורה וברגיל (גם העימוד הבסיסי); בדף גמרא ובשולחן ערוך יש מצב נוסף בפסים שבצדדים
  const numSig = JSON.stringify([[...num.labels], [...num.heads], [...num.paras]])
  const converge =
    opts.converge && !byGroup && (template === 'mb' || template === 'regular')
      ? Reuse.converge(opts.reuse, doc, meta, groups, pageOff, range, tocEntries, numSig)
      : null
  if (!resume) flow.newColumn()
  const cache = new Map(),
    widows = Stream.widows
  Stream.cache = cache
  // הפסקה קצרה לדפדפן: מחזירים אחריה את מצב המדידה של העימוד הזה, ובודקים שהחיבור לא השתנה
  const yieldTo = opts.stale
    ? async () => {
        opts.progress?.(flow.pages.length)
        await new Promise(r => setTimeout(r, 0))
        checkCurrent()
        Stream.cache = cache
        Stream.widows = widows
        FootLanes.solo = soloNotes()
        setFill(L)
      }
    : null
  try {
    if (byGroup) {
      new GroupLayout(flow, groups, { L, sections, template }).run()
      flow.attachAll()
    } else {
      const eng =
        template === 'mb' || template === 'regular'
          ? new FootLayout(flow, groups, { L, sections, issues, cols, yieldTo, resume, until: opts.until, converge })
          : new BandLayout(flow, groups, { L, sections, issues, template, yieldTo, resume, until: opts.until })
      if (opts.metrics && eng instanceof FootLayout) eng.metrics = Object.assign(opts.metrics, { cuts: 0, lanes: {} })
      await eng.run()
      checkCurrent()
      if (opts.metrics) opts.metrics.cacheEntries = cache.size
      partial = !!eng.partial
      converged = eng.converged ?? null
      flow.attachAll()
      Reuse.keep(opts.reuse, { doc, meta, groups, pageOff, range, tocEntries, eng, flow, issues, numSig })
    }
  } finally {
    Stream.cache = null
  }

  if (!partial) checkCoverage(flow.ledger, records.expected)
  const pages = flow.pages
  // כותרות צד – עיצוב לעמודים זוגיים/אי־זוגיים (ומראה) וכותרת עם עיצוב ידני
  if (hasSideVariants(meta)) {
    const info = new Map()
    doc.descendants(n => {
      if (n.type.name === 'note') info.set(n.attrs.id, n.attrs)
    })
    pages.forEach((pg, i) => {
      const parity = (pageOff + i + 1) % 2 === 1 ? 'odd' : 'even'
      for (const e of pg.querySelectorAll('.flow-margin .side-note[data-nid]')) {
        const a = info.get(e.dataset.nid) || {}
        restyleSide(e, sideConf(meta, { parity, look: a.look, sys: sys(a.sys) }), sys(a.sys).color || '#555')
      }
    })
  }
  fillRefPages(pages, meta, pageOff)
  PageFinish.titlePages(pages)
  PageFinish.mirrorIndents(pages, pageOff) // הזחות מראה
  // סולם יישור (כשנבחר) – ריווח אותיות עדין בשורות שהרווחים בהן רחבים מדי. לא משנה שבירת שורות
  if (L.justLadder) justifyPages(pages, { max: L.justLadderMax })
  const shown = elem('style', '')
  shown.textContent = shownCSS(meta)
  pagesRoot.replaceChildren(shown, ...pages)
  const t = performance.now()
  return {
    pages,
    els: pages,
    issues,
    timing: { measure: t - start, paginate: 0, build: 0, reused: resume ? resume.pages.length : 0, converged },
    ledger: flow.ledger,
    partial
  }
}

// כל התמונות חייבות להיות מוטמעות ולהיטען לפני המדידה
export async function loadImages(doc) {
  const images = new Set()
  doc.descendants(node => {
    if (isPicture(node)) images.add(node.attrs.src)
  })
  await Promise.all(
    [...images].map(async src => {
      if (!src || !src.startsWith('data:image/')) throw Error('להפקה מקומית, יש להוסיף את התמונה מקובץ במחשב')
      const img = new Image()
      img.src = src
      try {
        await img.decode()
      } catch {
        throw Error('תמונה בחיבור אינה ניתנת לטעינה. בדקו את קובץ התמונה לפני ההפקה')
      }
      ImageFigure.sizes.set(src, [img.naturalWidth, img.naturalHeight])
    })
  )
}

// כל יחידה צוירה ברצף מלא, בלי פער ובלי חפיפה
function checkCoverage(ledger, expected) {
  const ends = new Map()
  for (const [id, from, to] of ledger) {
    if ((ends.get(id) || 0) !== from || to <= from)
      throw Object.assign(Error('פער ברצף הקטעים בעימוד'), { detail: [id, ends.get(id) || 0, from, to] })
    ends.set(id, to)
  }
  for (const [id, to] of expected) if (ends.get(id) !== to) throw Error('יחידה חסרה בעימוד')
}

// עימוד חוזר בזמן הכתיבה. reuse הוא אובייקט שחלונית העמודים שומרת בין עימוד לעימוד.
// אם ההגדרות זהות והבלוקים שבראש החיבור לא השתנו (ProseMirror שומר את אותם צמתים), העמודים
// שתלויים רק בבלוקים שלפני השינוי משוכפלים מהעימוד הקודם, והעימוד ממשיך מהמצב שנשמר בתחילת העמוד הבא.
// מדור יחיד בעמוד (FootLanes.solo) – הגדרה ב"למפתחים"
const soloNotes = () => (userPrefs.prefs?.soloNotes === 'wide' ? 'wide' : 'cols')
const longParts = () => userPrefs.prefs?.longParts !== 'off'
const setFill = L =>
  Object.assign(fillOpts, {
    fill: userPrefs.prefs?.bookFill !== 'off' && L.fillPage !== false,
    pair: userPrefs.prefs?.bookPair !== 'off',
    below: userPrefs.prefs?.noteGaps !== 'off',
    sides: userPrefs.prefs?.bookSides !== 'off',
    short: L.notesShort || 'page'
  })

const Reuse = {
  sig(meta, pageOff, range, tocEntries, doc) {
    const toc = hasNode(doc, 'toc'),
      ix = hasNode(doc, 'index_block')
    return JSON.stringify([
      flowMeta(meta),
      [2, 3].map(noteGaps(doc, meta, { from: range[0], to: range[1] })),
      pageOff,
      range,
      toc ? tocEntries : 0,
      ix ? collectIndex(doc, meta) : 0,
      soloNotes(),
      longParts(),
      fillOpts.fill,
      fillOpts.pair,
      fillOpts.below,
      fillOpts.sides,
      userPrefs.prefs?.colFinish,
      FlowRecords.runIn,
      FlowRecords.justifyCut
    ])
  },
  plan(reuse, doc, meta, groups, pageOff, range, tocEntries) {
    const prev = reuse?.last
    if (!prev || prev.sig !== Reuse.sig(meta, pageOff, range, tocEntries, doc)) return null
    const n = Math.min(doc.childCount, prev.kids.length)
    let i0 = 0
    while (i0 < n && doc.child(i0) === prev.kids[i0]) i0++
    if (i0 === doc.childCount && i0 === prev.kids.length) i0 = Infinity
    // הקבוצה הראשונה שהשתנתה
    let c = groups.findIndex(g => g.bi != null && g.bi >= i0)
    if (c < 0) c = i0 === Infinity ? Infinity : groups.length
    if (c !== Infinity && c > prev.groups) c = prev.groups
    let p = 0
    while (p < prev.log.length && prev.log[p].dep < c) p++
    p = Math.min(p, prev.log.length - 1)
    if (p < 1) return null
    const s = prev.log[p].snap
    return {
      snap: s,
      pages: prev.pages.slice(0, p).map(x => {
        const c = x.cloneNode(true)
        c.querySelectorAll('.page-num-tag').forEach(t => t.remove())
        return c
      }),
      ledger: prev.ledger.slice(0, s.ledger),
      issues: prev.issues.slice(0, s.issues),
      log: prev.log.slice(0, p)
    }
  },
  // התכנסות: אותו חיבור במבנה (אותו מספר בלוקים, קבוצות ומספור), והקבוצה האחרונה שהשתנתה
  converge(reuse, doc, meta, groups, pageOff, range, tocEntries, numSig) {
    const prev = reuse?.last
    if (!prev || prev.sig !== Reuse.sig(meta, pageOff, range, tocEntries, doc)) return null
    if (prev.numSig !== numSig || prev.kids.length !== doc.childCount || prev.groups !== groups.length) return null
    let a = 0,
      b = doc.childCount - 1
    while (a <= b && doc.child(a) === prev.kids[a]) a++
    while (b >= a && doc.child(b) === prev.kids[b]) b--
    if (a > b) return null
    let lastG = -1
    groups.forEach((g, gi) => {
      if (g.bi != null && g.bi <= b) lastG = gi
    })
    return {
      log: prev.log,
      pages: prev.pages,
      ledger: prev.ledger,
      issues: prev.issues,
      items: prev.items,
      lanes: prev.lanes,
      partial: prev.partial,
      lastG
    }
  },
  keep(reuse, { doc, meta, groups, pageOff, range, tocEntries, eng, flow, issues, numSig }) {
    if (!reuse) return
    const kids = []
    doc.forEach(k => kids.push(k))
    reuse.last = {
      sig: Reuse.sig(meta, pageOff, range, tocEntries, doc),
      kids,
      groups: groups.length,
      log: eng.pageLog,
      pages: [...flow.pages],
      ledger: [...flow.ledger],
      issues: [...issues],
      numSig,
      partial: !!eng.partial,
      items: eng.items?.length,
      lanes: eng.laneRecs ? Object.fromEntries(Object.entries(eng.laneRecs).map(([k, v]) => [k, v.length])) : null
    }
  }
}
