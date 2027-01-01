// חלונית העימוד בפריסת הדפסה: העמודים כמו שיודפסו. כל עמוד הוא גיליון משלו (printsheet.js), ובו בלוק טורים קטן
// משלו, מיושר בדיוק (sheetalign.js) – בלי לשנות את החיבור ובלי לעמד מחדש את דפי הכתיבה.
// הגבולות בין העמודים – של דפי הכתיבה. אחרי שינוי, כשהעימוד של דפי הכתיבה הסתיים, נבנים מחדש רק הגיליונות של
// עמודים שהתוכן שלהם השתנה (עמוד אחד = אלפיות שנייה). הבנייה במנות קצרות; שינוי בחיבור באמצע עוצר אותה.
// הגדרות › למפתחים › "חלונית העימוד בפריסת הדפסה" (prefs.plPane): 'note' – ההסבר בלבד, כמו קודם.
import { el, MM } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { pwKey } from './pagewrite/shared.js'
import { mirrorShift } from './pagewrite/mirror.js'
import { dressSheet } from './pagewrite/sheets.js'
import { sheetContext, buildSheets } from './printsheet.js'
import { alignSheets } from './sheetalign.js'

const SLICE_MS = 40 // זמן בנייה רצוף (בערך), ואז הדף מגיב (הקלדה, גלילה)

export const plPaneSheets = () => userPrefs.prefs.plPane !== 'note'

// מה שקובע את הגיליון של עמוד: הבלוקים של החיבור שבו (צמתים שלא השתנו נשמרים כמו שהם במסמך החדש), המקום שבו
// הוא מתחיל ונגמר בתוכם, והטקסט של הכותרת, הביאורים ומספר העמוד
function pageSig(pw, doc, k) {
  const pg = pw.pages[k],
    p = pw.pageEls.get(pg.uid)
  const from = k ? (pw.pages[k - 1].brk?.pos ?? 0) : 0
  const to = pg.brk ? pg.brk.pos : doc.content.size
  const sig = []
  const $from = doc.resolve(Math.min(from, doc.content.size))
  let i = $from.index(0),
    off = $from.posAtIndex(i, 0)
  sig.push(from - off)
  let start = off
  while (i < doc.childCount && off < to) {
    const n = doc.child(i++)
    sig.push(n)
    start = off
    off += n.nodeSize
  }
  sig.push(to - start)
  const header = k ? pw.pageEls.get(pw.pages[k - 1].uid).top : pw.firstHeader
  sig.push(
    header?.textContent || '',
    p.num.textContent,
    p.notesBox.textContent,
    p.endBox.hidden ? '' : p.endBox.textContent,
    mirrorShift(docState.meta, k)
  )
  return sig
}

const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i])

