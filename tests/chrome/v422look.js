// מה המשתמש רואה בעמוד (docs/layout-look.md), בכל מנוע. הבדיקה לא מכירה את המבנה הפנימי של המנוע: היא קוראת מהעמודים רק איפה
// עומדת כל מילה, ומשווה למה שההגדרות של החיבור אומרות. מנוע חדש נוסף ל־ENGINES, ואם העמודים שלו אינם DOM – גם ל־wordsOf
const { app } = await import('ky/src/ctx.js')
const { layoutDocument } = await import('ky/src/layout/layout.js')
const { newDocMeta, switchTemplate } = await import('ky/src/doc/model.js')
const { schema: S } = await import('ky/src/doc/schema.js')
const { pageNumText } = await import('ky/src/doc/pagenumbers.js')
const MM = 96 / 25.4

// ---- המסמך: כל מילה שונה, והאות הראשונה אומרת למי היא שייכת ----
const KIND = { body: 'ג', heading: 'ק', s1: 'פ', s2: 'ר', s3: 'צ', s4: 'מ', s6: 'כ' },
  OWNER = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v, k])),
  DIGITS = 'אבגדהוזחטי'
const makeDoc = (paras, only) => {
  let seed = 11,
    ids = 0
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    count = {},
    last = new Set(), // המילה האחרונה של כל פסקה
    notes = [] // [המילה הראשונה של ההערה, המילה שלפני הציון]
  let recent = ''
  const word = kind => {
    const n = (count[kind] = (count[kind] ?? -1) + 1)
    const w = KIND[kind] + [1000, 100, 10, 1].map(p => DIGITS[Math.floor(n / p) % 10]).join('') + 'ו'.repeat(rnd() * 5)
    return (recent = w)
  }
  const words = (kind, n) => Array.from({ length: Math.ceil(n) }, () => word(kind)).join(' ')
  const note = (sys, n) => {
    const from = recent,
      text = words(sys, n)
    notes.push([text.split(' ')[0], from])
    return S.nodes.note.create({ id: 'n' + ++ids, sys }, S.text(text))
  }
  const parts = []
  for (let i = 0; i < paras; i++) {
    if (i % 9 === 0) parts.push(S.nodes.heading.create({ id: 'h' + ++ids, level: 2 }, S.text(words('heading', 3))))
    const inside = []
    for (let k = 0; k < 2 + (i % 3); k++) {
      inside.push(S.text(words('body', 12 + rnd() * 30)))
      for (const [sys, chance, size] of [
        ['s1', 0.8, 45],
        ['s2', 0.6, 30],
        ['s3', 0.4, 14],
        ['s4', 0.2, 9],
        ['s6', 0.15, 2]
      ])
        if (rnd() < chance && only.includes(sys)) {
          // מכאן נמדד הציון: המילה שלפניו בגוף
          const mark = inside
            .findLast(x => x.isText)
            .text.trim()
            .split(' ')
            .at(-1)
          recent = mark
          inside.push(note(sys, 3 + rnd() * size))
        }
      inside.push(S.text(' '))
    }
    inside.push(S.text(words('body', 4 + rnd() * 9)))
    last.add(recent)
    parts.push(S.nodes.paragraph.create({ id: 'p' + ++ids }, inside))
  }
  return { doc: S.nodes.doc.create(null, parts), count, last, notes }
}

// ---- מה רואים: כל מילה ומקומה בעמוד, במילימטרים ----
const wordsOf = page => {
  const at = page.getBoundingClientRect(),
    out = [],
    walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT)
  for (let t = walk.nextNode(); t; t = walk.nextNode())
    for (const m of t.data.matchAll(/\S+/g)) {
      const r = document.createRange()
      r.setStart(t, m.index)
      r.setEnd(t, m.index + m[0].length)
      const b = r.getBoundingClientRect()
      if (!b.width || !b.height || getComputedStyle(t.parentElement).visibility === 'hidden') continue
      const text = m[0].replace(/[^א-ת]/g, ''),
        mine = /^[גקפרצמכ][א-י]{4}ו*$/.test(text)
      out.push({
        text: mine ? text : m[0],
        kind: mine ? OWNER[text[0]] : '',
        left: (b.left - at.left) / MM,
        right: (b.right - at.left) / MM,
        top: (b.top - at.top) / MM,
        bottom: (b.bottom - at.top) / MM
      })
    }
  return { w: at.width / MM, h: at.height / MM, words: out }
}

