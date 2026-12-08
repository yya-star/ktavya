// 3.3: בדיקה לפני הדפסה – רשימת ממצאים חיה, עם תיקון בלחיצה כשאפשר.
// מקורות: העימוד האחרון (app.pv), תוכן החיבור (ביאורים ריקים, בירורים, כותרות), תמונות (רזולוציה וגודל),
// גופנים (מותקנים? יש בהם ניקוד וטעמים?), ועלון (טקסט שלא נכנס למסגרת).
import { TextSelection } from 'prosemirror-state'
import { app } from '../../ctx.js'
import { el, debounce } from '../../util.js'
import { dialog } from '../dom.js'
import { openNoteById } from '../../editor/notes.js'

export const SAFE_FONT = 'Frank Ruhl Libre'
export const MARKS_FONT = 'Noto Serif Hebrew'
const NIKUD = /[ְ-ׇֽֿׁׂׅׄ]/
const TAAMIM = /[֑-֯]/
const SEV = { error: 0, warn: 1, info: 2 }

// ---------- גופנים ----------
const fontCache = new Map()
function ctx2d() { const c = document.createElement('canvas'); c.width = 80; c.height = 60; return c.getContext('2d', { willReadFrequently: true }) }
// גופן קיים: מידת טקסט בגופן + חלופה שונה מהמידה בחלופה לבדה (בשתי חלופות)
export function fontAvailable(font) {
  if (!font) return true
  const key = 'a:' + font
  if (fontCache.has(key)) return fontCache.get(key)
  const g = ctx2d(), s = 'אבגדהוזחטמשת abcdefWMil 0123'
  let ok = false
  for (const fb of ['monospace', 'serif']) {
    g.font = `32px ${fb}`; const a = g.measureText(s).width
    g.font = `32px "${font}", ${fb}`; const b = g.measureText(s).width
    if (Math.abs(a - b) > 0.5) { ok = true; break }
  }
  fontCache.set(key, ok)
  return ok
}
function draw(g, font, text) { g.clearRect(0, 0, 80, 60); g.font = `40px ${font}`; g.fillStyle = '#000'; g.textBaseline = 'middle'; g.fillText(text, 20, 30); return g.getImageData(0, 0, 80, 60).data }
// יש בגופן סימן מסוים (ניקוד/טעם)? מציירים עם שתי חלופות שונות – אם הגופן חסר את הסימן, הציור שונה
export function fontHasMark(font, mark) {
  const key = 'm:' + font + ':' + mark
  if (fontCache.has(key)) return fontCache.get(key)
  const g = ctx2d(), text = 'ב' + mark
  const a = draw(g, `"${font}", "${MARKS_FONT}"`, text), b = draw(g, `"${font}", monospace`, text)
  let diff = 0
  for (let i = 3; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 60) diff++
  const ok = font === MARKS_FONT || diff < 4
  fontCache.set(key, ok)
  return ok
}

// גופן רשת שעוד לא נטען נמדד כחלופה: טוענים לפני הבדיקה
export async function ensureFonts(fonts) {
  if (!document.fonts?.load) return
  await Promise.all([...fonts].filter(Boolean).map(f => fontCache.has('l:' + f) ? null : document.fonts.load(`32px "${f}"`, 'אבָ֑ ab').then(() => fontCache.set('l:' + f, true)).catch(() => {})))
}

// הגופן של כל פסקה (הגדרה מקומית או הסגנון)
function nodeFont(node, meta) {
  if (node.attrs.font) return node.attrs.font
  if (node.type.name === 'heading') return meta.styles.heading?.[node.attrs.level]?.font
  const id = node.attrs.style || meta.settings.defaultStyle || 'body'
  return (meta.styles.para[id] || meta.styles.para.body)?.font
}
function styleKeyOf(node, meta) {
  if (node.type.name === 'heading') return ['heading', String(node.attrs.level)]
  const id = node.attrs.style || meta.settings.defaultStyle || 'body'
  return ['para', meta.styles.para[id] ? id : 'body']
}

// ---------- איסוף ----------
const isBlankNote = node => { let blank = true; node.descendants(c => { if (c.isLeaf && !c.isText && c.type.name !== 'hard_break') blank = false; return blank }); return blank }

