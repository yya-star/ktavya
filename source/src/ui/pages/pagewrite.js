// @ts-check
// תצוגת דפים לכתיבה.
// הגוף נשאר עורך אחד. כל גבול עמוד הוא widget אחד (.pw-w) שמכיל את סוף העמוד: מילוי, בלוק הביאורים של העמוד
// (כל מערכת בבלוק משלה, ביאור מתחת לביאור, הכול ניתן לעריכה), השוליים התחתונים, רווח בין עמודים והשוליים העליונים של הבא.
// כותרות צד (תפקיד side) מוצגות בשוליים החיצוניים מול השורה שלהן.
import { spacingCss } from '../../doc/spacing.js'
import { writingLast } from '../../doc/lastlines.js'
import { DecorationSet } from 'prosemirror-view'
import { cssFont } from '../../doc/schema.js'
import { docState } from '../../ctx/doc.js'
import { wordPagesOn } from '../wordpages/index.js'
import { userPrefs } from '../../ctx/prefs.js'
import { editorHooks } from '../../ctx/editor.js'
import { events } from '../../ctx/events.js'
import { el, composeParts } from '../../util.js'
import { pwKey, MM, topNotes, carrySig, noteCols, noteGapsPx } from './pagewrite/shared.js'
import { PWMeasure } from './pagewrite/measure.js'
import { PWFill } from './pagewrite/fillcols.js'
import { PWSides } from './pagewrite/sides.js'
import { installSideEdge } from './pagewrite/sideedge.js'
import { PWRender } from './pagewrite/render.js'
import { PWLive } from './pagewrite/live.js'
import { PWMargin } from './pagewrite/margin.js'
import { NearPages } from './pagewrite/near.js'
import { printLayoutOn } from './printlayout.js'
import { SMALL_DOC_SIZE } from '../shell/docview-state.js'
import { hfEdges, bodyMargins } from '../../doc/hfedges.js'
import { tallZones } from '../../doc/headers.js'
import { headPages, zonesHeight } from '../../layout/hfzones.js'
import { currentCols, colsCss, colRows, makeEffY, refreshCols } from './pagewrite/cols.js'
import { measureTables } from './pagewrite/coltables.js'
import { exactCols, exactOver, settlePage, startCap } from './pagewrite/exactfit.js'
import { fillBlank } from './pagewrite/fillblank.js'
import { forgetLines } from './pagewrite/linenums.js'
import { forgetSizes, pageSizes, setSize } from './pagewrite/pagesizes.js'
import { redrawSheets } from './pagewrite/sheets.js'
import { ColFlow, sameKinds, sideMeasure, startKey, moveCaps } from './pagewrite/colflow.js'
// כאן הליבה (מחזור החיים והעימוד). שאר השיטות בקבצים לפי נושא בתיקייה pagewrite/, ומצטרפות למחלקה בסוף הקובץ.
export { pwKey, pageWritePlugin, PW_SEPS } from './pagewrite/shared.js'

export class PageWrite {
  constructor(ws) {
    this.ws = ws
    this.paper = ws.paper
    this.active = false
    this.pageEls = new Map() // אלמנט קבוע לכל עמוד (לפי זהות העמוד)
    this.uidSeq = 0
    this.needFull = true
    this.imagesWait = false // נמדדה תמונה שעוד לא נטענה
    this.rows = new Map() // nid -> { el, lab, txt, node, live }
    this.hcache = new WeakMap() // צומת ביאור -> { key, h }
    this.indentCache = new WeakMap() // צומת ביאור -> רוחב הזחת השורה השנייה (מהמדידה, כדי שהציור יהיה זהה לה)
    this.headCache = new Map()
    this.pages = []
    /** העימוד כפי שהיה ביציאה מהתצוגה: כשדבר לא השתנה מאז, הוא חוזר בלי חישוב @type {any} */
    this.kept = null
    this.live = null // הביאור שנערך עכשיו (אובייקט בצורת NoteView)
    this.npos = new Map()
    this.markW = new Map()
    this.timer = 0
    this.fontsWait = null // ההגדרות של החיבור שהגופנים שלו נטענים עכשיו לפני העימוד
    this.firstHeader = el('div', { class: 'pw-first-header' })
    this.margin = el('div', { class: 'pw-margin', 'aria-label': 'כותרות צד' })
    this.ghost = el('button', { class: 'pw-ghost', title: 'הוספת כותרת צד לשורה זו', tabindex: '-1' }, '+ כותרת צד')
    this.margin.append(this.ghost)
    this.measurer = el('div', { class: 'pw-measurer', 'aria-hidden': 'true' })
    this.probe = el('div', { class: 'pw-probe' })
    this.mnotes = el('div', { class: 'pw-notes' })
    this.measurer.append(this.probe, this.mnotes)
    this.styleEl = el('style', { id: 'pw-css' })
    document.head.append(this.styleEl)
    // הזחת שורה שנייה בפסקה שנחתכת אחרי השורה הראשונה – ההזחה עוברת לשורה שאחרי גבול העמוד
    this.indentEl = el('style', { id: 'pw-indent-css' })
    document.head.append(this.indentEl)
    this.colsEl = el('style', { id: 'pw-cols-css' })
    document.head.append(this.colsEl)
    this.balEl = el('style', { id: 'pw-colbal-css' }) // איזון מדויק של הטורים (pagewrite/colbal.js)
    this.aligning = false // "יישור טורים" רץ עכשיו
    this.alignedDoc = null // החיבור כפי שהיה ב"יישור טורים" האחרון – כדי לשאול לפני הדפסה אם השתנה מאז (ui/pages/colalign.js)
    this.alignTight = false // היישור האחרון מנסה גם בלי שורה בודדת בקצה טור
    // לשונית -> כללי היישור האחרון שלה. אחרי שינוי בחיבור הם נשארים כמו שהם: לא מבוטלים ולא מחושבים מחדש
    this.alignCss = new WeakMap()
    document.head.append(this.balEl)
    this.serializer = null
    events.on('doc', () => {
      this.syncLive()
      this.schedule()
    })
    events.on('meta', () => {
      forgetSizes()
      this.near.release()
      this.kept = null
      this.headsOf = null
      this.forgetHeights()
      this.needFull = true
      this.schedule(30)
    })
    events.on('decor', () => redrawSheets(this))
    events.on('tab', () => {
      forgetSizes()
      this.near.release()
      this.kept = null
      this.unmount()
      this.needFull = true
      this.schedule(30)
    })
    document.fonts?.addEventListener?.('loadingdone', () => {
      // הגופנים האלה כבר היו טעונים בעימוד המלא האחרון
      if (this.pages.length && this.fontsSeen === loadedFonts()) return
      this.needFull = true
      this.schedule(60)
    })
    this.paper.addEventListener(
      'load',
      e => {
        // פסקה שנחתכה מחדש נטענת שוב עם התמונות שלה, והמידות שלהן כבר ידועות
        if (e.target.tagName === 'IMG' && !(this.near.on && !this.imagesWait)) {
          this.kept = null
          this.needFull = true
          this.schedule(60)
        }
      },
      true
    )
    this.installMargin()
    installSideEdge(this)
    this.installArrowWatch()
    this.near = new NearPages(this) // בחיבור גדול בטורים רק העמודים שליד המסך בסידור
  }

