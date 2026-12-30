// ליטוש עמוד: כלים ידניים להתאמת העימוד, שנשמרים כמאפייני פסקה ולכן לא נשברים כשממשיכים לכתוב.
// התחלה בעמוד חדש, נעילת עמוד, פסקה שלא מתפצלת, צמודה לבאה, העברת שורות לעמוד הבא, צמצום וריווח אותיות.
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { eachTextblock } from '../../commands/format.js'

const TRACK_MIN = -40,
  TRACK_MAX = 40

export class Polish {
  // הבלוק העליון שבו הסמן (פסקה או כותרת)
  static block(state = docState.view.state) {
    const $f = state.selection.$from
    if ($f.depth < 1) {
      const n = state.selection.node
      return n && 'breakBefore' in n.attrs ? { node: n, pos: state.selection.from } : null
    }
    const node = $f.node(1),
      pos = $f.before(1)
    return 'breakBefore' in node.attrs ? { node, pos } : null
  }
  static set(attrs, opts = {}) {
    const v = docState.view,
      b = Polish.block(v.state)
    if (!b) {
      services.toast('הכלים פועלים על פסקה או כותרת בגוף החיבור')
      return false
    }
    const tr = v.state.tr.setNodeMarkup(b.pos, null, { ...b.node.attrs, ...attrs })
    if (opts.noHistory) tr.setMeta('addToHistory', false)
    v.dispatch(tr)
    if (!opts.keepFocus) v.focus()
    return true
  }
  static get(key) {
    return Polish.block()?.node.attrs[key]
  }
  /** מדליק או מכבה בכל הפסקאות שבבחירה, גם בתוך רשימה (לא בתאים של טבלה) */
  static toggle(key, on) {
    const view = docState.view,
      { doc } = view.state
    /** @type {[any, number][]} */
    const list = []
    eachTextblock(view.state, (node, pos) => {
      const $pos = doc.resolve(pos)
      for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.spec.tableRole) return
      list.push([node, pos])
    })
    if (!list.length) return Polish.set({}) // ההודעה הרגילה
    const value = list.every(([node]) => node.attrs[key] === on) ? null : on,
      tr = view.state.tr
    for (const [node, pos] of list) tr.setNodeMarkup(pos, null, { ...node.attrs, [key]: value })
    view.dispatch(tr)
    view.focus()
    return true
  }

  static nudge(d) {
    const n = Math.max(0, Math.min(20, (Polish.get('nudge') || 0) + d))
    Polish.set({ nudge: n || null })
    services.toast(n ? `${n} שורות של הפסקה יעברו לעמוד הבא כשהיא מתפצלת בסוף עמוד` : 'הפסקה מתפצלת כרגיל')
  }
  static track(d) {
    const t = d === 0 ? 0 : Math.max(TRACK_MIN, Math.min(TRACK_MAX, (Polish.get('track') || 0) + d))
    Polish.set({ track: t || null })
    services.toast(t ? `ריווח אותיות: ${t > 0 ? '+' : ''}${t}` : 'ריווח רגיל')
  }

  // עימוד טרי של חלונית העמודים
  static async layout() {
    const pv = services.pv
    while (pv.state.running) await new Promise(r => setTimeout(r, 40))
    await pv.run(true)
    while (pv.state.running) await new Promise(r => setTimeout(r, 40))
    return pv.state.result
  }
  // מספר השורות של פסקה בעמודים (בכל הקטעים שלה)
  static linesOf(id) {
    let total = 0
    for (const piece of services.pv.wrap.querySelectorAll('.flow-piece')) {
      if (piece.dataset.flowId !== id) continue
      const rects = []
      const w = document.createTreeWalker(piece, NodeFilter.SHOW_TEXT),
        r = document.createRange()
      let n
      while ((n = w.nextNode())) {
        if (n.parentElement.closest('figure,.nmark')) continue
        r.selectNodeContents(n)
        rects.push(...[...r.getClientRects()].filter(q => q.width > 0 && q.height > 0))
      }
      if (!rects.length) continue
      const hs = rects.map(q => q.height).sort((a, b) => a - b),
        th = hs[hs.length >> 1] * 0.5
      let last = -Infinity
      for (const y of rects.map(q => (q.top + q.bottom) / 2).sort((a, b) => a - b))
        if (y - last > th) {
          total++
          last = y
        }
    }
    return total
  }

  // צמצום (dir=-1) עד שהפסקה קצרה בשורה, או ריווח (dir=1) עד שהיא ארוכה בשורה – בעימוד האמיתי
  static async fit(dir) {
    const b = Polish.block()
    if (!b || !b.node.attrs.id) {
      services.toast('הציבו את הסמן בפסקה')
      return
    }
    const id = b.node.attrs.id,
      start = b.node.attrs.track || 0
    services.toast(dir < 0 ? 'מחפש צמצום שחוסך שורה…' : 'מחפש ריווח שמוסיף שורה…')
    await Polish.layout()
    const base = Polish.linesOf(id)
    if (!base) {
      services.toast('הפסקה לא נמצאה בעמודים (פתחו את תצוגת העמודים)')
      return
    }
    let found = null
    for (let t = start + dir * 3; t >= TRACK_MIN && t <= TRACK_MAX; t += dir * 3) {
      Polish.setById(id, t, true)
      await Polish.layout()
      const n = Polish.linesOf(id)
      if (dir < 0 ? n < base : n > base) {
        found = t
        break
      }
    }
    Polish.setById(id, start, true)
    if (found == null) {
      services.toast(dir < 0 ? 'גם צמצום של 4% לא חוסך שורה בפסקה הזו' : 'גם ריווח של 4% לא מוסיף שורה')
      return
    }
    Polish.setById(id, found, false)
    services.toast(
      `${dir < 0 ? 'צומצם' : 'רווח'} ל־${found > 0 ? '+' : ''}${found} – הפסקה ${dir < 0 ? 'קצרה' : 'ארוכה'} בשורה`
    )
  }
  static setById(id, track, temp) {
    const v = docState.view
    let pos = null
    v.state.doc.forEach((n, p) => {
      if (n.attrs.id === id) pos = p
    })
    if (pos == null) return
    const node = v.state.doc.nodeAt(pos)
    const tr = v.state.tr.setNodeMarkup(pos, null, { ...node.attrs, track: track || null })
    if (temp) tr.setMeta('addToHistory', false)
    v.dispatch(tr)
  }

  // נעילת העמוד שבו הסמן: העמוד הבא יתחיל תמיד באותה פסקה, גם כשמוסיפים טקסט לפניה
  static async lockPage() {
    const b = Polish.block()
    if (!b) {
      services.toast('הציבו את הסמן בפסקה שבעמוד')
      return
    }
    await Polish.layout()
    const pages = [...services.pv.wrap.querySelectorAll('.page')]
    const pi = pages.findIndex(p => p.querySelector(`[data-bid="${b.node.attrs.id}"]`))
    if (pi < 0) {
      services.toast('הפסקה לא נמצאה בעמודים')
      return
    }
    const next = pages[pi + 1]
    const first =
      next &&
      [...next.querySelectorAll('.flow-piece')].find(
        x => !x.closest('.flow-notesbox,.flow-margin,.flow-floats') && !x.querySelector('.flow-note')
      )
    if (!first) {
      services.toast('אין עמוד אחרי העמוד הזה')
      return
    }
    const id = first.dataset.flowId,
      mid = +first.dataset.from > 0
    const v = docState.view
    let pos = null
    v.state.doc.forEach((n, p) => {
      if (n.attrs.id === id) pos = p
    })
    const node = pos != null && v.state.doc.nodeAt(pos)
    if (!node || !('breakBefore' in node.attrs)) {
      services.toast('אי אפשר לנעול כאן (העמוד הבא מתחיל בטבלה או ברשימה)')
      return
    }
    v.dispatch(v.state.tr.setNodeMarkup(pos, null, { ...node.attrs, breakBefore: 'lock' }))
    services.toast(`עמוד ${pi + 1} ננעל${mid ? '. הפסקה שהתפצלה בסופו עברה כולה לעמוד הבא' : ''}`)
  }
  static unlockAll() {
    const v = docState.view,
      tr = v.state.tr
    let n = 0
    v.state.doc.forEach((node, p) => {
      if (node.attrs.breakBefore === 'lock') {
        tr.setNodeMarkup(p, null, { ...node.attrs, breakBefore: null })
        n++
      }
    })
    if (n) v.dispatch(tr)
    services.toast(n ? `שוחררו ${n} נעילות` : 'אין עמודים נעולים')
  }
  // ניקוי כל הליטוש מהפסקה, או מכל החיבור
  static clear(all) {
    const v = docState.view,
      tr = v.state.tr,
      reset = { breakBefore: null, keepTogether: null, nudge: null, track: null }
    if (!all) return Polish.set(reset)
    let n = 0
    v.state.doc.forEach((node, p) => {
      if (
        'breakBefore' in node.attrs &&
        (node.attrs.breakBefore || node.attrs.keepTogether || node.attrs.nudge || node.attrs.track)
      ) {
        tr.setNodeMarkup(p, null, { ...node.attrs, ...reset })
        n++
      }
    })
    if (n) v.dispatch(tr)
    services.toast(n ? `הליטוש הוסר מ־${n} פסקאות` : 'אין ליטוש בחיבור')
  }
}