export class PrintPane {
  /** @param {HTMLElement} wrap המקום של העמודים בחלונית; @param {() => void} placed אחרי שנוספו גיליונות (גודל לפי הזום) */
  constructor(wrap, placed) {
    this.wrap = wrap
    this.placed = placed
    this.sheets = [] // לכל עמוד: { sig, shell, sheet }
    this.global = ''
    this.meta = 0
    this.job = 0
    this.zoom = 1 // הזום של החלונית (pageview.js)
    // מקום הבנייה: בדף ולא מוסתר (המיקומים נמדדים), מחוץ לחלון, בלי זום
    this.host = el('div', { class: 'pl-sheets-build', 'aria-hidden': 'true' })
    events.on('meta', () => this.meta++)
    events.on('sheets-drawn', () => this.dress())
    // רק גיליונות שליד החלק הנראה של החלונית נמצאים בדף; השאר בנויים ושמורים בצד. כל שינוי בגיליונות הסגנונות
    // (למשל בכל עימוד של דפי הכתיבה) מחשב מחדש את העיצוב של כל מה שבדף – ובחיבור גדול מאות גיליונות הכפילו את הזמן
    this.sheetOf = new WeakMap()
    this.seen = new IntersectionObserver(
      list => {
        for (const e of list) {
          const sheet = this.sheetOf.get(e.target)
          if (!sheet) continue
          if (e.isIntersecting && !sheet.isConnected) {
            sheet.style.transform = 'scale(' + this.zoom + ')'
            e.target.prepend(sheet)
          } else if (!e.isIntersecting && sheet.isConnected) sheet.remove()
        }
      },
      { rootMargin: '1500px 0px' }
    )
  }
  /** הגיליון של העמוד k (גם כשאינו בדף) */
  sheet(k) {
    return this.sheets[k]?.sheet || null
  }
  /** הרקע ומספרי השורות, גם בגיליון שהתוכן שלו לא השתנה (שינוי ברקע, או מספור שזז בגלל עמוד קודם) */
  dress() {
    this.sheets.forEach((s, k) => s && services.pageWrite.pages[k] && dressSheet(services.pageWrite, k, s.sheet))
  }
  reset() {
    this.job++
    this.sheets = []
    this.global = ''
  }
  get count() {
    return this.sheets.length
  }
  /** העימוד של דפי הכתיבה עדכני – אפשר לבנות ממנו */
  ready() {
    const pw = services.pageWrite,
      view = docState.view
    return !!(pw?.active && pw.pages.length && view && pw.doc0 === view.state.doc && !pwKey.getState(view.state)?.dirty)
  }
  /** מעדכן את הגיליונות. מחזיר false כשדפי הכתיבה עוד לא מוכנים (יקרא שוב אחרי העימוד הבא) */
  async update() {
    if (!this.ready()) return false
    const pw = services.pageWrite,
      view = docState.view,
      doc = view.state.doc
    const job = ++this.job
    // שינוי שחל על כל העמודים: גאומטריה, טורים, סגנונות, הכללים של "יישור טורים" בדפי הכתיבה
    const global = [pw.gsig, pw.colSig, pw.renderedSig, pw.balEl?.textContent, this.meta].join('|')
    if (global !== this.global || this.tab !== docState.tab) {
      for (const s of this.sheets) s?.shell.remove()
      this.seen.disconnect()
      this.sheets = []
      this.global = global
      this.tab = docState.tab
    }
    if (!this.host.isConnected) document.body.append(this.host)
    // החלונית הציגה בינתיים משהו אחר (עימוד תורני, ההסבר, חיבור אחר)
    if (!this.sheets[0]?.shell.isConnected) {
      this.seen.disconnect()
      this.sheets = []
      this.wrap.replaceChildren()
    }
    const t0 = performance.now()
    const todo = []
    for (let k = 0; k < pw.pages.length; k++) {
      const sig = pageSig(pw, doc, k)
      if (!same(this.sheets[k]?.sig, sig)) todo.push({ k, sig })
    }
    for (const s of this.sheets.splice(pw.pages.length)) {
      this.seen.unobserve(s.shell)
      s.shell.remove()
    }
    // במנות: כל מנה – קריאה מדפי הכתיבה, בנייה, מדידה ויישור לכל העמודים שבה יחד; בין המנות הדף מגיב
    let size = 4,
      done = 0
    while (done < todo.length) {
      if (done) {
        await new Promise(r => setTimeout(r, 0))
        if (job !== this.job || !this.ready() || view.state.doc !== doc) return true // נבנה שוב אחרי העימוד הבא
      }
      const t = performance.now()
      const part = todo.slice(done, done + size)
      const shells = this.build(
        sheetContext(pw),
        part.map(x => x.k)
      )
      part.forEach(({ k, sig }, i) => {
        const old = this.sheets[k]?.shell,
          shell = shells[i]
        if (old?.isConnected) {
          this.seen.unobserve(old)
          old.replaceWith(shell)
        } else this.wrap.append(shell)
        this.sheets[k] = { sig, shell, sheet: this.sheetOf.get(shell) }
        this.seen.observe(shell)
      })
      done += part.length
      const ms = performance.now() - t
      size = Math.max(1, Math.min(40, Math.round((size * SLICE_MS) / Math.max(1, ms))))
    }
    if (pw.lineLabels) this.dress()
    this.last = { built: todo.length, total: pw.pages.length, ms: Math.round(performance.now() - t0) }
    if (todo.length) this.placed()
    return true
  }
  build(ctx, indices) {
    const P = ctx.P
    // עמוד שחורג מהגיליון – במקומו ההודעה
    const failed = (k, e) =>
      el('div', { class: 'standard-print-shell' }, el('article', { class: 'standard-sheet pl-sheet-error' }, e.message))
    // אחרי "יישור טורים" הכללים שלו חלים גם כאן, כמו בהדפסה (colbal.js), והגיליון לא מיושר שוב בדרך אחרת
    const aligned = services.pageWrite.alignCss.has(docState.tab)
    const inner = buildSheets(ctx, indices, this.host, 'pw-pane-cols' + (aligned ? ' pw-print-cols' : ''), failed)
    // כמה כל זרימה יכולה להתארך: עד הביאורים / הערות הסיום, ולכל היותר עד השוליים התחתונים
    const flows = [],
      rooms = []
    for (const s of inner) {
      const flow = s.querySelector('.pw-pane-cols')
      if (!flow) continue
      const sheet = s.firstElementChild.getBoundingClientRect()
      let limit = sheet.top + ctx.geom.H - ctx.geom.bottom
      for (const a of s.querySelectorAll('.pw-print-area'))
        if (!a.querySelector('.pw-running-print')) limit = Math.min(limit, a.getBoundingClientRect().top)
      flows.push(flow)
      rooms.push(limit - flow.getBoundingClientRect().bottom)
    }
    if (!aligned) alignSheets(flows, rooms)
    return inner.map((s, i) => {
      const sheet = s.firstElementChild,
        k = indices[i]
      // בחלונית – בפיקסלים (הזום של החלונית: sheet-shell, pageview.js); הגיליון נכנס לדף כשהוא קרוב לחלק הנראה
      Object.assign(sheet.style, { width: P.w * MM + 'px', height: P.h * MM + 'px' })
      sheet.remove()
      const shell = el(
        'div',
        {
          class: 'sheet-shell pl-shell',
          'data-page': String(k),
          'data-w': String(P.w * MM),
          'data-h': String(P.h * MM)
        },
        el('div', { class: 'page-num-tag', style: { right: '0' } }, 'עמ׳ ' + (k + 1))
      )
      this.sheetOf.set(shell, sheet)
      s.remove()
      return shell
    })
  }
}
