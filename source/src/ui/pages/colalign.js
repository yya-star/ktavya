// "יישור טורים" (פריסת הדפסה): סוף הטורים בדיוק באותו גובה בכל קטע של טורים. נעשה בלחיצה ולא בזמן הכתיבה,
// עם חלון התקדמות – הכתיבה חסומה בינתיים. בכל מעבר:
// 1. העימוד עם האיזון המדויק (pagewrite/colbal.js: שורה בודדת מותרת בקצה טור, ריווח זעיר בין פסקאות);
// 2. קטע שעדיין לא שווה – בדרך כלל מספר שורות אי־זוגי – פסקה אחת בו מצטמצמת או מתרווחת מעט (track), כדי שתרוויח
//    או תפסיד שורה; אם זה לא קירב את הטורים – חוזרים ומנסים פסקה או מידה אחרת במעבר הבא.
// אחר כך, כשהטורים ישרים ככל האפשר, מנסים להסיר שורות בודדות של פסקה בקצה טור: במעט יותר רווח (colbal.js), ואם
// צריך גם בצמצום או בריווח של פסקה. ניסיון שהשאיר פחות טורים ישרים – מבוטל.
// בסוף כל שינויי הריווח נכנסים לפעולה אחת (Ctrl+Z אחד). אחרי שינוי בחיבור היישור נשאר כמו שהיה ולא מחושב מחדש
// (כל חישוב כזה מעמד ומודד את כל החיבור); ליישור מחדש לוחצים שוב, ולפני הדפסה נשאלים.
// כשמדפיסים לפי תבנית ולא את דפי הכתיבה – הלחיצה מיישרת גם את העמודים של התבנית: כל מה שמוגדר בה בשני טורים או יותר,
// בגוף ובביאורים. שם היישור פועל תמיד בשינויים קטנים, והלחיצה (settings.colsFull) מתירה גם גדולים יותר; היא נשמרת
// בחיבור, ולכן חלה גם על ההדפסה ועל כל עימוד אחריה.
// אפשרות (prefs.colAutoAlign): יישור שקט כמה שניות אחרי שמפסיקים להקליד – בלי חלון, והקלדה באמצע עוצרת אותו.
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { el } from '../../util.js'
import { dialog, toast } from '../dom.js'
import { editorHooks } from '../../ctx/editor.js'
import { basicMeta } from '../../doc/basiclayout.js'
import { bookAlignBody } from './bookalign.js'
import { plBasic, plPrintPages, printLayoutOn } from './printlayout.js'
import { colBottoms, colSegments, BIG_DOC_PAGES } from './pagewrite/colbal.js'

const PASSES = 12
const STEPS = [3, 6, 10, 15, 20] // אלפיות em לריווח אותיות (ריווח המילים כפול – doc/schema.js)
const TRACK_MAX = 20
const LONE_PASSES = 8 // שורה בודדת: רק המידות הקטנות של הריווח
const LONE_MS = 6000 // וזמן קצוב, כדי שהלחיצה לא תתארך
const AUTO_DELAY = 3000 // אלפיות שנייה בלי שינוי בחיבור עד היישור האוטומטי

// כמה מלאה השורה האחרונה של הפסקה (0–1): קצרה – קל לצמצם ולהעלות אותה; כמעט מלאה – קל לרווח ולהוסיף שורה
function lastLineFill(e) {
  const r = document.createRange()
  r.selectNodeContents(e)
  const lines = [...r.getClientRects()].filter(x => x.width > 2 && x.height > 2)
  if (lines.length < 2) return null
  const last = lines.at(-1)
  const row = lines.filter(x => Math.abs(x.top - last.top) < 2)
  const w = row.reduce((a, x) => a + x.width, 0)
  const full = Math.max(...lines.map(x => x.width))
  return full ? w / full : null
}

// הניסיונות לקטע, לפי הסדר: צמצום הפסקה עם השורה האחרונה הקצרה ביותר, ריווח זו עם המלאה ביותר, ואז מידות גדולות יותר
function candidates(seg) {
  const paras = seg.blocks
    .filter(e => e.tagName === 'P')
    .map(e => ({ bid: e.dataset.bid, fill: lastLineFill(e) }))
    .filter(x => x.fill != null)
  if (!paras.length) return []
  const tight = [...paras].sort((a, b) => a.fill - b.fill).slice(0, 2)
  const loose = [...paras].sort((a, b) => b.fill - a.fill).slice(0, 2)
  const out = []
  for (const step of STEPS)
    for (let i = 0; i < 2; i++) {
      if (tight[i]) out.push({ bid: tight[i].bid, delta: -step })
      if (loose[i]) out.push({ bid: loose[i].bid, delta: step })
    }
  return out
}