// ---- עזר ----
const near = (a, b, by) => Math.abs(a - b) <= by
const mid = w => (w.top + w.bottom) / 2
const min = (list, f) => list.reduce((a, x) => Math.min(a, f(x)), Infinity)
const max = (list, f) => list.reduce((a, x) => Math.max(a, f(x)), -Infinity)
/** שורות: מילים באותו גובה, בלי רווח גדול ביניהן */
const linesOf = (words, gap = 3.2) => {
  const rows = []
  for (const w of [...words].sort((a, b) => mid(a) - mid(b))) {
    const row = rows.findLast(r => near(mid(r[0]), mid(w), (w.bottom - w.top) * 0.3))
    if (row) row.push(w)
    else rows.push([w])
  }
  return rows.flatMap(row => {
    const out = []
    for (const w of row.sort((a, b) => b.right - a.right))
      if (out.length && out.at(-1).left - w.right < gap) {
        const l = out.at(-1)
        l.words.push(w)
        l.left = Math.min(l.left, w.left)
      } else out.push({ words: [w], left: w.left, right: w.right, top: w.top, bottom: w.bottom })
    return out
  })
}
const most = (list, ok, part = 0.9) => !list.length || list.filter(ok).length >= list.length * part

/** ציון או מספר שבקצה השורה הוא חלק ממנה */
const withMarks = (line, marks) => {
  const l = { ...line },
    row = marks.filter(w => near(mid(w), mid(line), 2.5))
  for (let found = true; found;) {
    found = false
    for (const w of row) {
      if (w.right > l.right && w.left < l.right + 2) [l.right, found] = [w.right, true]
      if (w.left < l.left && w.right > l.left - 2) [l.left, found] = [w.left, true]
    }
  }
  return l
}

