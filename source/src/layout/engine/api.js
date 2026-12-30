// ממשק פשוט: layoutDocument ומקטעי פרקים
import { readyLayout, ensureSystemsAssigned, layoutKey } from '../../doc/model.js'
import { measure } from './measure.js'
import { paginate } from './paginate.js'
import { buildPages, pageLabel } from './pages.js'
import { computeLineStarts } from './lines.js'
import { applySection } from '../../doc/sections.js'
import { isBasicLayout, basicMeta } from '../../doc/basiclayout.js'

// ---------- ממשק פשוט ----------
export async function layoutDocument(doc, meta, measureRoot, pagesRoot, opts = {}) {
  // חיבור בפריסת הדפסה ב"עימוד בסיסי": הפריסה נבנית מנתוני פריסת ההדפסה (doc/basiclayout.js)
  if (isBasicLayout(meta)) meta = basicMeta(meta)
  if (meta.layout.body.engine !== 'classic') {
    const { adaptiveLayout } = await import('../adaptive.js')
    const segs = chapterSegments(doc, meta)
    const { PageFinish } = await import('../flow/pagefinish.js')
    if (segs.length < 2) {
      const r = await adaptiveLayout(doc, segs[0].meta, measureRoot, pagesRoot, {
        stale: opts.stale,
        progress: opts.progress,
        reuse: opts.reuse,
        until: opts.until,
        converge: opts.converge
      })
      markSectFirst(r.pages)
      PageFinish.runningHeads(r.pages, meta)
      return r
    }
    // תבנית שונה לפרק: כל פרק מתחיל בעמוד חדש ומעומד בתבנית שלו, ומספור העמודים ממשיך
    const start = performance.now(),
      all = [],
      issues = [],
      ledger = []
    let style = null
    for (const s of segs) {
      const tmp = document.createElement('div')
      const r = await adaptiveLayout(doc, s.meta, measureRoot, tmp, {
        range: [s.from, s.to],
        pageOffset: all.length,
        startParity: s.parity,
        stale: opts.stale,
        progress: n => opts.progress?.(all.length + n)
      })
      if (!style) style = tmp.querySelector(':scope > style')
      markSectFirst(r.pages) // עמוד ראשון של מקטע ("עמוד ראשון שונה")
      all.push(...r.pages)
      issues.push(...r.issues)
      ledger.push(...r.ledger)
    }
    const { fillRefPages } = await import('../refpages.js')
    fillRefPages(all, meta)
    PageFinish.runningHeads(all, meta)
    pagesRoot.replaceChildren(...(style ? [style] : []), ...all)
    return {
      pages: all,
      els: all,
      issues,
      timing: { measure: performance.now() - start, paginate: 0, build: 0 },
      ledger
    }
  }
  const t0 = performance.now()
  const M = await measure(doc, meta, measureRoot)
  const t1 = performance.now()
  const pages = paginate(meta, M)
  computeLineStarts(M, pages)
  const t2 = performance.now()
  // מספרי העמודים נכתבים לפני שהעמודים נחתכים מהזרם
  const { writeRefPages } = await import('../refpages.js')
  writeRefPages([M.body, ...M.streams.map(s => s.el)], meta, targetPages(M, pages))
  const els = buildPages(meta, M, pages, pagesRoot)
  if (meta.layout.page.hfZones) {
    const { PageFinish } = await import('../flow/pagefinish.js')
    PageFinish.zones(els, meta)
  }
  const t3 = performance.now()
  return { M, pages, els, timing: { measure: t1 - t0, paginate: t2 - t1, build: t3 - t2 }, issues: M.issues }
}

// מזהה → העמוד שבו הבלוק מתחיל
function targetPages(M, pages) {
  const top = M.body.getBoundingClientRect().top,
    out = new Map()
  for (const el of M.body.querySelectorAll('[data-bid],[data-nid]')) {
    const id = el.dataset.bid || el.dataset.nid,
      y = el.getBoundingClientRect().top - top,
      page = pages.findIndex(p => y >= p.y0 - 0.5 && y < p.y1 - 0.5)
    if (page >= 0 && !out.has(id)) out.set(id, page)
  }
  return out
}

// פרקים בתבנית משלהם: כותרת עם המאפיין tpl פותחת קטע חדש. 'doc' חוזר לתבנית החיבור.
export function segmentMeta(meta, tpl) {
  if (!tpl || tpl === 'doc' || tpl === layoutKey(meta.layout)) return meta
  const m = JSON.parse(JSON.stringify(meta))
  const saved = meta.layouts && meta.layouts[tpl]
  // תבנית אישית שלא נשמרה בחיבור – אין ממה לבנות; נשארים בתבנית החיבור
  if (!saved && tpl.startsWith('u:')) return meta
  m.layout = saved ? JSON.parse(JSON.stringify(saved)) : readyLayout(tpl, meta.systems)
  m.layout.page = JSON.parse(JSON.stringify(meta.layout.page))
  m.layout.body.engine = meta.layout.body.engine
  ensureSystemsAssigned(m)
  return m
}
export function chapterSegments(doc, meta) {
  // גם מעבר מקטע (לא רציף) פותח קטע; מקטע רציף מטופל בתוך העימוד (layout/flow/records.js): התבנית ממשיכה מהקטע הקודם, והטורים/השוליים לפי המקטע (doc/sections.js)
  const segs = [{ from: 0, tpl: null, sect: null }]
  doc.forEach((n, pos, i) => {
    const t = n.type.name
    if (t === 'heading' && n.attrs.tpl) {
      if (i > 0) segs.push({ from: i, tpl: n.attrs.tpl, sect: segs.at(-1).sect })
      else segs[0].tpl = n.attrs.tpl
    } else if (t === 'section_break' && n.attrs.start !== 'continuous') {
      if (i > 0) segs.push({ from: i, tpl: segs.at(-1).tpl, sect: n.attrs })
      else segs[0].sect = n.attrs
    }
  })
  return segs.map((s, k) => ({
    ...s,
    to: k + 1 < segs.length ? segs[k + 1].from : doc.childCount,
    meta: applySection(segmentMeta(meta, s.tpl), s.sect),
    parity: s.sect && (s.sect.start === 'odd' || s.sect.start === 'even') ? s.sect.start : null
  }))
}

// העמוד הראשון של מקטע = הראשון שאינו עמוד ריק (מקטע שמתחיל בעמוד אי־זוגי/זוגי מקבל לפעמים עמוד ריק לפניו)
function markSectFirst(pages) {
  const fp = pages.find(p => !p.classList.contains('blank-page'))
  if (fp) fp.dataset.sectFirst = '1'
}