  get wanted() {
    if (docState.meta?.leaflet) return false
    if (docState.meta?.word) return !wordPagesOn()
    return userPrefs.prefs.writeLayout === 'pages' && ['write', 'split'].includes(userPrefs.prefs.view)
  }
  // האם ביאור זה נערך בתחתית העמוד (ולא בצורת העריכה הרגילה)
  handles(nv) {
    return this.active && nv.outerView === docState.view
  }

  // נקרא מ־Workspace.applyLayout
  sync() {
    const on = this.wanted
    this.near.release()
    if (on === this.active) {
      if (on) this.schedule(30)
      return
    }
    this.active = on
    this.paper.classList.toggle('pw-on', on)
    this.ws.editorPane.classList.toggle('pw-pane', on)
    if (on) {
      this.paper.append(this.firstHeader, this.margin, this.measurer)
      editorHooks.refreshNodeViews?.()
      // בחיבור גדול כל עימוד מלא נמשך שניות: קודם טוענים את הגופנים, כדי שלא יתעמד שוב כשהם מגיעים
      this.needFull = true
      this.paginate(docState.view?.state.doc.content.size <= SMALL_DOC_SIZE || fontsReady(docState.meta))
    } else {
      const { pages, gsig, colSig, capCut, scale } = this,
        doc = docState.view?.state.doc
      if (pages.length && !this.needFull && !this.redo && !this.imagesWait && doc === this.doc0)
        this.kept = { doc, pages, gsig, colSig, capCut, scale, how: measureWay() }
      this.unmount()
      clearTimeout(this.timer)
      this.firstHeader.remove()
      this.margin.remove()
      this.measurer.remove()
      if (docState.view) docState.view.dispatch(docState.view.state.tr.setMeta(pwKey, { set: DecorationSet.empty }))
      this.pages = []
      this.pageEls.clear()
      this.needFull = true
      editorHooks.refreshNodeViews?.()
    }
  }

  schedule(ms = 350) {
    if (!this.active) return
    clearTimeout(this.timer)
    if (this.cutTouched()) {
      this.cutSince ||= performance.now()
      ms = Math.min(ms, Math.max(CUT_WAIT, this.lastMs || 0))
      // גם בהקלדה רצופה השורה לא נשארת קטועה
      if (performance.now() - this.cutSince > CUT_MOST) ms = 0
    }
    this.timer = setTimeout(() => this.paginate(), ms)
  }
  // השינוי בפסקה שנחתכת בגבול עמוד: עד העימוד הבא הגבול עומד באמצע שורה, ונשארת בסוף העמוד שורה של מילים אחדות
  cutTouched() {
    const view = docState.view,
      st = view && pwKey.getState(view.state)
    if (!st?.dirty || (this.lastMs || 0) > CUT_MOST) return false
    const { doc } = view.state,
      from = Math.max(0, st.dirty.from - 1),
      to = Math.min(st.dirty.to, doc.content.size),
      $to = doc.resolve(to)
    return st.set.find(from, $to.depth ? $to.end(1) : to).some(d => {
      if (d.spec.pwUid == null) return false
      const $p = doc.resolve(d.from)
      return $p.parent.isTextblock && $p.start() <= to && from <= d.from
    })
  }