export async function collect() {
  const meta = app.meta, view = app.view, doc = view.state.doc, out = []
  if (!meta) return out
  const go = pos => () => { if (['pages', 'notes'].includes(app.prefs.view)) app.ui.setView('write'); const v = app.view; v.dispatch(v.state.tr.setSelection(TextSelection.near(v.state.doc.resolve(Math.min(pos + 1, v.state.doc.content.size)))).scrollIntoView()); v.focus() }
  const add = (sev, kind, msg, extra = {}) => out.push({ sev, kind, msg, ...extra })

  // עלון: טקסט שלא נכנס
  if (meta.leaflet) {
    for (const o of app.leaflet?.overflowList?.() || []) add('error', 'עלון', `עמוד ${o.page + 1}: ${o.name} – ${o.missing ? 'הטקסט חסר' : 'הטקסט לא נכנס למסגרת'}`, {
      page: o.page, go: () => app.leaflet.goToFrame(o.id),
      fix: o.missing ? null : { label: 'מסגרת המשך', run: () => app.leaflet.autoContinue(o.id) } })
  }

  // תוכן
  const profile = meta.profiles?.find(p => p.id === meta.profile)
  const hiddenSys = new Set((meta.layout.sections || []).filter(s => s.position === 'hidden' || profile?.hide?.includes(s.id)).flatMap(s => s.systems))
  let prior = 0
  const fontsUsed = new Map() // font -> {nikud, taamim, styles:Set}
  doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      const t = node.textContent.trim(), lv = node.attrs.level
      if (!t) add('warn', 'כותרת', 'כותרת ריקה', { go: go(pos), fix: { label: 'מחיקה', run: () => replaceAt(pos, node, null) } })
      else if (prior && lv > prior + 1) { const want = prior + 1; add('info', 'כותרת', `דילוג מכותרת ${prior} לכותרת ${lv}: ${t.slice(0, 40)}`, { go: go(pos), fix: { label: 'לכותרת ' + want, run: () => setAttrsAt(pos, node, { level: want }) } }) }
      if (t) prior = lv
    }
    if (node.type.name === 'note') {
      const sys = app.sys(node.attrs.sys)
      if (sys.role === 'review' && !node.attrs.done) add(hiddenSys.has(node.attrs.sys) ? 'info' : 'warn', 'בירור', 'בירור פתוח: ' + node.textContent.slice(0, 60), { go: () => openNoteById(node.attrs.id) })
      else if (!hiddenSys.has(node.attrs.sys) && !node.textContent.trim() && isBlankNote(node)) add('warn', 'ביאור', sys.name + ': ביאור ריק', { go: () => openNoteById(node.attrs.id), fix: { label: 'מחיקה', run: () => replaceAt(pos, node, null) } })
      return true
    }
    if (node.isTextblock) {
      const txt = node.textContent
      const nk = NIKUD.test(txt), tm = TAAMIM.test(txt)
      const f = nodeFont(node, meta)
      if (f) {
        const u = fontsUsed.get(f) || { nikud: false, taamim: false, styles: new Map(), pos }
        u.nikud ||= nk; u.taamim ||= tm
        const [k, id] = styleKeyOf(node, meta); if (!node.attrs.font) u.styles.set(k + ':' + id, [k, id])
        fontsUsed.set(f, u)
      }
    }
    if (node.type.name === 'image') imageCheck(node, pos, meta, add, go)
    return true
  })
  for (const s of meta.layout.sections || []) if (s.font && s.position !== 'hidden') { const u = fontsUsed.get(s.font) || { nikud: false, taamim: false, styles: new Map() }; fontsUsed.set(s.font, u) }

  // גופנים
  await ensureFonts(fontsUsed.keys())
  for (const [f, u] of fontsUsed) {
    if (!fontAvailable(f)) {
      add('error', 'גופן', `הגופן "${f}" לא מותקן במחשב הזה – העמודים יודפסו בגופן אחר`, { fix: { label: 'החלפה ב־' + SAFE_FONT, run: () => replaceFont(f, SAFE_FONT) } })
      continue
    }
    if (u.taamim && !fontHasMark(f, '֑')) add('error', 'ניקוד וטעמים', `בגופן "${f}" אין טעמי מקרא, והטעמים יודפסו בגופן אחר או ייעלמו`, { go: u.pos != null ? go(u.pos) : null, fix: { label: 'החלפה ב־' + MARKS_FONT, run: () => replaceFont(f, MARKS_FONT) } })
    else if (u.nikud && !fontHasMark(f, 'ָ')) add('error', 'ניקוד וטעמים', `בגופן "${f}" אין ניקוד`, { go: u.pos != null ? go(u.pos) : null, fix: { label: 'החלפה ב־' + MARKS_FONT, run: () => replaceFont(f, MARKS_FONT) } })
  }

  // ביאורים מנותקים
  const detached = app.tab?._keys?.orphanKey?.getState(view.state)?.bin.length || 0
  if (detached) add('warn', 'ביאור', detached + ' ביאורים מנותקים', { go: () => app.ui.orphans() })

  // עימוד (תוצאת תצוגת העמודים האחרונה)
  const r = !meta.leaflet && app.pv?.state.result
  if (r) {
    const seen = new Set()
    for (const i of r.issues || []) { const k = i.page + i.msg; if (seen.has(k)) continue; seen.add(k); add(i.kind === 'clip' ? 'error' : 'warn', 'עימוד', `עמוד ${i.page + 1}: ${i.msg}`, { page: i.page, go: () => goPage(i.page) }) }
    r.els?.forEach((pg, i) => {
      const frame = pg.querySelector('.flow-frame'); if (!frame) return
      const fr = frame.getBoundingClientRect(); if (!fr.width) return
      for (const o of pg.querySelectorAll('table, figure, img')) {
        if (o.closest('figure') && o.tagName === 'IMG') continue
        const rr = o.getBoundingClientRect()
        if (rr.width > fr.width + 2 || rr.right > fr.right + 2 || rr.left < fr.left - 2) {
          const bid = o.closest('[data-bid]')?.dataset.bid
          add('error', 'עימוד', `עמוד ${i + 1}: ${o.tagName === 'TABLE' ? 'טבלה' : 'תמונה'} רחבה משטח הכתיבה`, { page: i, go: () => goPage(i), fix: o.tagName !== 'TABLE' && bid ? { label: 'הקטנה לרוחב העמוד', run: () => fitImage(bid) } : null })
        }
      }
    })
  }
  out.sort((a, b) => SEV[a.sev] - SEV[b.sev])
  return out
}