/** משווה את העמודים להגדרות. מחזיר את מה שלא כמו שצריך: { שם הכלל: פירוט } */
function check(meta, { doc, count, last, notes }, pages) {
  const L = meta.layout,
    P = L.page,
    B = L.body,
    bad = {},
    seen = new Map()
  const fail = (rule, what) => (bad[rule] ??= what)
  const place = Object.fromEntries(L.sections.flatMap(s => s.systems.map(id => [id, s])))
  const spot = k => place[k]?.position
  const facing = w => L.template === 'parallel' && w.kind === 's1',
    isBottom = w => spot(w.kind) === 'bottom' && !facing(w),
    beside = ['inner', 'outer'],
    columns = L.template === 'regular' ? B.columns || 1 : 1,
    // רווח גדול מזה הוא בין טורים ולא בין מילים
    apart = columns > 1 ? (B.colGap || 4) - 0.5 : 200

  // הכול מופיע, פעם אחת, ולפי הסדר
  for (const p of pages) for (const w of p.words) if (w.bottom < P.top) w.kind = '' // כותרת רצה
  pages.forEach((p, i) => {
    for (const w of p.words) if (w.kind) seen.set(w.text, [...(seen.get(w.text) || []), i])
  })
  for (const [kind, n] of Object.entries(count)) {
    const all = [...seen]
      .filter(([t]) => OWNER[t[0]] === kind)
      .sort(([a], [b]) => (a.slice(1, 5) < b.slice(1, 5) ? -1 : 1))
    if (all.length !== n + 1) fail('הכול מופיע', kind + ': ' + all.length + ' מתוך ' + (n + 1))
    // שומר דף: המילה הראשונה של העמוד הבא
    const again = (B.catchword && kind === 'body') || place[kind]?.catchword
    if (all.some(([, at]) => at.length > (again ? 2 : 1) || at.at(-1) - at[0] > 1)) fail('פעם אחת', kind)
    if (all.some(([, at], k) => k && at.at(-1) < all[k - 1][1].at(-1))) fail('לפי הסדר', kind)
  }
  // בטקסט מקביל הביאור עומד מול הפסקה כולה, ולא מול המילה
  const early = notes.filter(
    ([note, mark]) => !facing({ kind: OWNER[note[0]] }) && seen.get(note)?.at(-1) < seen.get(mark)?.at(-1)
  )
  if (early.length) fail('הערה לא לפני הציון שלה', early.length)

  const lastLines = [],
    gaps = [],
    colEdges = {},
    sides = { body: [], width: [], open: [] }
  pages.forEach((p, i) => {
    const odd = (i + (P.firstPage || 1)) % 2 === 1,
      inner = P.inner + (P.gutter || 0),
      // ספר עברי: בעמוד אי־זוגי השדרה מימין
      marginR = !P.mirror || odd ? inner : P.outer,
      marginL = !P.mirror || odd ? P.outer : inner,
      from = marginL,
      to = P.w - marginR,
      by = k => p.words.filter(w => w.kind === k),
      body = by('body'),
      main = p.words.filter(w => w.kind === 'body' || w.kind === 'heading'),
      under = p.words.filter(isBottom)
    if (!near(p.w, P.w, 0.4) || !near(p.h, P.h, 0.4)) fail('גודל הדף', [p.w, p.h].map(Math.round).join('×'))
    for (const w of p.words) {
      if (!w.kind) continue
      const inText = w.left > from - 0.6 && w.right < to + 0.6
      if (spot(w.kind) === 'margin' ? inText : !inText) fail('שוליים מימין ומשמאל', `${w.kind} בעמוד ${i + 1}`)
      if (spot(w.kind) !== 'margin' && (w.top < P.top - 1.5 || w.bottom > P.h - P.bottom + 1.5))
        fail('שוליים למעלה ולמטה', `${w.kind} בעמוד ${i + 1}`)
    }
    // ההערות מתחת לטקסט, כל סוג במקומו
    if (main.length && under.length && max(main, mid) > min(under, mid)) fail('הערות מתחת לטקסט', 'עמוד ' + (i + 1))
    // טורים
    const edges = (k, n, gap) => {
      const width = (to - from - gap * (n - 1)) / n
      // בטור אחד יש מילים גם באמצע הרוחב
      if (n === 1) {
        const x = (from + to) / 2,
          full = linesOf(by(k), 200).filter(l => l.right - l.left > width * 0.9)
        if (!most(full, l => l.words.some(w => w.left < x && w.right > x), 0.4)) fail('מספר הטורים: ' + k, 'יותר מאחד')
      }
      for (const w of by(k)) {
        const c = Array.from({ length: n }, (_, c) => to - c * (width + gap)).findIndex(
          r => w.right < r + 0.6 && w.left > r - width - 0.6
        )
        if (c < 0) fail('טורים: ' + k, 'מילה בין הטורים בעמוד ' + (i + 1))
        else {
          const r = to - c * (width + gap),
            e = ((colEdges[k] ??= [])[c] ??= [Infinity, Infinity])
          e[0] = Math.min(e[0], r - w.right)
          e[1] = Math.min(e[1], w.left - (r - width))
        }
      }
    }
    if (L.template === 'regular') {
      edges('body', columns, B.colGap || 4)
      for (const k of ['s1', 's2', 's3', 's4'])
        if (spot(k) === 'bottom') {
          const n = place[k].columns
          edges(k, n, n > 1 && n === columns ? B.colGap || 4 : 4)
        }
    }
    // שני ביאורים זה לצד זה
    if (L.template === 'mb')
      for (const a of linesOf(by('s1')))
        for (const b of linesOf(by('s2')))
          if (near(mid(a), mid(b), 1)) {
            if (b.right > a.left) fail('הביאור הראשון מימין', 'עמוד ' + (i + 1))
            else if (a.left - b.right < (B.pairGap ?? 5) - 0.6)
              fail('מרווח בין שני הביאורים', (a.left - b.right).toFixed(1))
          }
    // טקסט מקביל: הביאור הראשון לצד הטקסט
    const pair = by('s1').filter(facing)
    if (pair.length && body.length && max(pair, w => w.left) > min(body, w => w.right))
      if (max(body, w => w.left) < min(pair, w => w.left) === false) fail('ביאור מול הטקסט', 'עמוד ' + (i + 1))
    // פירושים בצדי הטקסט
    const wraps = L.sections.filter(s => beside.includes(s.position) && s.systems.some(k => by(k).length))
    if (body.length)
      for (const s of wraps) {
        const right = (s.position === 'inner') === (P.mirror ? odd : true),
          side = s.systems.flatMap(by),
          lines = linesOf(body)
        for (const l of linesOf(side, 200)) {
          const next = lines.find(b => near(mid(b), mid(l), 1.5))
          if (!next) continue
          if (right ? l.left < next.right : l.right > next.left) fail('כל פירוש בצד שלו', 'עמוד ' + (i + 1))
          if (wraps.length > 1)
            sides.width.push((right ? to - l.left : l.right - from) / (to - from) - (s.sideW || B.sideWidth))
        }
        const lead = s.crown ?? (L.template === 'gemara' ? B.crownLines : 0)
        if (wraps.length > 1 && lead) {
          // שורת פתיחה נכנסת מעל הטקסט; השורות הצרות מתחילות אחריה
          const first = min(main, w => w.top),
            top3 = [...lines].sort((a, b) => a.top - b.top).slice(0, 3),
            [l0, r0] = [min(top3, l => l.left), max(top3, l => l.right)]
          sides.open.push(
            linesOf(side, 200).filter(l => mid(l) < first && l.right > l0 + 3 && l.left < r0 - 3).length - lead
          )
        }
      }
    // סוף פסקה: במרכז, או בתחילת השורה
    const marks = p.words.filter(w => !w.kind && w.top > P.top)
    const bodyLines = linesOf(body, apart).map(l => withMarks(l, marks))
    // פירוש שנגמר בין שתי השורות משנה את רוחב הטקסט, ואז אין למה להשוות
    const besideAt = y => wraps.filter(s => s.systems.flatMap(by).some(w => near(mid(w), y, 3))).length
    for (const l of bodyLines) {
      if (!l.words.some(w => last.has(w.text))) continue
      const above = bodyLines
        .filter(x => x !== l && mid(x) < mid(l) && mid(l) - mid(x) < 9 && x.left < l.right && x.right > l.left)
        .sort((a, b) => mid(b) - mid(a))[0]
      if (!above || besideAt(mid(above)) !== besideAt(mid(l)) || above.right - above.left < l.right - l.left + 6)
        continue
      lastLines.push([l.right + l.left - above.right - above.left, above.right - l.right])
    }
    // רווח ריק בין הטקסט להערות, בשורות של הטקסט. בעמוד האחרון מותר
    if (under.length && i < pages.length - 1 && main.length) {
      const above = [...main, ...p.words.filter(facing)],
        end = max(above, w => w.bottom),
        next = min(
          p.words.filter(w => w.top > end - 1 && w.left < to && w.right > from && !above.includes(w)),
          w => w.top
        ),
        pitch = bodyLines
          .map(mid)
          .sort((a, b) => a - b)
          .reduce((a, y, k, all) => (k && y - all[k - 1] > 2 ? Math.min(a, y - all[k - 1]) : a), 12)
      gaps.push((next - end - L.notesGap) / pitch)
      if (!wraps.length && L.template !== 'parallel' && next - end < L.notesGap - 1)
        fail('רווח לפני ההערות', (next - end).toFixed(1))
    }
    // מספר העמוד
    if (P.pageNum || P.hfZones) {
      const text = pageNumText(meta, i).replace(/\s/g, ''),
        outside = p.words.filter(w => !w.kind && (w.bottom < P.top + 1 || w.top > P.h - P.bottom - 1)),
        hit = outside.find(w => w.text.replace(/[^א-ת0-9.:׳״]/g, '') === text)
      if (!hit) fail('מספר העמוד מופיע', text)
      else if (!P.hfZones) {
        const [v, h] = P.pageNum.split('-'),
          x = (hit.left + hit.right) / 2,
          outerLeft = !P.mirror || odd
        if (v === 'top' ? hit.top > P.top : hit.bottom < P.h - P.bottom) fail('מספר העמוד למעלה או למטה', v)
        if (
          h === 'center'
            ? !near(x, P.w / 2, 1.5)
            : near(x, P.w / 2, 15) || x < P.w / 2 !== ((h === 'outer') === outerLeft)
        )
          fail('מספר העמוד במרכז או בצד', h)
      }
    }
  })
  for (const [k, cols] of Object.entries(colEdges)) {
    const n = k === 'body' ? columns : place[k].columns
    if (cols.filter(Boolean).length !== n) fail('מספר הטורים: ' + k, cols.filter(Boolean).length + ' ולא ' + n)
    // השורות המיושרות מגיעות לשני קצות הטור, ולכן הרווח בין הטורים הוא מה שנקבע
    for (const e of cols) if (e && Math.max(...e) > 0.8) fail('רוחב הטור והרווח: ' + k, e.map(x => x.toFixed(1)).join())
  }
  const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0
  if (!near(middle(sides.width), 0, 0.03)) fail('רוחב הפירושים', middle(sides.width).toFixed(3))
  if (!most(sides.open, d => d === 0, 0.75)) fail('שורות הפתיחה', sides.open.join())
  if (B.lastCenter && !most(lastLines, ([c]) => near(c, 0, 1.2), 0.85)) fail('שורה אחרונה במרכז', lastLines.length)
  if (!B.lastCenter && !most(lastLines, ([, r]) => near(r, 0, 0.8), 0.85))
    fail('שורה אחרונה בתחילת השורה', lastLines.length)
  const blank = gaps.filter(g => g > 2.5)
  if (blank.length) fail('בלי רווח ריק', blank.map(g => g.toFixed(1)).join())
  return bad
}