function posOf(doc, bid) {
  let found = -1
  doc.forEach((n, pos) => {
    if (found < 0 && n.type.name === 'paragraph' && n.attrs.id === bid) found = pos
  })
  return found
}

// שינוי הריווח של פסקאות – בלי היסטוריה (הכל נאסף לפעולה אחת בסוף)
function setTracks(view, map) {
  const tr = view.state.tr
  for (const [bid, track] of map) {
    const pos = posOf(tr.doc, bid)
    if (pos < 0) continue
    const n = tr.doc.nodeAt(pos)
    if ((n.attrs.track || 0) !== track) tr.setNodeMarkup(pos, null, { ...n.attrs, track: track || null })
  }
  tr.setMeta('addToHistory', false)
  if (tr.docChanged) view.dispatch(tr)
}

const trackOf = (doc, bid) => {
  const pos = posOf(doc, bid)
  return pos < 0 ? 0 : doc.nodeAt(pos).attrs.track || 0
}

function progressWindow() {
  const bar = el('div', { class: 'colalign-bar' }, el('i'))
  const label = el('div', { class: 'colalign-label' }, 'מיישר את הטורים… 0%')
  let running = true
  const d = dialog({
    title: 'יישור טורים',
    size: 'small',
    body: el(
      'div',
      { class: 'colalign' },
      label,
      bar,
      el('div', { class: 'hint' }, 'בזמן היישור אי אפשר לכתוב. אחרי שינוי בחיבור לוחצים שוב על "יישור טורים".')
    ),
    beforeClose: () => !running
  })
  return {
    set(p, text) {
      const pct = Math.round(Math.max(0, Math.min(1, p)) * 100)
      bar.firstChild.style.width = pct + '%'
      label.textContent = (text || 'מיישר את הטורים…') + ' ' + pct + '%'
    },
    done() {
      running = false
      d.close(null)
    }
  }
}

/** בתבנית שלפיה מדפיסים יש טורים שיש בהם טקסט */
function bookHasCols(meta, doc) {
  const { body, sections = [], groups } = (plBasic(meta) ? basicMeta(meta) : meta).layout,
    // זוג פירושים זה לצד זה: כשרק אחד מהם בעמוד, הוא עומד בשני טורים
    paired = new Set((groups?.pairs || []).flat())
  if ((body.columns || 1) > 1) return true
  const wide = new Set(
    sections
      .filter(s => ((s.columns || 1) > 1 || paired.has(s.id)) && s.position !== 'hidden')
      .flatMap(s => s.systems || [])
  )
  let found = false
  if (wide.size)
    doc.descendants(n => {
      found ||= n.type.name === 'note' && wide.has(n.attrs.sys)
      return !found
    })
  return found
}

// מיישר את העמודים של התבנית. מחזיר הודעה, או null כשמדפיסים את דפי הכתיבה עצמם
function alignBook() {
  const { meta, view } = docState
  if (!meta || !view || meta.leaflet || meta.word || plPrintPages(meta)) return null
  if (!bookHasCols(meta, view.state.doc)) return 'אין בתבנית הזו טורים, ולכן אין מה ליישר.'
  if (!bookAlignBody(meta)) return 'יישור הטורים כבוי בתבנית הזו. מדליקים אותו ב"הגדרות עימוד".'
  if (!meta.settings.colsFull) {
    meta.settings.colsFull = true
    editorHooks.metaChanged()
  }
  services.pv?.alignBook?.()
  return 'הטורים בתבנית יושרו.'
}