function goPage(i) { if (app.prefs.view === 'write') app.ui.setView('split'); setTimeout(() => app.pv.gotoPage(i), 60) }
function replaceAt(pos, node, repl) { const v = app.view; const tr = repl ? v.state.tr.replaceWith(pos, pos + node.nodeSize, repl) : v.state.tr.delete(pos, pos + node.nodeSize); v.dispatch(tr) }
function setAttrsAt(pos, node, attrs) { const v = app.view; v.dispatch(v.state.tr.setNodeMarkup(pos, null, { ...node.attrs, ...attrs })) }
function findById(id) { let r = null; app.view.state.doc.descendants((n, p) => { if (r) return false; if (n.attrs.id === id) { r = [n, p]; return false } }); return r }
function fitImage(bid) { const f = findById(bid); if (f) setAttrsAt(f[1], f[0], { width: 100 }) }

// החלפת גופן בכל הסגנונות והמדורים שמשתמשים בו, ובפסקאות עם הגדרה מקומית – שינוי אחד, ביטול אחד
export function replaceFont(from, to) {
  const m = app.meta
  for (const group of [m.styles.para, m.styles.heading, m.styles.chars || {}]) for (const st of Object.values(group)) if (st?.font === from) st.font = to
  for (const s of m.layout.sections || []) if (s.font === from) s.font = to
  const v = app.view, tr = v.state.tr
  v.state.doc.descendants((n, p) => { if (n.isTextblock && n.attrs.font === from) tr.setNodeMarkup(p, null, { ...n.attrs, font: to }) })
  if (tr.docChanged) v.dispatch(tr)
  app.metaChanged()
}

