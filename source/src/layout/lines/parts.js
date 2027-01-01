// @ts-check
// חיבור שיש בו מקטעים עם דף משלהם: לרוחב, במידה אחרת או בשוליים אחרים. המנוע מודד כל פסקה ברוחב אחד, ולכן כל רצף של
// עמודים מאותו דף מעומד לחוד, בתוך אותו חיבור: המספור, ההפניות ותוכן העניינים נקבעים לפי כולו. מספרי העמודים ידועים רק
// אחרי שכל הקטעים עומדו, ואם הם משנים את הרוחב של הפניה – מעמדים שוב
import { computeNumbering } from '../../editor/plugins.js'
import { PAGES_FIELD } from '../../doc/pagefield.js'
import { pageMarks, pageNumbers } from '../../doc/pagenumbers.js'
import { applySection, opensSection, ownPage } from '../../doc/sections.js'
import { noteGaps, notesInCols } from '../../doc/notecolgap.js'
import { pageTotal } from '../refpages.js'
import { layoutLines } from './api.js'
import { make } from './content.js'

const TURNS = 3

/** הרווח בין טורי ההערות בכל מקטע שמתחיל בעמוד חדש: [הבלוק הראשון, הרווחים]
 * @param {import('prosemirror-model').Node} doc @param {any} meta @returns {Map<number, string>} */
function sectionGaps(doc, meta) {
  const starts = doc.children.flatMap((n, i) => (!i || opensSection(n) ? [i] : []))
  if (starts.length < 2 || !notesInCols(meta.layout)) return new Map()
  const counts = new Set(
    meta.layout.sections.filter(s => s.position === 'bottom').map(s => Math.min(3, +s.columns || 1))
  )
  return new Map(
    starts.map((from, k) => [from, [...counts].map(noteGaps(doc, meta, { from, to: starts[k + 1] })).join()])
  )
}

/** יש בחיבור דף מסוג נוסף, או מקטעים שהרווח בין טורי ההערות שלהם שונה
 * @param {import('prosemirror-model').Node} doc @param {any} meta */
export const hasParts = (doc, meta) =>
  doc.children.some(n => n.type.name === 'section_break' && ownPage(n.attrs)) ||
  new Set(sectionGaps(doc, meta).values()).size > 1

const PAGE = /** @type {const} */ (['w', 'h', 'top', 'bottom', 'inner', 'outer'])
/** הקטעים: מאיזה בלוק ועד איזה, ההגדרות שלהם, ואם הם מתחילים בעמוד זוגי או אי־זוגי
 * @param {import('prosemirror-model').Node} doc @param {any} meta */
function split(doc, meta) {
  /** @type {{ from: number, to: number, meta: any, key: string, parity: string | null }[]} */
  const out = [],
    gaps = sectionGaps(doc, meta)
  const keyOf = (m, i) => PAGE.map(k => m.layout.page[k]).join() + '|' + (gaps.get(i) ?? '')
  doc.children.forEach((n, i) => {
    const opens = n.type.name === 'section_break' && n.attrs.start !== 'continuous'
    if (i && !opens) return
    const attrs = opens ? Object.fromEntries(PAGE.map(k => [k, n.attrs[k]])) : {},
      m = opens ? applySection(meta, { start: 'page', ...attrs }) : meta,
      key = keyOf(m, i),
      parity = opens && i && /^(odd|even)$/.test(n.attrs.start) ? n.attrs.start : null
    if (out.at(-1)?.key !== key) out.push({ from: i, to: doc.childCount, meta: m, key, parity })
  })
  out.forEach((p, k) => (p.to = out[k + 1]?.from ?? p.to))
  return out
}

/** כמו layoutLines, לחיבור שהדפים שלו לא אחידים
 * @param {import('prosemirror-model').Node} doc @param {any} meta @param {HTMLElement} root @param {any} opts
 * @returns {Promise<any>} */