/** @param {{quiet?: boolean}} [opts] quiet – היישור האוטומטי: בלי חלון ובלי הודעה, לא נכנס ל־Ctrl+Z, ונעצר כשמקלידים */
export async function alignColumns({ quiet = false } = {}) {
  const pw = services.pageWrite
  const view = docState.view
  if (!pw?.active || !printLayoutOn() || !pw.colInfo || !view) {
    if (quiet) return false
    const said = alignBook()
    toast(said || 'אין בחיבור הזה טורים, ולכן אין מה ליישר.')
    return !!said
  }
  if (pw.aligning) return false
  pw.aligning = true
  const win = quiet ? { set() {}, done() {} } : progressWindow()
  let ours = view.state.doc // החיבור אחרי השינויים של היישור עצמו; אחר – המשתמש כתב בינתיים
  const mine = map => {
    setTracks(view, map)
    ours = view.state.doc
  }
  const stopped = () => quiet && (docState.view !== view || view.state.doc !== ours)
  // עימוד מלא עכשיו (בטורים העימוד ממילא מלא), ואחריו עוד פריים – תיקוני הגובה שאחרי הציור (render.js colFix)
  if (!pw.alignCss.has(docState.tab)) pw.alignCss.set(docState.tab, '')
  const layout = async () => {
    pw.alignedDoc = view.state.doc
    const done = events.once('pagewrite', 60000)
    pw.paginate(true)
    await done
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)))
  }
  const orig = new Map() // מזהה פסקה -> הריווח שהיה לפני היישור
  pw.alignTight = false
  const tried = new Map() // מזהה קטע -> מספר הניסיונות שנעשו בו
  let left = 0
  try {
    win.set(0.05, 'מעמד…')
    await layout()
    const n = pw.colInfo?.n || 2
    // ניסיון אחד בכל קטע שב־list. judge נקראת אחרי העימוד ומחזירה פונקציה (הקטע אחרי, הקטע לפני): true – חוזר לריווח הקודם. false – לא נשאר מה לנסות
    const attempt = async (list, tried, judge) => {
      const before = new Map(list.map(s => [s.key, s]))
      const tries = []
      for (const s of list) {
        const ways = candidates(s)
        const k = tried.get(s.key) || 0
        if (k >= ways.length) continue
        tried.set(s.key, k + 1)
        const c = ways[k]
        const now = trackOf(view.state.doc, c.bid)
        const next = Math.max(-TRACK_MAX, Math.min(TRACK_MAX, now + c.delta))
        if (next === now) continue
        if (!orig.has(c.bid)) orig.set(c.bid, now)
        tries.push({ seg: s.key, bid: c.bid, now, next })
      }
      if (!tries.length) return false
      mine(new Map(tries.map(t => [t.bid, t.next])))
      await layout()
      if (stopped()) return false
      const after = colSegments(view.dom, n)
      const segOf = bid => after.find(s => s.blocks.some(e => e.dataset.bid === bid))
      const bad = judge()
      const undo = tries.filter(t => {
        const s = segOf(t.bid)
        return s && bad(s, before.get(t.seg))
      })
      if (undo.length) {
        mine(new Map(undo.map(t => [t.bid, t.now])))
        await layout()
      }
      return true
    }
    const unevenOf = segs => segs.filter(s => s.spread > 1)
    for (let pass = 0; pass < PASSES; pass++) {
      if (stopped()) break
      const bad = unevenOf(colSegments(view.dom, n))
      win.set(0.1 + (0.6 * pass) / PASSES)
      if (!bad.length) break
      const closer = (s, was) => s.spread <= 1 || s.spread < was.spread - 0.5
      if (!(await attempt(bad, tried, () => (s, was) => !closer(s, was)))) break
    }
    // שורות בודדות – רק בלחיצה, לא ביישור האוטומטי
    const t0 = performance.now(),
      segs = quiet ? [] : colSegments(view.dom, n)
    if (segs.some(s => s.lone)) {
      // גם קטעים שהם רק המשך של פסקה מהעמוד הקודם
      const uneven = () => colBottoms(view.dom, n).filter(b => Math.max(...b) - Math.min(...b) > 1).length
      const least = uneven()
      const loneTried = new Map()
      win.set(0.7)
      pw.alignTight = true
      await layout()
      if (!stopped() && uneven() > least) {
        pw.alignTight = false
        await layout()
      }
      for (let pass = 0; pass < LONE_PASSES && pw.alignTight; pass++) {
        if (stopped() || pw.pages.length > BIG_DOC_PAGES || performance.now() - t0 > LONE_MS) break
        win.set(0.75 + (0.2 * pass) / LONE_PASSES)
        const lone = colSegments(view.dom, n).filter(s => s.lone && s.spread <= 1)
        if (
          !lone.length ||
          !(await attempt(lone, loneTried, () => {
            const spoiled = uneven() > least
            return s => s.lone || spoiled
          }))
        )
          break
      }
    }
    if (stopped()) {
      // המשתמש כתב באמצע: הריווח חוזר למה שהיה, והיישור יחכה להפסקה הבאה בהקלדה
      if (docState.view === view) setTracks(view, orig)
      pw.alignedDoc = null
      return false
    }
    left = colSegments(view.dom, n).filter(s => s.spread > 1).length
    // כל שינויי הריווח – פעולה אחת לביטול (ביישור האוטומטי – בלי, כדי ש־Ctrl+Z יבטל את ההקלדה ולא את היישור)
    const final = new Map([...orig.keys()].map(bid => [bid, trackOf(view.state.doc, bid)]))
    if (!quiet && [...final].some(([bid, t]) => t !== orig.get(bid))) {
      setTracks(view, orig)
      const tr = view.state.tr
      for (const [bid, t] of final) {
        const pos = posOf(tr.doc, bid)
        if (pos >= 0) tr.setNodeMarkup(pos, null, { ...tr.doc.nodeAt(pos).attrs, track: t || null })
      }
      if (tr.docChanged) view.dispatch(tr)
    }
    win.set(0.97, 'מסיים…')
    await layout()
  } finally {
    pw.aligning = false
    win.done()
  }
  if (quiet) return true
  alignBook()
  toast(left ? 'הטורים יושרו. ' + left + ' קטעים לא הגיעו לגובה שווה בדיוק.' : 'הטורים יושרו.')
  view.focus()
  return true
}