// תמונה: רזולוציה בהדפסה (פיקסלים לאינץ׳) לפי הרוחב בעמוד
function imageCheck(node, pos, meta, add, go) {
  const a = node.attrs
  const P = meta.layout.page, cw = P.w - (P.inner || 0) - (P.outer || 0)
  const natW = a.natW || 0
  if (!natW || !cw) return
  const keep = 1 - ((a.cropL || 0) + (a.cropR || 0)) / 100
  const mm = cw * Math.max(5, Math.min(100, +a.width || 60)) / 100
  const ppi = natW * Math.max(0.05, keep) / (mm / 25.4)
  if (ppi < 150) {
    const target = Math.max(5, Math.floor(natW * keep / 150 * 25.4 / cw * 100))
    add(ppi < 100 ? 'error' : 'warn', 'תמונה', `תמונה ברזולוציה נמוכה להדפסה (${Math.round(ppi)} נקודות לאינץ׳; מומלץ 150 לפחות, 300 לדפוס)`, {
      go: go(pos), fix: target < (+a.width || 60) ? { label: `הקטנה ל־${target}% (150 לאינץ׳)`, run: () => { const f = findById(a.id); if (f) setAttrsAt(f[1], f[0], { width: target }) } } : null })
  }
}

// ---------- חלון ----------
export async function preflightDialog(opts = {}) {
  const list = el('div', { class: 'pf-list' }), summary = el('p', { class: 'pf-sum', role: 'status' })
  let issues = []
  const draw = async () => {
    issues = await collect()
    list.replaceChildren()
    const n = s => issues.filter(i => i.sev === s).length
    summary.textContent = issues.length ? `${n('error')} בעיות · ${n('warn')} אזהרות · ${n('info')} הערות` : '✓ לא נמצאו בעיות. החיבור מוכן להדפסה.'
    summary.classList.toggle('ok', !n('error'))
    for (const i of issues) {
      const row = el('div', { class: 'pf-row pf-' + i.sev },
        el('span', { class: 'pf-ico' }, i.sev === 'error' ? '⛔' : i.sev === 'warn' ? '⚠' : 'ℹ'),
        el('span', { class: 'pf-kind' }, i.kind), el('span', { class: 'pf-msg' }, i.msg))
      if (i.go) row.append(el('button', { class: 'btn sm', onclick: () => { d.close(); i.go() } }, 'מעבר'))
      if (i.fix) row.append(el('button', { class: 'btn sm pri', onclick: async () => { i.fix.run(); await new Promise(r => setTimeout(r, 120)); if (app.pv && !app.meta?.leaflet) await app.pv.run(true); draw() } }, i.fix.label))
      list.append(row)
    }
    opts.onDraw?.(issues)
  }
  const d = dialog({ title: opts.title || 'בדיקה לפני הדפסה', body: el('div', { class: 'pf' }, opts.intro || null, summary, list),
    buttons: [...(opts.buttons || []), { label: 'בדיקה מחדש', close: false, click: async () => { if (app.pv && !app.meta?.leaflet) await app.pv.run(true); await draw() } }, { label: 'סגירה' }] })
  summary.textContent = 'בודק…'
  if (app.pv && !app.meta?.leaflet && !app.pv.state.result) await app.pv.run(true)
  await draw()
  return { dialog: d, issues: () => issues }
}

// ---------- תג חי בשורת המצב ----------
export function installPreflightBadge(status) {
  const badge = el('button', { class: 'pf-badge hidden', title: 'בדיקה לפני הדפסה', onclick: () => preflightDialog() })
  status.el.querySelector('.status-controls')?.prepend(badge)
  const update = debounce(async () => {
    if (!app.meta) return
    const iss = await collect(), e = iss.filter(i => i.sev === 'error').length, w = iss.filter(i => i.sev === 'warn').length
    badge.classList.toggle('hidden', !e && !w)
    badge.classList.toggle('err', !!e)
    badge.textContent = e ? `⛔ ${e}` + (w ? ` ⚠ ${w}` : '') : `⚠ ${w}`
    badge.title = `בדיקה לפני הדפסה: ${e} בעיות, ${w} אזהרות – לחיצה לפרטים ולתיקון`
  }, 1500)
  for (const ev of ['layout', 'leaflet', 'tab', 'meta', 'doc']) app.on(ev, update)
  return badge
}