  // מעבר לעמוד (פריסת הדפסה). עמוד k מתחיל אחרי הרווח שבסוף העמוד הקודם
  pageTop(k) {
    if (k <= 0) return this.paper.getBoundingClientRect().top
    return this.near.on ? this.near.top(k) : this.realTop(k)
  }
  /** מהמסך עצמו, גם בזמן שרק חלק מהעמודים בסידור @param {number} k */
  realTop(k) {
    if (k <= 0) return this.paper.getBoundingClientRect().top
    const prev = this.pages[k - 1] && this.pageEls.get(this.pages[k - 1].uid)
    return prev ? prev.gap.getBoundingClientRect().bottom : null
  }
  gotoPage(k) {
    if (!this.active || !this.pages.length) return
    k = Math.max(0, Math.min(this.pages.length - 1, k))
    const pane = this.ws.editorPane,
      y = this.pageTop(k)
    if (y != null) pane.scrollTop += y - pane.getBoundingClientRect().top - 8
  }
  currentPage() {
    const mid = this.ws.editorPane.getBoundingClientRect().top + 40
    let k = 0
    for (let i = 1; i < this.pages.length; i++) {
      const y = this.pageTop(i)
      if (y != null && y <= mid) k = i
      else break
    }
    return k
  }

  // ---------- גאומטריה ----------
  geom(P = docState.meta?.layout?.page || { w: 210, h: 297, top: 20, bottom: 20, inner: 22, outer: 18 }) {
    // בפריסת הדפסה תוספת הכריכה (gutter) בשוליים הפנימיים, כמו בעימוד הספר
    const g = {
      W: P.w * MM,
      H: P.h * MM,
      top: P.top * MM,
      bottom: P.bottom * MM,
      inn: (P.inner + (printLayoutOn() ? P.gutter || 0 : 0)) * MM,
      out: P.outer * MM
    }
    // בפריסת הדפסה, כמו ב־Word – הכותרת העליונה/התחתונה במרחק שלה מקצה הדף, וכותרת גבוהה דוחפת את הגוף
    if (printLayoutOn()) {
      const e = hfEdges(P),
        cw = g.W - g.inn - g.out,
        hH =
          P.header || P.pageNum?.startsWith('top')
            ? Math.max(this.hfHeight('pw-head rule'), this.zonesHeight('top', cw))
            : 0
      const fH =
        P.pageNum && P.pageNum.startsWith('bottom')
          ? Math.max(this.hfHeight('pw-num pl'), this.zonesHeight('bottom', cw))
          : 0
      const m = bodyMargins(P, hH, fH)
      Object.assign(g, { top: m.top * MM, bottom: m.bottom * MM, head: e.head * MM, foot: e.foot * MM })
    }
    g.contentH = g.H - g.top - g.bottom
    g.cw = g.W - g.inn - g.out
    return g
  }
  // כותרות בכמה שורות, באותיות גדולות או עם תמונה – הגובה של הגבוהה שבהן, גם במקטעים, במ״מ (0 – שורה רגילה)
  zonesHeight(part, width) {
    const { meta, view } = docState,
      doc = view?.state.doc
    if (!doc || !meta.layout.page.hfZones) return 0
    if (this.headsOf?.doc !== doc || this.headsOf.meta !== meta) {
      const pages = headPages(doc, meta),
        sizes = P => [P.hfZones, P.hfFont, P.hfSize, P.hdrFirst, P.hdrDiffOddEven]
      this.headsOf = { doc, meta, pages, sig: pages.some(tallZones) ? JSON.stringify(pages.map(sizes)) : '' }
    }
    const { pages, sig } = this.headsOf
    if (!sig) return 0
    const key = part + '|' + Math.round(width)
    if (this.zoneRoom?.sig !== sig) this.zoneRoom = { sig, heights: new Map() }
    const { heights } = this.zoneRoom
    if (!heights.has(key)) {
      const cls = part === 'top' ? 'pw-head pw-zones rule' : 'pw-num pl pw-zones'
      heights.set(key, zonesHeight(this.paper, pages, part, cls, width, this.ratio()))
    }
    return heights.get(key)
  }
  // גובה הכותרת (או שורת מספר העמוד) במ״מ, לפי העיצוב שלה
  hfHeight(cls) {
    const k = cls
    this.hfH = this.hfH || new Map()
    if (this.hfH.has(k) && this.hfH.get(k) > 0) return this.hfH.get(k)
    const probe = el(
      'div',
      {
        class: cls,
        style: { position: 'absolute', visibility: 'hidden', top: '0', left: '0', width: '100px', margin: '0' }
      },
      'א'
    )
    this.paper.append(probe)
    const h = probe.getBoundingClientRect().height / (this.ratio?.() || 1) / MM
    probe.remove()
    if (document.fonts?.status === 'loaded') this.hfH.set(k, h) // לפני שהגופן נטען – מודדים שוב בפעם הבאה
    return h
  }
  applyGeom(g) {
    const s = this.paper.style
    s.setProperty('--pw-hedge', (g.head ?? 0) + 'px')
    s.setProperty('--pw-fedge', (g.foot ?? 5 * MM) + 'px')
    setSize(s, g)
    this.placeMargin()
    // כתיבה חוזרת של אותם כללים מחשבת מחדש את העיצוב של כל הדף
    const css = this.css()
    if (this.styleEl.textContent !== css) this.styleEl.textContent = css
  }
  css() {
    const P = docState.meta?.styles?.para || {}
    const N = P.note || P[docState.meta?.settings?.defaultStyle] || P.body || { font: 'Frank Ruhl Libre', size: 11 }
    const size = Math.max(9, N.size || 11)
    const out = [
      `.pw-row{font-family:${cssFont(N.font)}, "Noto Serif Hebrew", serif;font-size:${size}pt;line-height:calc(${size}pt * 1.4)}`
    ]
    const gaps = noteGapsPx(),
      last = writingLast(docState.meta || {})
    for (const s of docState.meta?.systems || []) {
      out.push(`.pw-sys[data-sys="${s.id}"],.pw-side[data-sys="${s.id}"]{--nc:${s.color || '#777'}}`)
      // שורה אחרונה במרכז גם בביאור שלא בעריכה (כמו בעורך הביאור); לא משנה את הגובה
      if (s.lastCenter || last) out.push(`:is(.pw-sys,.pw-side)[data-sys="${s.id}"] .pw-txt{text-align-last:center}`)
      // ביאורים בטורים מאוזנים (רק בבלוק שבתחתית העמוד); הכותרת והמפריד מעל כל הטורים
      const c = noteCols(s.id)
      if (c > 1)
        out.push(
          `.pw-notes>.pw-sys[data-sys="${s.id}"]{column-count:${c};column-gap:${gaps(c)}px;orphans:1;widows:1}`,
          `.pw-notes>.pw-sys[data-sys="${s.id}"]>.pw-shead{column-span:all}`
        )
    }
    for (const sec of docState.meta?.layout?.sections || []) {
      const spacing = spacingCss(sec)
      if (spacing.length)
        for (const id of sec.systems || [])
          out.push(`:is(.pw-sys,.pw-side)[data-sys="${id}"] :is(.pw-txt,.ProseMirror){${spacing.join(';')}}`)
      // יישור הביאורים לפי המדור (ברירת מחדל: לשני הצדדים)
      if (sec.align && sec.align !== 'justify')
        for (const id of sec.systems || [])
          out.push(
            `.pw-sys[data-sys="${id}"] .pw-txt,.pw-sys[data-sys="${id}"] .note-editor,.pw-sys[data-sys="${id}"] .ProseMirror{text-align:${sec.align}}`
          )
    }
    return out.join('\n')
  }
  // גובה שורה של הגוף (למרווח הביטחון בטורים)
  bodyLh(pm) {
    // בפסקה שנחתכת בגבול עמוד גובה השורה עובר לטקסט (render.js freeLine)
    const p = [...pm.children].find(e => e.tagName === 'P' && !e.matches('.pw-span, .pw-cinp')) || pm.querySelector('p')
    const v = p ? parseFloat(getComputedStyle(p).lineHeight) : NaN
    return v > 0 ? v : 24
  }
  ratio() {
    const h = this.probe.getBoundingClientRect().height
    this.shown = h > 0
    return h > 0 ? h / 100 : 1
  }

