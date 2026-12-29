// שפיכת טקסט של סיפור לשרשרת מסגרות (וטורים בתוך מסגרת), עם עטיפה סביב אובייקטים.
// משתמש באותו מנוע זרימה של העימוד התורני (FlowRecords + Stream): פסקה נחתכת בין שורות,
// והמשכה עובר למסגרת הבאה גם אם רוחבה שונה.
import { computeNumbering } from '../editor/plugins.js'
import { makeSerializer } from '../layout/layout.js'
import { FlowRecords } from '../layout/flow/records.js'
import { Stream, elem } from '../layout/flow/stream.js'

const NOTE_SEC = {
  id: 'ly-notes',
  position: 'bottom',
  font: 'Frank Ruhl Libre',
  fontSize: 9,
  lh: 1.35,
  lead: 'none',
  leadN: 0
}

// רשומות הזרימה של סיפור: הגוף, ואחריו הביאורים שבו (ביאורי סוף של הסיפור)
export function storyRecords(sdoc, meta) {
  const num = computeNumbering(sdoc, meta)
  const sys = id => meta.systems.find(s => s.id === id) || {}
  const ser = makeSerializer({ meta, num, headings: [], tocEntries: [], secOf: () => NOTE_SEC, sys })
  const fr = new FlowRecords({ doc: sdoc, meta, num, ser, sys, sectionFor: new Map(), template: 'regular' })
  const recs = []
  sdoc.forEach((n, offset) => recs.push(fr.record(n, null, offset)))
  const notes = []
  sdoc.descendants(n => {
    if (n.type.name === 'note') notes.push(n)
  })
  if (notes.length) {
    recs.push({
      key: 'ly-sep',
      ends: [0, 1],
      note: false,
      attrs: {},
      render: () => elem('div', 'flow-piece ly-notes-sep')
    })
    for (const n of notes) recs.push(fr.record(n, NOTE_SEC))
  }
  return recs
}

// אזורים שהטקסט עוקף בתוך מאגר (קואורדינטות מקומיות): {top, h, side:'left'|'right'|'full', w}
export function addExclusions(host, list) {
  for (const side of ['right', 'left']) {
    const items = list
      .filter(x => (side === 'right' ? x.side !== 'left' : x.side === 'left'))
      .sort((a, b) => a.top - b.top)
    const merged = []
    for (const x of items) {
      const last = merged.at(-1),
        full = x.side === 'full'
      if (last && x.top <= last.top + last.h) {
        const end = Math.max(last.top + last.h, x.top + x.h)
        last.h = end - last.top
        last.w = Math.max(last.w, x.w)
        last.full = last.full || full
      } else merged.push({ top: x.top, h: x.h, w: x.w, full })
    }
    let y = 0
    for (const x of merged) {
      const top = Math.max(0, x.top)
      if (top - y > 0.5) {
        const sp = elem('div', 'ly-ex ly-ex-sp')
        Object.assign(sp.style, { float: side, clear: side, width: '0px', height: top - y + 'px' })
        host.append(sp)
      }
      const b = elem('div', 'ly-ex')
      Object.assign(b.style, {
        float: side,
        clear: side,
        width: x.full ? '100%' : Math.max(0, x.w) + 'px',
        height: Math.max(0, x.top + x.h - Math.max(y, top)) + 'px'
      })
      host.append(b)
      y = x.top + x.h
    }
  }
}

// hosts: [{el, h}] מחוברים למסך. מחזיר true אם נשאר טקסט שלא נכנס (גלישה)
export function pourStory(recs, hosts) {
  const s = new Stream(recs),
    ledger = []
  const saveCache = Stream.cache
  Stream.cache = null
  try {
    for (const h of hosts) {
      if (!s.pending) break
      s.consume(h.el, h.h, ledger)
    }
  } finally {
    Stream.cache = saveCache
  }
  return s.pending
}