// ---- התבניות, וכל הגדרה בערך אחר ----
const ENGINES = ['lines', 'book']
const LONG = 'חיבור ארוך' // המשך של ביאורים מעמוד לעמוד, בעשרות עמודים
const CASES = {
  classic: {
    '': () => {},
    'שלושה טורים': L => Object.assign(L.body, { columns: 3, colGap: 6 }),
    'שני טורים, רווח 12': L => Object.assign(L.body, { columns: 2, colGap: 12 }),
    'הערות בטור אחד': L => L.sections.forEach(s => (s.columns = 1)),
    'בלי מרכוז': L => (L.body.lastCenter = false),
    'דף קטן': L => Object.assign(L.page, { w: 148, h: 210, top: 15, bottom: 18, inner: 20, outer: 12 }),
    'בלי מראה, כריכה': L => Object.assign(L.page, { mirror: false, gutter: 8 }),
    'מספר למעלה בצד': L => (L.page.pageNum = 'top-outer'),
    'מספר למטה בצד': L => (L.page.pageNum = 'bottom-inner'),
    'רווח לפני ההערות': L => (L.notesGap = 9)
  },
  mb: {
    '': () => {},
    'מרווח 9 בין הביאורים': L => (L.body.pairGap = 9),
    'בלי מרכוז': L => (L.body.lastCenter = false)
  },
  friedman: { '': () => {}, 'פירושים רחבים': L => L.sections.forEach(s => s.position !== 'bottom' && (s.sideW = 0.3)) },
  nehardea: { '': () => {}, 'שש שורות פתיחה': L => (L.body.crownLines = 6) },
  parallel: { '': () => {}, [LONG]: () => {} }
}
// הפירוט (window.DETAIL) הוא במידות, ותלוי בגופנים; לתוצאה הצפויה – שמות הכללים
const report = bad => (window.DETAIL ? bad : Object.keys(bad))
const box = () => {
  const d = document.createElement('div')
  d.style.cssText = 'position:absolute;left:-30000px;top:0'
  document.body.append(d)
  return d
}
const measure = box(),
  out = box(),
  was = { ...app.prefs },
  o = {}