  /** גודל התצוגה. שבירת השורות והשברים של פיקסל תלויים בו, ולכן גם גבול של עמוד יכול לזוז איתו */
  scaleNow() {
    const ratio = this.ratio()
    return this.shown ? ratio + '/' + window.devicePixelRatio : this.scale
  }
  /** גובה של הערות ושל כותרות נשמר בין עימודים. בהגדלה אחרת הוא מתעגל אחרת, ולכן מודדים אותו מחדש */
  forgetHeights() {
    this.headCache.clear()
    this.padH = this.hfH = this.zoneRoom = null
    this.hcache = new WeakMap()
    this.indentCache = new WeakMap()
  }
  /** ההגדלה השתנתה: החלוקה שעל המסך נמדדה בגודל אחר, ובלי עימוד חדש היתה תלויה במה שהיה קודם */
  rescaled() {
    if (this.active && this.pages.length && this.scaleNow() !== this.scale) this.schedule(RESCALE)
  }

  // ---------- מעבר עימוד ----------
  // full: מדידה מלאה (הפעלה, החלפת לשונית, שינוי הגדרות/גופנים). אחרת: מהעמוד שלפני השינוי, ועד שהחלוקה "מתכנסת"
  // (גבול עמוד חדש שווה לגבול ישן ואחריו לא השתנה דבר) – ומשם העמודים הישנים נשארים כמו שהם.
  invalidate() {
    this.kept = null
    this.needFull = true
  }
  /** עמוד שלא השתנה: המקומות שלו אחרי מה שנכתב מאז @param {any} p @param {Map<any, number>} mapped */
  carryPage(p, mapped) {
    if (p.brk) p.brk.pos = mapped.get(p.uid)
    for (const b of [...(p.colBreaks || []), ...(p.spans || [])]) b.pos = mapped.get(b.id) ?? b.pos
    p.notes = p.notes.map(n =>
      this.noteById.has(n.id)
        ? { ...this.noteById.get(n.id), from: n.from, count: n.count, band: n.band, col: n.col }
        : n
    )
  }
  /** מצב ההתחלה של העמוד שאחרי prev, או null @param {any} ctx @param {any} prev @param {Map<any, number>} mapped */
  stateAfter(ctx, prev, mapped) {
    const state = this.stateAt(ctx, prev.brk.kind, mapped.get(prev.uid)),
      co = prev.carryOut
    if (!state || !co) return state
    const now = x => this.noteById.get(x.id),
      n = now(co.n),
      more = co.more?.map(now),
      also = co.also?.map(part => ({ n: now(part.n), from: part.from }))
    if (!n || more?.includes(undefined) || also?.some(part => !part.n)) return null
    return { ...state, carry: { n, from: co.from, ...(more && { more }), ...(also && { also }) } }
  }
  paginate(force = false) {
    clearTimeout(this.timer)
    this.cutSince = 0
    if (!this.active || !docState.view || !docState.meta) return
    // לא באמצע הקלדה מורכבת (IME): הזזת העורך תשבור אותה
    if (docState.view.composing || this.live?.innerView?.composing) {
      this.schedule()
      return
    }
    // הדפדפן טוען גופן רק כשמשהו מוצג בו (למשל הביאורים בתחתית), ואז loadingdone מעמד הכל שוב –
    // בחיבור גדול זה כפל זמן הפתיחה. לכן לפני העימוד המלא הראשון של חיבור – טוענים את הגופנים שהחיבור מזכיר.
    if (!force && this.fontsWait && this.fontsWait === docState.meta) return
    if (!force && this.needFull && this.fontsFor !== docState.meta && document.fonts?.load) {
      const meta = (this.fontsFor = this.fontsWait = docState.meta)
      // הגופנים מחולקים לפי טווחי תווים: עברית, ספרות ופיסוק – וגם מודגש
      const loads = fontSpecs(meta).map(f => document.fonts.load(f, FONT_SAMPLE).catch(() => {}))
      Promise.race([Promise.all(loads), new Promise(r => setTimeout(r, 1500))]).then(() => {
        if (this.fontsWait === meta) this.fontsWait = null
        if (docState.meta === meta) this.schedule(0)
      })
      return
    }
    const view = docState.view,
      doc = view.state.doc
    const pst = pwKey.getState(view.state),
      scale = this.scaleNow()
    if (scale !== this.heightsAt) this.forgetHeights()
    this.heightsAt = scale
    const g = this.geom()
    // טורים בפריסת הדפסה (pagewrite/cols.js): נמדדים בעותק בצד (colflow.js), ולכן אפשר להתחיל מהעמוד ששונה.
    // בהגדרה "כל החיבור" (prefs.colPages) – המדידה בדפים עצמם, ותמיד מלאה: שם שורות הטורים מתאזנות על פני כל הקטע
    let colInfo = currentCols(doc)
    if (printLayoutOn() && measureTables(this, doc, colInfo, g)) {
      refreshCols(view)
      colInfo = currentCols(doc)
      this.needFull = true
    }
    // מסמך Word: מקטעים שהדף שלהם בגודל אחר (pagesizes.js)
    const sized = pageSizes(doc)
    if (this.sized !== sized && (sized || this.sized)) view.updateState(view.state)
    this.sized = sized
    const geometry = [g.W, g.H, g.top, g.bottom, g.inn, g.out, g.head, g.foot]
    if (sized) geometry.push(sized.sig)
    // רוחב הטור בפיקסלים עשוי להשתנות גם כשגודל הדף נשאר זהה.
    const verify = colInfo && userPrefs.prefs.verifyColumns !== false
    const sign = () =>
      verify
        ? JSON.stringify([
            geometry,
            this.ratio(),
            window.devicePixelRatio,
            view.dom.getBoundingClientRect().width,
            loadedFonts(),
            fontSpecs(docState.meta),
            docState.meta.styles,
            docState.meta.settings
          ])
        : geometry.join(',')
    const gsig = sign()
    // מסמך Word: כל טור מתמלא עד סוף העמוד (pagewrite/fillcols.js). נמדד תמיד בצד
    const fills = !!colInfo?.fill,
      side = !!colInfo && (fills || sideMeasure())
    // עמודים שגלשו אחרי הציור (render.js colFix) – מחשבים מהראשון ועד אחרי האחרון
    const redo = side ? this.redo : null
    this.redo = null
    const colSig = colInfo ? colsCss(colInfo) : ''
    let full =
      force ||
      this.needFull ||
      !this.pages.length ||
      gsig !== this.gsig ||
      this.doc0 == null ||
      this.scale !== scale ||
      colSig !== (this.colSig || '') ||
      (!!colInfo && !!pst.dirty && !(side && sameKinds(this.colInfo, colInfo, pst.dirty)))
    if (!full && !pst.dirty && redo == null) return
    if (this.near.on && (full || !this.near.fits)) this.near.release()
    if (full) {
      this.imagesWait = false
      this.fontsSeen = loadedFonts()
      forgetLines()
    }
    const partial = side && !full
    // capCut נשאר כל עוד המסמך והגאומטריה לא השתנו (למשל עימוד מחדש לפני הדפסה)
    const capReset =
      (verify && gsig !== this.gsig) ||
      ((!this.capFix || this.doc0 !== doc) &&
        !partial &&
        (!!pst.dirty || gsig !== this.gsig || colSig !== (this.colSig || '') || this.doc0 !== doc))
    if (colSig !== (this.colSig || '')) {
      this.colsEl.textContent = colSig
      this.colSig = colSig
    }
    this.paper.classList.toggle('pw-cols', !!colInfo)
    this.colInfo = colInfo
    if (capReset || !this.capCut) {
      this.capCut = new Map()
      this.colFixes = 0
    } else if (!this.capFix) this.colFixes = 0
    const fixing = this.capFix
    this.capFix = false
    // חישוב שהתחיל כחלקי ועבר לכל החיבור מתחיל בלי תיקוני גובה, כמו כל חישוב מלא
    const goFull = () => {
      if (partial && !fixing) this.capCut.clear()
      full = true
    }
    const t0 = performance.now()
    this.applyGeom(g)
    const over = Math.max(0, ...(sized?.runs || []).map(r => (r.g.W - g.W) / 2))
    this.paper.style.setProperty('--pw-over', over + 'px')
    // רוחב הדף נקבע רק כאן; הרוחב שלפניו היה גורם לעימוד מלא נוסף בשינוי הבא
    this.gsig = full ? sign() : gsig
    const { kept } = this
    this.kept = null
    const settings = docState.meta.settings || {}
    const sideIds = new Set(docState.meta.systems.filter(s => s.role === 'side').map(s => s.id))
    const all = topNotes(doc)
    this.npos = new Map(all.map(n => [n.id, n.at]))
    this.noteById = new Map(all.map(n => [n.id, n]))
    const notes = all.filter(n => !sideIds.has(n.sys))
    const sides = all.filter(n => sideIds.has(n.sys))
    this.mnotes.style.width = g.W + 'px'
    const heights = this.measureNotes(notes, settings)
    this.lastHeights = heights
    this.noteColsOn = heights.cols.size > 0
    const anchor = this.scrollAnchor()
    const ratio = this.ratio()
    // scroll – הגלילה שלפני המדידה. נכתבת רק אחרי הציור: כתיבה לפניו היתה מסדרת את כל הדפים הישנים פעם נוספת
    const draw = (pages, made, scroll = null) => {
      this.needFull = false
      this.doc0 = doc
      this.scale = scale
      if (scroll == null) this.recordMarks(all, ratio, full)
      this.render(pages, g, sides, settings, new Set(made))
      if (scroll != null) this.ws.editorPane.scrollTop = scroll
      this.restoreAnchor(anchor)
      this.lastMs = performance.now() - t0
      this.lastInfo = { full, from: startPage, fresh: made.length, reused: pages.length - made.length }
      events.emit('pagewrite', { pages: pages.length, ms: this.lastMs })
    }
    let startPage = 0
    if (
      kept?.doc === doc &&
      kept.scale === scale &&
      kept.gsig === this.gsig &&
      kept.colSig === colSig &&
      kept.how === measureWay()
    ) {
      this.capCut = kept.capCut
      this.mnotes.replaceChildren()
      draw(kept.pages, kept.pages)
      this.lastInfo.kept = true
      return
    }
    const base = () => view.dom.getBoundingClientRect().top
    // הערות סיום בפריסת הדפסה – לא בתחתית העמוד אלא אחרי הטקסט, בסוף המקטע או החיבור (measure.js flushEnd)
    const endSys = printLayoutOn()
      ? new Set((docState.meta.layout.sections || []).filter(s => s.position === 'end').flatMap(s => s.systems || []))
      : null
    const endNotes = endSys?.size ? notes.filter(n => endSys.has(n.sys)) : []
    const ctx = {
      view,
      doc,
      ratio,
      g,
      notes: endNotes.length ? notes.filter(n => !endSys.has(n.sys)) : notes,
      endNotes,
      heights,
      rects: new Map(),
      lineCache: new Map(),
      Y: null
    }
    if (endNotes.length && !full) goFull()
    ctx.leaves = this.leaves(doc, printLayoutOn() || !!docState.meta.word, colInfo)
    // הגבולות הישנים אחרי מיפוי דרך השינויים
    const old = this.pages
    const mapped = new Map()
    for (const d of pst.set.find()) if (d.spec.pwUid != null) mapped.set(d.spec.pwUid, d.from)
    const carried = p => this.carryPage(p, mapped)
    let state = null
    // מספור מחדש (ביאור נוסף או נמחק) משנה ציונים בגוף אחרי השינוי; ציון שרוחבו השתנה מסמן גם את הפסקה שלו כמשתנה
    let dirty = pst.dirty ? { ...pst.dirty } : null
    if (!full && redo != null) {
      const start = k => (k > 0 ? mapped.get(old[k - 1]?.uid) : 0)
      const from = start(redo.first),
        to = start(redo.last)
      if (from == null || to == null) goFull()
      else dirty = dirty ? { from: Math.min(from, dirty.from), to: Math.max(to, dirty.to) } : { from, to }
    }
    if (!full && dirty) {
      // ציון שמספרו השתנה נמדד במקומו
      if (all.some(n => this.markW.has(n.id) && this.markW.get(n.id).mark !== (docState.labels.get(n.id)?.mark || '')))
        this.near.release()
      for (const n of all) {
        const m = this.markW.get(n.id),
          mark = docState.labels.get(n.id)?.mark || ''
        if (!m || m.mark === mark) continue
        const w = this.markWidth(n.pos, ratio)
        if (w == null || Math.abs(w - m.w) > 0.05) {
          const $p = doc.resolve(n.pos)
          dirty.from = Math.min(dirty.from, $p.start())
          dirty.to = Math.max(dirty.to, $p.end())
        } else this.markW.set(n.id, { mark, w })
      }
    }
    if (!full) {
      const df = dirty.from
      let k = 0
      for (let j = 0; j < old.length - 1; j++) {
        const b = mapped.get(old[j].uid)
        if (b == null) {
          goFull()
          break
        }
        if (b <= df) k = j + 1
      }
      if (!full) startPage = Math.max(0, k - 1) // גבול שנמחק עם הטקסט: מחשבים הכל מההתחלה
    }
    if (side && !full && pst.dirty) this.capCut = moveCaps(this.capCut, old, mapped, dirty)
    const pane = this.ws.editorPane,
      st = pane.scrollTop
    const reused = new Set()
    let fresh,
      tail = []
    const win = { from: full ? 0 : Math.max(0, startPage - 1), to: full ? old.length : startPage - 1, all: full }
    try {
      if (side) win.all = true
      else if (full) this.paper.classList.add('pw-measure')
      else this.extendWindow(win, old, startPage + 3)
      const b0 = base()
      const rows = colInfo && !side ? colRows(view.dom, colInfo) : null
      ctx.colInfo = colInfo
      ctx.colLh = colInfo && !fills ? this.bodyLh(view.dom) / ratio : 0
      ctx.exact = !!colInfo && !fills && exactCols()
      const measureFrom = pos => {
        ctx.flow?.close()
        const flow = (ctx.flow = new ColFlow(this, view, colInfo, pos))
        ctx.Y = v => flow.Y(v)
      }
      if (side) measureFrom(full || !startPage ? 0 : mapped.get(old[startPage - 1].uid))
      else ctx.Y = colInfo ? makeEffY(rows, b0, ratio) : v => (v - b0) / ratio
      if (!full && startPage > 0) {
        state = this.stateAfter(ctx, old[startPage - 1], mapped)
        if (!state) {
          goFull()
          win.all = true
          ctx.rects.clear()
          ctx.lineCache.clear()
          if (side) measureFrom(0)
          else {
            this.paper.classList.add('pw-measure')
            const b1 = base()
            ctx.Y = v => (v - b1) / ratio
          }
          startPage = 0
        }
      }
      if (!state) {
        const L0 = ctx.leaves[0]
        state = { i: 0, li: 0, y0: L0 ? this.rect(ctx, L0).top - this.rect(ctx, L0).mt : 0 }
      }
      const oldIdx = new Map()
      if (!full)
        old.forEach((p, j) => {
          if (p.brk && j >= startPage) {
            const b = mapped.get(p.uid)
            if (b != null) oldIdx.set(brkKey(p, b), j)
          }
        })
      // אחרי תיקון של עמודים שגלשו: עמוד שמתחיל במקום שבו התחיל, והתיקון שלו לא השתנה, הוא אותו עמוד. קופצים ישר
      // לעמוד הבא שהשתנה, ולא מחשבים שוב את כל מה שביניהם
      const starts = new Map(!full && redo && !pst.dirty ? old.map((_, j) => [startKey(old[j - 1], mapped), j]) : [])
      const skip = key => {
        const k = startPage + fresh.length
        if (starts.get(key) !== k) return false
        let to = k
        while (to < old.length && !redo.keys.has(startKey(old[to - 1], mapped))) to++
        if (to - k < FAR || to === old.length) return false
        const was = { flow: ctx.flow, rects: ctx.rects, lineCache: ctx.lineCache, Y: ctx.Y }
        Object.assign(ctx, { flow: null, rects: new Map(), lineCache: new Map() })
        measureFrom(mapped.get(old[to - 1].uid))
        const then = this.stateAfter(ctx, old[to - 1], mapped)
        if (!then) {
          ctx.flow.close()
          Object.assign(ctx, was)
          return false
        }
        was.flow?.close()
        state = then
        for (const p of old.slice(k, to)) {
          fresh.push(p)
          reused.add(p)
        }
        from = mapped.get(old[to - 1].uid)
        return true
      }
      const dirtyTo = full ? Infinity : dirty.to
      fresh = []
      let guard = 0,
        from = startPage > 0 ? (mapped.get(old[startPage - 1].uid) ?? 0) : 0
      while (state && guard++ < 100000) {
        let page, next, capKey
        if (side) {
          const prev = fresh.at(-1) || (startPage ? old[startPage - 1] : null)
          capKey = startKey(prev, fresh.length ? null : mapped)
          if (skip(capKey)) continue
          ctx.cap = this.capCut.get(capKey) ?? (fills ? 0 : startCap(this, ctx))
        }
        for (let tries = 0; ; tries++) {
          ctx.maxEnd = 0
          ctx.k = startPage + fresh.length
          ;({ page, next } = fills ? this.fillPage(ctx, state) : this.onePage(ctx, state))
          // לפני בדיקת החלון: עמוד שמתמלא קורא גם שורות שאחרי הגבול שלו
          if (!side && !ctx.exact && !docState.meta.word) ({ page, next } = fillBlank(this, ctx, state, { page, next }))
          if (win.all || ctx.maxEnd <= this.windowEndPos(win, old, mapped) || tries > 40) break
          // כל הרחבה מסדרת את הדף שוב, ולכן כששינוי מזיז עמודים רבים החלון גדל פי שניים
          this.extendWindow(win, old, win.to + Math.max(4, win.to - win.from), ctx)
        }
        // הערכה מדויקת בטורים: העמוד נבדק בבלוק טורים משלו; חורג – אותו עמוד שוב עם פחות מקום (exactfit.js)
        if (ctx.exact) {
          ctx.capAdj = 0
          for (let t = 0; t < 4; t++) {
            const over = exactOver(this, ctx, from, page)
            if (over <= 0.5) break
            // ההערכה של העימוד לגובה העמוד יכולה להיות נמוכה מהאמיתי ביותר מהחריגה – אם הגבול לא זז, שורה שלמה
            const was = page.brk?.pos
            ctx.capAdj += over + 0.5
            ;({ page, next } = this.onePage(ctx, state))
            if (page.brk?.pos === was) {
              ctx.capAdj += ctx.colLh
              ;({ page, next } = this.onePage(ctx, state))
            }
          }
          ctx.capAdj = 0
          from = page.brk?.pos ?? from
        } else if (side && !fills) {
          const was = redo?.keys.has(capKey) && old[starts.get(capKey)],
            // cap – התיקון שהעמוד חושב איתו: כשהוא לא השתנה מאז, העמוד לא גלש
            stuck = was && was.cap !== ctx.cap ? { end: mapped.get(was.uid), pads: was.pads } : null
          ;({ page, next } = settlePage(this, ctx, state, { page, next }, from, capKey, stuck))
          from = page.brk?.pos ?? from
        }
        fresh.push(page)
        if (!page.brk) break
        if (!full && page.brk.pos > dirtyTo) {
          const j = oldIdx.get(brkKey(page, page.brk.pos))
          if (j != null && this.tailSame(old, j + 1, heights)) {
            tail = old.slice(j + 1)
            break
          }
        }
        state = next
      }
      // רוחב הציונים נמדד לפני שגבולות העמודים הישנים חוזרים, מאותה סיבה
      if (!colInfo) this.recordMarks(all, ratio, full)
    } finally {
      ctx.flow?.close()
      this.mnotes.replaceChildren()
      this.paper.classList.remove('pw-measure')
      for (const p of this.pageEls.values()) p.el.parentElement?.classList.remove('pw-m')
      if (colInfo || !fresh?.length) pane.scrollTop = st
    }
    tail.forEach(carried)
    old.slice(0, startPage).forEach(carried)
    reused.forEach(carried)
    const pages = [...old.slice(0, startPage), ...fresh, ...tail]
    const made = fresh.filter(p => !reused.has(p))
    draw(pages, made, colInfo ? null : st)
  }
}