// יישור אוטומטי: כל עימוד (גם אחרי הקלדה) מתחיל את ההמתנה מחדש; כשהחיבור לא השתנה AUTO_DELAY – יישור שקט
let autoTimer = 0
export function watchAutoAlign() {
  events.on('pagewrite', () => {
    clearTimeout(autoTimer)
    if (!userPrefs.prefs.colAutoAlign || userPrefs.prefs.colAlign === 'typing') return
    autoTimer = setTimeout(() => {
      const pw = services.pageWrite
      const view = docState.view
      if (!pw?.active || pw.aligning || !pw.colInfo || !view || !printLayoutOn()) return
      // בחיבור גדול כל יישור מעמד ומודד את כל העמודים (כמה שניות שבהן החלון לא מגיב) – שם רק בלחיצה
      if (pw.pages.length > BIG_DOC_PAGES) return
      if (pw.alignedDoc === view.state.doc || docState.meta?.settings?.colExact === false) return
      if (view.composing || document.hidden || document.querySelector('.dlg')) return
      alignColumns({ quiet: true })
    }, AUTO_DELAY)
  })
}

/** לפני הדפסה, PDF ותצוגה מקדימה: כשיש בחיבור טורים שלא יושרו מאז השינוי האחרון – מציעים ליישר.
 * מחזיר false אם בוחרים "ביטול"; אחרת true (אחרי היישור, אם נבחר) */
export async function offerAlign(what = 'ההדפסה') {
  const pw = services.pageWrite
  const view = docState.view
  if (!pw?.active || !printLayoutOn() || !pw.colInfo || !view) return true
  if (pw.alignedDoc === view.state.doc || docState.meta?.settings?.colExact === false) return true
  if (userPrefs.prefs.colAlign === 'typing') return true // האיזון הקודם כבר פועל בזמן הכתיבה
  pw.near.release()
  if (!colSegments(view.dom, pw.colInfo.n || 2).some(s => s.spread > 1)) return true
  const choice = await new Promise(resolve => {
    dialog({
      title: 'יישור טורים',
      size: 'small',
      body: el(
        'div',
        {},
        el('p', {}, 'סוף הטורים בחיבור לא באותו גובה. ליישר אותם לפני ' + what + '?'),
        el('div', { class: 'hint' }, 'היישור לוקח כמה שניות. אחרי שינוי בחיבור מיישרים שוב.')
      ),
      onClose: () => resolve('cancel'),
      buttons: [
        { label: 'יישור והמשך', cls: 'pri', click: () => resolve('align') },
        { label: 'המשך בלי יישור', click: () => resolve('skip') },
        { label: 'ביטול', click: () => resolve('cancel') }
      ]
    })
  })
  if (choice === 'cancel') return false
  if (choice === 'align') await alignColumns()
  return true
}