export async function layoutParts(doc, meta, root, opts) {
  const reuse = opts.reuse || {},
    parts = split(doc, meta),
    /** @type {{ root: HTMLElement, reuse: any }[]} */
    kept = (reuse.parts ||= [])
  while (kept.length < parts.length) kept.push({ root: make('div', ''), reuse: {} })
  kept.length = parts.length
  root.replaceChildren(...kept.map(k => k.root))
  const { heads } = computeNumbering(doc, meta)
  let done,
    /** @type {any} */ refs = null
  for (let turn = 1; ; turn++) {
    /** @type {any[]} */
    const results = []
    let offset = 0
    for (const [k, { from, to, meta: own, parity }] of parts.entries()) {
      const r = await layoutLines(doc, own, kept[k].root, {
        ...opts,
        reuse: kept[k].reuse,
        part: { from, to, offset, parity: offset ? parity : null },
        progress: n => opts.progress?.(offset + n)
      })
      results.push({ r, offset })
      offset += r.pages.length
    }
    done = join(results)
    refs = numbersOf(doc, meta, done, heads, opts)
    if (turn === TURNS || !results.some(({ r }, k) => fresh(kept[k].reuse.lines, r.wanted, refs.shown))) break
  }
  for (const { r } of done.results) r.setRefs(refs)
  opts.writeRefs(
    done.pages.filter((_, i) => done.drawn(i)),
    meta,
    refs.targets,
    refs.numbers,
    refs.total
  )
  opts.runningHeads(done.pages, meta, refs.numbers)
  return done
}

/** מעדכן את מה שההפניות של קטע מציגות; true – משהו השתנה מאז המדידה */
function fresh(lines, wanted, shown) {
  const next = new Map([...wanted].map(to => [to, shown(to)])),
    changed = [...next].some(([to, text]) => lines.refs.get(to) !== text)
  lines.refs = next
  return changed
}

/** מספרי העמודים של החיבור כולו: איפה כל יעד, ומה מציגה כל הפניה */
function numbersOf(doc, meta, done, heads, opts) {
  const ids = new Set([...pageMarks(doc, meta), ...done.results.flatMap(({ r }) => [...r.wanted])])
  doc.descendants(n => {
    if (n.attrs.id) ids.add(n.attrs.id)
    return !n.isTextblock
  })
  const targets = new Map(),
    total = done.pages.length
  for (const { r, offset } of done.results)
    for (const [id, page] of r.find(ids)) if (!targets.has(id)) targets.set(id, offset + page)
  const numbers = pageNumbers(doc, meta, { pageOf: targets, heads, count: total }),
    label = i => (numbers ? numbers.label(i) : opts.pageLabel(meta, i))
  const shown = to => (to === PAGES_FIELD ? pageTotal(meta, total) : targets.has(to) ? label(targets.get(to)) : '?')
  return { targets, numbers, total, shown }
}

/** תוצאה אחת מכל הקטעים, באותה צורה של layoutLines @param {{ r: any, offset: number }[]} results @returns {any} */
function join(results) {
  const all = results.flatMap(({ r }) => r.pages),
    // הקטע שהעמוד i בתוכו, והמקום שלו שם
    at = (i, use) => {
      const [hit] = results.filter(x => x.offset <= i).slice(-1)
      return hit ? use(hit.r, i - hit.offset) : undefined
    },
    sum = key => results.reduce((n, { r }) => n + (r.timing[key] || 0), 0)
  return {
    results,
    pages: all,
    els: all,
    issues: results.flatMap(({ r }) => r.issues),
    ledger: results.flatMap(({ r }) => r.ledger),
    style: results[0].r.style,
    stage: results[0].r.stage,
    partial: false,
    startOf: i => at(i, (r, k) => r.startOf(k)),
    engine: 'lines',
    draw: i => !!at(i, (r, k) => r.draw(k)),
    drawn: i => !!at(i, (r, k) => r.drawn(k)),
    dataOf: i => at(i, (r, k) => r.dataOf(k)),
    pageOf: (id, off = 0) => {
      for (const { r, offset } of results) {
        const page = r.pageOf(id, off)
        if (page != null) return offset + page
      }
      return null
    },
    timing: {
      ...{ measure: sum('measure'), paginate: sum('paginate'), build: sum('build'), reused: sum('reused') },
      converged: null
    }
  }
}