const FAR = 4 // עמודים: קפיצה קצרה מזה לא חוסכת, כי העותק למדידה נבנה מחדש
const RESCALE = 600 // אלפיות שנייה בין שינוי ההגדלה לעימוד, כדי לחכות לסוף של צביטה או גרירה במחוון
const CUT_WAIT = 120, // אלפיות שנייה בין ההקלדה לעימוד, כשהיא בפסקה שנחתכת בין עמודים
  CUT_MOST = 500

const FONT_SAMPLE = 'אב 1.,'
const fontSpecs = meta => [...styleFonts(meta)].flatMap(f => [400, 700].map(w => `${w} 16px ${cssFont(f)}`))
// לפי מצב הגופן עצמו: document.fonts.check מחזיר true גם לגופן מוטמע שעוד לא נטען
const fontsReady = meta => {
  const used = styleFonts(meta)
  return [...(document.fonts || [])].every(f => f.status === 'loaded' || !used.has(f.family.replace(/["']/g, '')))
}
// מה שקובע איך העמודים נמדדים ולא רשום בחיבור
const measureWay = () => [loadedFonts(), sideMeasure(), exactCols(), printLayoutOn()].join()
const loadedFonts = () => [...(document.fonts || [])].filter(f => f.status === 'loaded').length

// כל הגופנים שמוזכרים בהגדרות החיבור (סגנונות, מערכות ביאורים – בכל עומק)
function styleFonts(o, out = new Set()) {
  if (o && typeof o === 'object')
    for (const [k, v] of Object.entries(o)) {
      if (k === 'font' && typeof v === 'string' && v) out.add(v)
      else styleFonts(v, out)
    }
  return out
}

// גבול של עמוד, לחיפוש המקום שבו העימוד חוזר להיות כמו שהיה. לעמוד ריק ולעמוד שלפניו אותו מקום בחיבור
const brkKey = (page, pos) => page.brk.kind + (page.brk.blank ? '_' : '') + ':' + pos + carrySig(page.carryOut)

// החלקים: מדידה, כותרות צד, ציור, עריכה חיה, שוליים
composeParts(PageWrite, [PWMeasure, PWFill, PWSides, PWRender, PWLive, PWMargin])