await Promise.all([...document.fonts].map(f => f.load().catch(() => {})))
try {
  const ALL = ['s1', 's2', 's3', 's4', 's6'],
    short = makeDoc(window.PARAS || 14, ALL),
    long = makeDoc(60, ALL)
  for (const [template, changes] of Object.entries(CASES)) {
    const plain = {}
    for (const [name, change] of Object.entries(changes)) {
      const meta = newDocMeta('בדיקה'),
        data = name === LONG ? long : short
      switchTemplate(meta, template)
      change(meta.layout)
      for (const engine of ENGINES) {
        app.prefs.layoutEngine = engine
        const key = template + (name ? ', ' + name : ''),
          into = (o[key] ??= {})
        try {
          const r = await layoutDocument(data.doc, meta, measure, out, {})
          const pages = r.pages.map(wordsOf)
          into[engine] = { wrong: report(check(meta, data, pages)) }
          if (r.fallback) into[engine].fallback = r.fallback
          if (!name) plain[engine] = pages
          // הבדיקה עצמה: אותה הגדרה מול העמודים שבלעדיה. false – ההגדרה לא נראית בעמוד, או שהבדיקה לא רואה אותה
          else if (plain[engine])
            into[engine].seen = window.DETAIL
              ? check(meta, data, plain[engine])
              : Object.keys(check(meta, data, plain[engine])).length > 0
        } catch (e) {
          into[engine] = { stopped: String(e.message).split('\n')[0] }
        }
      }
    }
  }
} finally {
  Object.assign(app.prefs, was)
  measure.remove()
  out.remove()
}
return o
