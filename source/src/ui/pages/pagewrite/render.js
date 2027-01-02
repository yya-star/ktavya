// שיטות של PageWrite (דפי הכתיבה), לפי נושא. המחלקה עצמה ב־pagewrite.js מצרפת את כל החלקים (composeParts).
// ציור העמודים: שורות ביאור, כותרות, קטעים חתוכים (כותרות הצד ב־sides.js).
import { TextSelection } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { DOMSerializer } from 'prosemirror-model'
import { schema } from '../../../doc/schema.js'
import { docState } from '../../../ctx/doc.js'
import { el } from '../../../util.js'
import { closeNote } from '../../../editor/notes.js'
import { decorateRule, ruleStyle } from '../../../doc/notelook.js'
import { pwKey, headRows, ownRow } from './shared.js'
import { NotesAcc } from './notesacc.js'
import { printLayoutOn, bottomOrder } from '../printlayout.js'
import { runningHeads, bottomNumber, titlePages, writingNumbers } from './heads.js'
import { fillPlRefs } from './refs.js'
import { mirrorIndents } from './mirror.js'
import { drawSheets } from './sheets.js'
import { headCopy } from './headrep.js'
import { closeSpans, spanBreaks } from './spanrows.js'
import { alignHeights } from './valign.js'
import { hfEdges } from '../../../doc/hfedges.js'
import { hfFontStyle } from '../../../doc/headers.js'
import { zoneSig, zoneSpans } from '../../../layout/hfzones.js'
import { setSize } from './pagesizes.js'
import { sideMeasure, startKey } from './colflow.js'
import { balanceCols, knownRules, BIG_DOC_PAGES } from './colbal.js'
import { markGroup, GROUPS, noteGroup } from '../../../editor/notes/groups.js'
import { colsAt } from './cols.js'

// השורה הנסתרת שלפני גבול עמוד בתוך פסקה (pw-cspc) הייתה תופסת שורה שלמה בסוף הטור האחרון, והטור היה נראה קצר.
// בפסקה הזו גובה השורה עובר מהפסקה לטקסט שבה, והשורה הנסתרת – שאין בה טקסט – בלי גובה.
// line – גובה השורה של הפסקה, שנמדד במצב מדידה (measure.js): על המסך הוא כבר 0
function freeLine(decos, view, { pos, line }) {
  const $p = view.state.doc.resolve(pos)
  if ($p.depth < 1 || !$p.parent.isTextblock) return
  const from = $p.before(),
    style = `--pw-lh:${line.px.toFixed(2)}px;--pw-lr:${line.ratio.toFixed(4)}em`
  decos.push(Decoration.node(from, $p.after(), { class: 'pw-cinp', style }))
  decos.push(Decoration.inline($p.start(), $p.end(), { class: 'pw-cinl' }))
}

export class PWRender {
  // ---------- שורת ביאור (סטטית או עורך חי) ----------
  ser() {
    if (this.serializer) return this.serializer
    const nodes = { ...DOMSerializer.nodesFromSchema(schema) }
    nodes.note = n => {
      const label = docState.labels.get(n.attrs.id)
      const content =
        docState.meta.settings.showNestedOnWritingPages === true && !ownRow(n.attrs.sys)
          ? el('span', { class: 'pw-nested-text' }, ' (', this.ser().serializeFragment(n.content), ')')
          : null
      return el(
        'span',
        { class: 'nref pw-nested', 'data-sys': n.attrs.sys, 'data-nid': n.attrs.id },
        el('span', { class: 'nl' }, label?.mark || '◦'),
        content
      )
    }
    return (this.serializer = new DOMSerializer(nodes, DOMSerializer.marksFromSchema(schema)))
  }
  staticContent(node) {
    const frag = this.ser().serializeFragment(node.content)
    return frag.childNodes.length ? frag : el('span', { class: 'pw-empty' }, 'ביאור ריק')
  }
  // measureOnly=true: אלמנט חד־פעמי למדידה
  buildRow(n, persist = true) {
    if (persist && this.rows.has(n.id)) return this.rows.get(n.id)
    const lab = el(
      'button',
      { type: 'button', class: 'pw-lab', title: 'חזרה לציון בגוף החיבור', 'aria-label': 'חזרה לציון בגוף החיבור' },
      this.labelOf(n) || '↩'
    )
    const txt = el('div', { class: 'pw-txt ky-doc', dir: 'rtl' }, this.staticContent(n.node))
    if (docState.sys(n.sys)?.smartIndent) {
      txt.classList.add('smart-indent')
      const indent = this.indentCache.get(n.node)
      if (indent != null) txt.style.setProperty('--ky-indent', indent + 'px')
    }
    const row = {
      id: n.id,
      el: el('div', { class: 'pw-row', 'data-nid': n.id, 'data-sys': n.sys }, lab, txt),
      lab,
      txt,
      node: n.node,
      labText: lab.textContent
    }
    if (persist) {
      lab.addEventListener('mousedown', e => e.preventDefault())
      lab.addEventListener('click', e => {
        e.preventDefault()
        e.stopPropagation()
        if (this.live?.row === row) closeNote(this.live)
        else {
          const pos = this.posOf(n.id)
          if (pos == null) return
          this.unmount()
          const v = docState.view
          v.dispatch(
            v.state.tr
              .setSelection(TextSelection.near(v.state.doc.resolve(pos + v.state.doc.nodeAt(pos).nodeSize)))
              .scrollIntoView()
          )
          v.focus()
        }
      })
      row.el.addEventListener('mousedown', e => {
        if (e.button !== 0 || lab.contains(e.target)) return
        if (row.live && row.txt.contains(e.target)) return
        e.preventDefault()
        e.stopPropagation()
        this.mount(row, { x: e.clientX, y: e.clientY })
      })
      this.rows.set(n.id, row)
    }
    return row
  }
  updateRow(row, n) {
    row.el.dataset.sys = n.sys
    const lt = this.labelOf(n)
    if (lt !== row.labText) {
      row.lab.textContent = lt
      row.labText = lt
    }
    if (row.live) return
    const show = docState.meta.settings.showNestedOnWritingPages === true
    if (row.node !== n.node || row.showNested !== show) {
      row.node = n.node
      row.showNested = show
      row.txt.replaceChildren(this.staticContent(n.node))
    } else if (n.node.childCount > 1)
      // הביאור לא השתנה, אבל המספר של ציון שבתוכו יכול להשתנות כשנוסף ביאור לפניו
      for (const e of row.txt.querySelectorAll('.pw-nested')) {
        const mark = docState.labels.get(e.dataset.nid)?.mark || '◦'
        if (e.firstElementChild.textContent !== mark) e.firstElementChild.textContent = mark
      }
  }
  buildHead(sysId, settings) {
    const s = docState.sys(sysId)
    const sep = el('div', { class: 'pw-sep', 'data-k': ruleStyle(docState.meta, sysId) })
    decorateRule(sep, s)
    // בתצוגת דפים שם המערכת מופיע על קו המפריד (כשאין למפריד טקסט משלו). בהדפסה – רק לפי "טקסט במפריד".
    const onLine = settings.pwTitles !== false && !s.sepLabel
    const head = el(
      'div',
      { class: 'pw-shead' + (s.sepLabel ? ' has-label' : '') + (onLine ? ' name-on-line' : '') },
      sep
    )
    markGroup(head, s)
    head.title = GROUPS[noteGroup(s)].tip // הקבוצה (התג ב־CSS, בלי לשנות את הטקסט)
    if (settings.pwTitles !== false) {
      const name = el('span', { class: 'pw-sname', title: 'לחיצה לשינוי שם המערכת' }, s.name)
      const menu = el('button', { class: 'pw-smenu', title: 'מפריד וכותרות', 'aria-label': 'המפריד של ' + s.name }, '⋯')
      if (onLine) {
        sep.classList.add('sep-label')
        name.classList.add('sep-text')
        sep.replaceChildren(el('i'), name, el('i'), menu)
      } else head.append(el('div', { class: 'pw-stitle' }, name, menu))
      name.addEventListener('mousedown', e => {
        if (e.button !== 0) return
        e.stopPropagation()
        if (name.isContentEditable) return
        e.preventDefault()
        this.editName(name, sysId)
      })
      menu.addEventListener('mousedown', e => {
        e.preventDefault()
        e.stopPropagation()
      })
      menu.onclick = () => this.sepMenu(menu, sysId)
    }
    return head
  }

  // ---------- ציור ----------
  pageEl(uid) {
    if (this.pageEls.has(uid)) return this.pageEls.get(uid)
    const fill = el('div', { class: 'pw-fill', title: 'לחיצה: סוף הטקסט בעמוד' })
    const notesBox = el('div', { class: 'pw-notes' })
    const num = el('span', { class: 'pw-num' })
    const foot = el('div', { class: 'pw-foot' }, num)
    const gap = el('div', { class: 'pw-gap' })
    const top = el('div', { class: 'pw-top', title: 'לחיצה: תחילת העמוד' })
    const endBox = el('div', { class: 'pw-endbox', hidden: true }) // הערות סיום אחרי הטקסט
    const p = {
      uid,
      el: el('div', { class: 'pw-end' }, endBox, fill, notesBox, foot, gap, top),
      endBox,
      fill,
      notesBox,
      num,
      foot,
      gap,
      top,
      sig: null
    }
    const pg = () => this.pageByUid?.get(uid)
    fill.addEventListener('mousedown', e => {
      e.preventDefault()
      this.toBody(pg(), -1)
    })
    foot.addEventListener('mousedown', e => {
      e.preventDefault()
      this.toBody(pg(), -1)
    })
    top.addEventListener('mousedown', e => {
      e.preventDefault()
      this.toBody(pg(), 1)
    })
    gap.addEventListener('mousedown', e => e.preventDefault())
    this.pageEls.set(uid, p)
    return p
  }

  render(pages, g, sides, settings, fresh) {
    const view = docState.view
    const hadFocus = this.live?.innerView?.hasFocus()
    // בפריסת הדפסה הערות השוליים תמיד הכי למטה
    const sysOrder = printLayoutOn() ? bottomOrder(docState.meta.systems) : docState.meta.systems.map(s => s.id)
    const seen = new Set()
    const all = !this.renderedSig || this.renderedSig !== this.sysSig('', settings) + sysOrder.join(',')
    this.renderedSig = this.sysSig('', settings) + sysOrder.join(',')
    const header = docState.meta.word ? '' : settings.standardHeader || ''
    // בפריסת הדפסה הכותרת הרצה ומספר העמוד לפי הגדרות העמוד של החיבור (כמו בעימוד הספר ובשמירה ל־Word)
    const printLayout = printLayoutOn()
    this.paper.classList.toggle('pw-pl', printLayout)
    const numbers = printLayout ? writingNumbers(pages, docState.meta, view.state.doc) : null
    this.numbers = numbers // גם לשורת המצב ולמעבר לעמוד (ui/view/pagenow.js)
    const heads = printLayout ? runningHeads(pages, docState.meta, view, numbers) : null,
      bare = titlePages(pages, view.state.doc)
    if (printLayout) this.setHead(this.firstHeader, heads[0], 0)
    else {
      this.firstHeader.textContent = header
      this.firstHeader.hidden = !header
    }
    this.pageByUid = new Map(pages.map(p => [p.uid, p]))
    const acc0 = new NotesAcc(this.lastHeights || { row: new Map(), head: new Map(), pad: 0, lh: 0, rowPad: 0 })
    pages.forEach((pg, k) => {
      const p = this.pageEl(pg.uid)
      p.el.classList.toggle('last', !pg.brk)
      setSize(p.el.style, pg.g)
      setSize(p.top.style, pages[k + 1]?.g || (pg.g && g))
      if (printLayout) this.setHead(p.top, heads[k + 1], k + 1)
      else p.top.textContent = header
      const num = printLayout
        ? pg.brk?.blank || bare.has(k)
          ? ''
          : bottomNumber(docState.meta, k, numbers, !k || !!pages[k - 1].brk?.forced)
        : settings.standardNumbers === false || docState.meta.word
          ? ''
          : String(k + 1)
      if (printLayout && heads[k]?.zones) this.setFootZones(p, heads[k])
      else if (p.zoneSig) {
        p.zoneSig = ''
        p.num.replaceChildren()
      }
      if (!p.zoneSig && p.num.textContent !== num) p.num.textContent = num
      p.num.classList.toggle('pl', printLayout)
      p.num.classList.toggle('outer', printLayout && docState.meta.layout.page.pageNum === 'bottom-outer')
      const font = printLayout ? hfFontStyle(docState.meta.layout.page) : {}
      p.num.style.fontFamily = font.fontFamily || ''
      p.num.style.fontSize = font.fontSize || ''
      for (const n of pg.notes) {
        seen.add(n.id)
        this.updateRow(this.buildRow(n), n)
      }
      for (const n of pg.endList || []) {
        seen.add(n.id)
        this.updateRow(this.buildRow(n), n)
      }
      this.renderEnd(p, pg, sysOrder, settings)
      if (!fresh.has(pg) && !all && p.sig != null) return
      // בלוק הביאורים של העמוד
      const bySys = new Map()
      for (const n of pg.notes) {
        if (!bySys.has(n.sys)) bySys.set(n.sys, [])
        bySys.get(n.sys).push(n)
      }
      const order = [...bySys.keys()].sort((a, b) => sysOrder.indexOf(a) - sysOrder.indexOf(b))
      pg.order = order.flatMap(s => bySys.get(s))
      const isPart = n => !!n.from || n.count != null
      const sig = order
        .map(
          s =>
            this.sysSig(s, settings) +
            ':' +
            bySys
              .get(s)
              .map(
                n =>
                  n.id +
                  (pg.bands ? '#' + n.band + '.' + n.col + '/' + pg.bands[n.band].c : '') +
                  (isPart(n)
                    ? '@' +
                      (n.from || 0) +
                      '+' +
                      n.count +
                      '/' +
                      Math.round(acc0.partH(n, n.from || 0, n.count ?? null)) +
                      '/' +
                      acc0.gap(n)
                    : '')
              )
              .join(',')
        )
        .join(';')
      if (sig !== p.sig) {
        p.sig = sig
        const blocks = keep =>
          order
            .map(s => [s, bySys.get(s).filter(keep)])
            .filter(([, list]) => list.length)
            .map(([s, list]) =>
              el(
                'div',
                { class: 'pw-sys', 'data-sys': s },
                this.buildHead(s, settings),
                ...list.map(n => (isPart(n) ? this.clipEl(n, acc0) : this.wholeEl(n)))
              )
            )
        p.notesBox.replaceChildren(...(pg.bands ? this.noteBands(pg, blocks) : blocks(() => true)))
      }
      p.notesBox.hidden = !pg.notes.length
    })
    for (const uid of [...this.pageEls.keys()]) if (!this.pageByUid.has(uid)) this.pageEls.delete(uid)
    // שורות של ביאורים שנמחקו
    const sideSet = new Set(sides.map(n => n.id))
    for (const [id, row] of this.rows)
      if (!seen.has(id) && !sideSet.has(id)) {
        if (row.live) this.unmount()
        row.el.remove()
        this.rows.delete(id)
      }
    this.pages = pages
    // הגבולות (המפתח לפי זהות העמוד: עמוד שלא השתנה שומר על אותו widget)
    const decos = []
    // כמה גבולות באותו מיקום (עמודי הערות סיום) – הסדר לפי מספר העמוד
    const sideOf = new Map(pages.map((pg, k) => [pg.uid, -1000 + k]))
    const spec = (pg, side) => ({
      key: 'pw' + pg.uid + (pg.brk?.row ? 'r' : ''),
      pwUid: pg.uid,
      side: side < 0 ? sideOf.get(pg.uid) : side,
      marks: [],
      stopEvent: () => true,
      ignoreSelection: true
    })
    // גבול עמוד באמצע פסקה שבטורים – בלוק ברוחב מלא בתוך הפסקה (cin), ולפניו מרווח בגובה 0 שמיישר את השורה שלפניו
    const colInfo = this.colInfo,
      inCols = pos => colsAt(colInfo, pos) > 0, // גם בלוק עם טורים משלו
      aligned = !!colInfo && this.alignCss.has(docState.tab)
    if (colInfo?.fill) this.fillDecos(decos, pages, sideOf, view)
    for (const page of pages)
      if (page.brk) {
        const cin = page.brk.kind === 'inline' && inCols(page.brk.pos)
        if (cin && page.brk.line && !colInfo.fill) freeLine(decos, view, page.brk)
        if (cin)
          decos.push(
            Decoration.widget(page.brk.pos, () => el('span', { class: 'pw-cspc', contenteditable: 'false' }), {
              key: 'pwc' + page.uid,
              side: sideOf.get(page.uid) - 0.5,
              marks: [],
              ignoreSelection: true
            })
          )
        const kind = cin ? 'cin' : page.brk.row ? 'row' : page.brk.kind === 'endpage' ? 'block' : page.brk.kind
        decos.push(
          // המקום מהעורך: הטבלה יכולה להיבנות מחדש אחרי ששינוי לפניה הזיז אותה
          Decoration.widget(page.brk.pos, (_, at) => this.wrap(page.uid, kind, at()), {
            ...spec(page, -1),
            key:
              'pw' +
              page.uid +
              (cin
                ? 'c'
                : page.brk.row
                  ? 'r' + (headRows(view.state.doc, page.brk.pos)?.sig || '')
                  : page.brk.kind === 'endpage'
                    ? 'e'
                    : '')
          })
        )
      }
    const crossed = spanBreaks(decos, view.state.doc, pages)
    const last = pages[pages.length - 1]
    decos.push(
      Decoration.widget(view.state.doc.content.size, () => this.wrap(last.uid, 'end'), {
        ...spec(last, 1),
        key: 'pwend' + last.uid,
        pwUid: null
      })
    )
    // טורים שווים בדיוק – מחושבים רק ב"יישור טורים" (ui/pages/colalign.js); אחרי שינוי בחיבור הכללים נשארים כמו שהם
    const upToDate = aligned && this.alignedDoc === view.state.doc,
      kept = aligned ? this.alignCss.get(docState.tab) : null,
      colRules = colInfo &&
        !colInfo.fill && { ...colInfo, aligned: upToDate, tight: upToDate && this.alignTight, kept },
      balance = ratio => balanceCols(this.balEl, docState.view?.dom, colRules, ratio, pages)
    // כללים שכבר ידועים נכתבים יחד עם הגבולות: אחריהם הדפדפן היה מסדר את כל הדפים פעם נוספת
    const early = knownRules(colRules)
    if (early && this.shown) balance(1)
    view.dispatch(
      view.state.tr.setMeta(pwKey, { set: DecorationSet.create(view.state.doc, decos) }).setMeta('addToHistory', false)
    )
    // קריאות ואחריהן כתיבות: יישור הגבולות לרוחב הדף והמילוי – רק בעמודים חדשים או בגבול חדש
    const ratio = this.ratio(),
      isNew = page => {
        const w = this.pageEls.get(page.uid).el.parentElement
        return !!w && (fresh.has(page) || all || !w.dataset.fixed)
      },
      renewed = new Set(pages.filter(isNew))
    const fix = (from, to) => {
      this.fixEnds(pages.slice(from, to + 1).filter(isNew), g, ratio, page => fresh.has(page) || all)
      this.splitIndents(ratio)
    }
    // כשרק חלק מהעמודים בסידור, כל קבוצה מתוקנת ונמדדת בפעם אחת, אחרי כללי היישור (near.js)
    const near = this.near.on,
      ends = { heights: [], spans: new Map() }
    if (!near) fix(0, pages.length - 1)
    if (!early) balance(ratio)
    if (upToDate) this.alignCss.set(docState.tab, this.balEl?.textContent || '')
    if (near)
      this.near.each(
        pages,
        page => renewed.has(page),
        (from, to) => {
          fix(from, to)
          this.measureEnds(pages, from, to, ratio, ends)
          this.measureSides(sides, from, to)
        }
      )
    // ביאורים בטורים: גם הגובה שלהם ידוע רק אחרי האיזון
    alignHeights(this, pages, g, true)
    if (colInfo || this.noteColsOn) this.colFix(pages, g, ratio, near ? ends : undefined)
    alignHeights(this, pages, g) // הטקסט באמצע העמוד או בתחתיתו
    mirrorIndents(this) // הזחות מראה לפסקה
    closeSpans(this, crossed, ratio)
    drawSheets(this, pages, g, ratio) // שוליים מראה, רקע העמוד ומספרי שורות
    // תוכן עניינים, מפתח והפניות לעמוד לפי דפי הכתיבה (פריסת הדפסה); שינוי בגובה – עימוד חוזר (עד פעמיים)
    if (fillPlRefs(this, numbers)) {
      if ((this.refPasses = (this.refPasses || 0) + 1) <= 2) {
        this.needFull = true
        this.schedule()
      }
    } else this.refPasses = 0
    this.assignHomes()
    this.renderSides(sides, g)
    if (hadFocus && this.live?.innerView && !this.live.innerView.hasFocus()) this.live.innerView.focus()
  }

  // גבולות העמודים ברוחב הדף, והמקום הפנוי שבסוף כל עמוד. recalc – עמוד שהתוכן שלו השתנה
  fixEnds(pages, g, ratio, recalc) {
    const pr = this.paper.getBoundingClientRect(),
      fixes = []
    for (const page of pages) {
      const p = this.pageEls.get(page.uid),
        w = p.el.parentElement
      const r = w.getBoundingClientRect(),
        cs = getComputedStyle(w)
      const rtl = getComputedStyle(w.parentElement || w).direction !== 'ltr'
      const nh =
        (p.notesBox.hidden ? 0 : p.notesBox.getBoundingClientRect().height / ratio) +
        (p.endBox.hidden ? 0 : p.endBox.getBoundingClientRect().height / ratio)
      const inline = w.classList.contains('pw-inline'),
        host = w.parentElement
      fixes.push({
        inline,
        lineW: inline ? host.clientWidth : 0,
        W: r.width / ratio,
        w,
        p,
        pg: page,
        rtl,
        mr: parseFloat(cs.marginRight) || 0,
        ml: parseFloat(cs.marginLeft) || 0,
        dr: (pr.right - r.right) / ratio,
        dl: (r.left - pr.left) / ratio,
        nh,
        recalc: recalc(page)
      })
    }
    for (const f of fixes) {
      // גבול באמצע פסקה מקבל שוליים שליליים בצד הסוף: תיבת השוליים שלו קצרה מעט מהשורה, וכך הוא נכנס גם ליד הזחה של שורה שנייה
      // (תיבה רחבה מהשורה ולו בשבר פיקסל נדחקת אל מתחת לצף). המיקום על המסך לא משתנה.
      // דף בגודל אחר יוצא משני צדי הדף באותה מידה
      const size = f.pg.g || g,
        start = (f.rtl ? f.mr - f.dr : f.ml - f.dl) - (size.W - g.W) / 2
      const endM = f.inline ? Math.min(0, f.lineW - f.W - start - 2) + 'px' : '0px'
      if (f.rtl) {
        f.w.style.marginRight = start + 'px'
        f.w.style.marginLeft = endM
      } else {
        f.w.style.marginLeft = start + 'px'
        f.w.style.marginRight = endM
      }
      f.w.dataset.fixed = '1'
      if (f.recalc || f.pg.fill == null)
        f.pg.fill = Math.max(
          -(f.pg.slack || 0),
          size.contentH - (f.pg.bodyH ?? f.pg.endY - f.pg.y0) - f.nh - (f.pg.headH || 0)
        )
      this.setFill(f.p, f.pg)
    }
  }

  // ---------- מסמך Word בטורים (fillcols.js) ----------
  // הערות של מקטע בטורים: כל הערה בתחתית הטור של הציון שלה
  noteBands(pg, blocks) {
    return pg.bands.flatMap(({ c: cols }, band) => {
      if (cols < 2) return blocks(n => n.band === band)
      const each = Array.from({ length: cols }, (_, k) =>
        el('div', { class: 'pw-ncol' }, ...blocks(n => n.band === band && n.col === k))
      )
      return [el('div', { class: 'pw-ncols', style: { columnGap: this.colInfo.gap + 'mm' } }, ...each)]
    })
  }
  // המעברים בין הטורים: הדפדפן מאזן את הטורים שלפני כל גבול עמוד, ולכן כל מעבר נכפה במקום שחושב
  fillDecos(decos, pages, sideOf, view) {
    const add = (b, cls, side) =>
      decos.push(
        Decoration.widget(b.pos, () => el(b.inline ? 'span' : 'div', { class: cls, contenteditable: 'false' }), {
          key: cls + b.id + (b.inline ? 'i' : ''),
          pwUid: cls === 'pw-cb' || cls === 'pw-cspan' ? b.id : null,
          side,
          marks: [],
          ignoreSelection: true
        })
      )
    for (const pg of pages) {
      const side = (b, k) => sideOf.get(pg.uid) - 0.95 + b.seq / 1000 + k / 10000
      for (const b of pg.colBreaks || []) {
        if (b.line) add(b, 'pw-cspc', side(b, 0))
        // הדפדפן מתעלם ממעבר טור שאין לפניו כלום
        if (b.lead) add(b, 'pw-c0', side(b, 1))
        add(b, 'pw-cb', side(b, 2))
      }
      for (const b of pg.spans || []) add(b, 'pw-cspan', side(b, 0))
    }
    // השורה שלפני מעבר באמצע פסקה אינה סופה, ולכן היא מיושרת לשני הצדדים. פסקה שנחתכת פעמיים מסומנת פעם אחת
    const cut = new Map()
    for (const b of pages.flatMap(pg => [...(pg.colBreaks || []), ...(pg.brk?.kind === 'inline' ? [pg.brk] : [])]))
      if (b.line) cut.set(view.state.doc.resolve(b.pos).start(), b)
    for (const b of cut.values()) freeLine(decos, view, b)
  }
  // המקום הפנוי בעמוד; מתחת לאפס – הערות של טור אחד עולות לצד הטקסט של טור אחר
  setFill(p, pg) {
    p.fill.style.height = Math.max(0, pg.fill) + 'px'
    if (!pg.slack && !p.raised) return
    p.raised = pg.fill < 0
    p.notesBox.style.marginTop = p.raised ? pg.fill + 'px' : ''
    p.notesBox.classList.toggle('pw-over', p.raised)
  }

  // ---------- ביאור שמתחלק בין עמודים ----------
  // כל חלק הוא חלון (.pw-clip) בגובה השורות שלו. בחלון "הבית" נמצאת השורה עצמה (וגם העורך כשעורכים), בשאר – העתק,
  // מוזז למעלה בשורות שכבר הוצגו. כשהסמן עובר לשורה שבחלק אחר, השורה עוברת לחלון ההוא.
  wholeEl(n) {
    const row = this.rows.get(n.id)
    row.el.style.marginTop = ''
    row.homeClip = null
    return row.el
  }
  clipEl(n, acc0) {
    const from = n.from || 0
    const clip = el('div', {
      class: 'pw-clip',
      'data-nid': n.id,
      'data-from': String(from),
      'data-count': n.count == null ? '' : String(n.count)
    })
    clip.style.height = acc0.realH(n, from, n.count ?? null) + 'px'
    // מערכת בטורים: חלון בגובה קבוע אינו מתחלק בין טורי הבלוק, ולכן החלון עצמו בטורים – השורות של החלק
    // ממלאות את הטור הראשון ואחריו את השני, ברוחב כל הבלוק
    const c = acc0.cols(n)
    if (c > 1) {
      clip.classList.add('pw-clip-cols')
      clip.style.height = acc0.colPartH(n, from, n.count ?? null) + 'px'
      clip.style.columnCount = String(c)
      clip.style.columnGap = acc0.gap(n) + 'px'
    }
    if (from) clip.classList.add('pw-cont')
    clip.addEventListener('mousedown', e => {
      const row = this.rows.get(n.id)
      if (!row || (row.el.parentElement === clip && (row.live || e.target.closest('.pw-lab')))) return
      if (e.target.closest('.pw-lab')) {
        e.preventDefault()
        e.stopPropagation()
        row.lab.click()
        return
      }
      e.preventDefault()
      e.stopPropagation()
      this.setHome(row, clip)
      this.mount(row, { x: e.clientX, y: e.clientY })
    })
    return clip
  }
  clipsOf(id) {
    return [...this.paper.querySelectorAll(`.pw-clip[data-nid="${CSS.escape(id)}"]`)].sort(
      (a, b) => a.dataset.from - b.dataset.from
    )
  }
  cloneRow(row, from) {
    const c = row.el.cloneNode(true)
    c.classList.remove('live')
    c.classList.add('pw-clone')
    c.querySelectorAll('[contenteditable]').forEach(x => x.removeAttribute('contenteditable'))
    c.style.marginTop = -(from * (this.lhPx || 0)) + 'px'
    return c
  }
  setHome(row, clip, clips = this.clipsOf(row.id)) {
    if (!clips.includes(clip)) return
    const had = row.live?.innerView?.hasFocus()
    if (row.el.parentElement !== clip) {
      clip.replaceChildren(row.el)
      row.el.style.marginTop = -(+clip.dataset.from * (this.lhPx || 0)) + 'px'
    }
    row.homeClip = clip
    // רק עותק שהשתנה: החלפה בכל העמודים גורמת לדפדפן לסדר מחדש את כל החיבור אחרי כל הקשה
    for (const c of clips) {
      if (c === clip) continue
      const copy = this.cloneRow(row, +c.dataset.from)
      if (c.childNodes.length !== 1 || !copy.isEqualNode(c.firstChild)) c.replaceChildren(copy)
    }
    if (had) row.live.innerView.focus()
  }
  assignHomes() {
    // חיפוש אחד לכל הביאורים: חיפוש לכל ביאור עובר בכל פעם על כל הדפים
    const byNote = new Map()
    for (const c of this.paper.querySelectorAll('.pw-clip')) {
      const id = c.dataset.nid
      if (!byNote.has(id)) byNote.set(id, [])
      byNote.get(id).push(c)
    }
    for (const [id, clips] of byNote) {
      const row = this.rows.get(id)
      if (!row) continue
      clips.sort((a, b) => a.dataset.from - b.dataset.from)
      const home =
        (row.live && row.homeClip && clips.find(c => c.dataset.from === row.homeClip.dataset.from)) || clips[0]
      this.setHome(row, home, clips)
    }
  }
  relocateLive() {
    const noteView = this.live
    if (!noteView?.innerView || !noteView.row.homeClip) return
    const clips = this.clipsOf(noteView.row.id)
    if (clips.length < 2) return
    const ratio = this.ratio(),
      lh = (this.lhPx || 0) * ratio
    if (!lh) return
    let c
    try {
      c = noteView.innerView.coordsAtPos(noteView.innerView.state.selection.head)
    } catch (e) {
      return
    }
    const top = noteView.row.el.getBoundingClientRect().top + ((this.rowPadPx || 0) / 2) * ratio
    const line = Math.floor(((c.top + c.bottom) / 2 - top) / lh)
    const target =
      clips.find(
        k => line >= +k.dataset.from && (k.dataset.count === '' || line < +k.dataset.from + +k.dataset.count)
      ) || (line < 0 ? clips[0] : clips[clips.length - 1])
    if (target !== noteView.row.el.parentElement) {
      this.setHome(noteView.row, target)
      noteView.innerView.focus()
      target.scrollIntoView({ block: 'nearest' })
    }
  }

  // פסקה עם "הזחת שורה שנייה" שגבול העמוד נופל בה אחרי השורה הראשונה: גבול העמוד תופס את מקום השורה השנייה,
  // ולכן תחום ההזחה (typography.js, ‎--ky-s) מתחיל אחריו – בשורה השנייה האמיתית שבראש העמוד הבא.
  // בלי זה הגבול (רחב כמו הדף) לא נכנס ליד ההזחה, נדחק למטה, והעמוד יוצא ארוך מהמחושב.
  splitIndents(ratio) {
    const known = this.indentRules || new Map(),
      rules = new Map()
    for (const w of this.paper.querySelectorAll('p.smart-indent > span.pw-w.pw-inline')) {
      const p = w.parentElement
      if (!p.dataset.bid) continue
      // עמוד שמחוץ לסידור (near.js) נשאר עם הכלל שלו
      if (!w.getClientRects().length) {
        if (known.has(p.dataset.bid)) rules.set(p.dataset.bid, known.get(p.dataset.bid))
        continue
      }
      const lh = parseFloat(getComputedStyle(p).lineHeight) || 0
      const wr = w.getBoundingClientRect(),
        top = (wr.top - p.getBoundingClientRect().top) / ratio
      if (top < lh * 1.88)
        rules.set(
          p.dataset.bid,
          '.pw-on:not(.pw-measure) .ProseMirror [data-bid="' +
            CSS.escape(p.dataset.bid) +
            '"]{--ky-s:calc(1.5lh + ' +
            (wr.height / ratio).toFixed(2) +
            'px)}'
        )
    }
    this.indentRules = rules
    const css = [...rules.values()].join('\n')
    if (this.indentEl && this.indentEl.textContent !== css) this.indentEl.textContent = css
  }

  // כותרת תחתונה בשלושה אזורים במקום מספר העמוד (doc/headers.js)
  setFootZones(p, { zones, page, kinds }) {
    const z = zones.bottom,
      sig = z ? z.join('|') + zoneSig(page, 'bottom', kinds.bottom) : '-'
    if (p.zoneSig === sig) return
    p.zoneSig = sig
    p.num.replaceChildren(...(z ? zoneSpans(z, page, 'bottom', kinds.bottom) : []))
    p.num.classList.toggle('pw-zones', !!z)
  }

  // כותרת רצה בראש עמוד k (פריסת הדפסה): טקסט, ומספר עמוד כשהוא למעלה
  setHead(box, h, k) {
    // כמו ב־Word – ראש הכותרת במרחק הקבוע שלה מקצה הדף (doc/hfedges.js). הגוף מתחיל אחריה (geom), ולכן היא לא עולה עליו
    const P = docState.meta.layout.page,
      top = (hfEdges(P).head * 96) / 25.4,
      font = hfFontStyle(P),
      fontSig = (font.fontFamily || '') + (font.fontSize || '')
    if (h?.zones) {
      const z = h.zones.top
      const sig =
        'z|' + (z ? z.join('|') + zoneSig(h.page, 'top', h.kinds.top) : '-') + '|' + h.rule + '|' + top + '|' + fontSig
      if (box.dataset.sig === sig) return
      box.dataset.sig = sig
      box.hidden = false
      box.replaceChildren(
        ...(z
          ? [
              el(
                'div',
                { class: 'pw-head pw-zones' + (h.rule ? ' rule' : ''), style: { marginTop: top + 'px', ...font } },
                ...zoneSpans(z, h.page, 'top', h.kinds.top)
              )
            ]
          : [])
      )
      return
    }
    const sig = h ? h.text + '|' + h.num + '|' + (h.side || '') + '|' + h.rule + '|' + top + '|' + fontSig : ''
    if (box.dataset.sig === sig) return
    box.dataset.sig = sig
    box.hidden = false
    box.replaceChildren(
      ...(h
        ? [
            el(
              'div',
              { class: 'pw-head' + (h.rule ? ' rule' : ''), style: { marginTop: top + 'px', ...font } },
              ...(h.text || !h.num ? [el('span', {}, h.text)] : []),
              ...(h.num ? [el('span', { class: 'pw-hnum ' + (h.side || '') }, h.num)] : [])
            )
          ]
        : [])
    )
  }

  // הערות סיום של העמוד (אחרי הטקסט), לפי מערכות, עם המפריד של כל מערכת
  renderEnd(p, pg, sysOrder, settings) {
    const list = pg.endList || []
    const sig = list.map(n => n.id).join(',') + '|' + this.renderedSig
    if (p.endSig === sig) return
    p.endSig = sig
    const bySys = new Map()
    for (const n of list) {
      if (!bySys.has(n.sys)) bySys.set(n.sys, [])
      bySys.get(n.sys).push(n)
    }
    const order = [...bySys.keys()].sort((a, b) => sysOrder.indexOf(a) - sysOrder.indexOf(b))
    p.endBox.replaceChildren(
      ...order.map(s =>
        el(
          'div',
          { class: 'pw-sys', 'data-sys': s },
          this.buildHead(s, settings),
          ...bySys.get(s).map(n => this.wholeEl(n))
        )
      )
    )
    p.endBox.hidden = !list.length
  }

  // גובה העמודים from עד to, ו־spans: מראש כל אחד מהם עד ראש העמוד הבא
  measureEnds(pages, from, to, ratio, ends = { heights: [], spans: new Map() }) {
    const { heights, spans } = ends
    let top = from
      ? this.pageEls.get(pages[from - 1].uid).gap.getBoundingClientRect().bottom
      : this.paper.getBoundingClientRect().top
    for (let k = from; k <= to; k++) {
      const p = this.pageEls.get(pages[k].uid)
      if (!p?.el.isConnected) continue
      const next = p.gap.getBoundingClientRect().bottom
      heights[k] = (p.foot.getBoundingClientRect().bottom - top) / ratio
      spans.set(pages[k].uid, (next - top) / ratio)
      top = next
    }
    return ends
  }

  // בטורים הגובה האמיתי של עמוד ידוע רק אחרי האיזון: מתקנים את המילוי, ועמוד שחרג מקבל capCut ועימוד חוזר אחד
  // קודם מודדים את כל העמודים ורק אחר כך כותבים: מדידה אחרי כל כתיבה מחשבת מחדש את פריסת החיבור כולו
  // בכל עמוד, ובחיבור של מאות עמודים זה נמשך דקות. גובה העמוד תלוי רק במילוי שלו, לא בעמודים שלפניו.
  colFix(pages, g, ratio, ends = this.measureEnds(pages, 0, pages.length - 1, ratio)) {
    const { heights, spans } = ends,
      part = !!this.colInfo && (this.colInfo.fill || sideMeasure())
    let over = false,
      first = -1,
      last = -1
    const keys = new Set() // תחילות העמודים שהתיקון שלהם השתנה
    pages.forEach((pg, k) => {
      const p = this.pageEls.get(pg.uid)
      if (heights[k] == null) return
      const d = heights[k] - (pg.g || g).H
      if (Math.abs(d) > 0.5) {
        const fill = (pg.fill || 0) - d,
          least = -(pg.slack || 0)
        // over – גלישה ידועה (שורה אחת שההערות שלה ארוכות מעמוד): פחות מקום לא יעזור לה.
        // גלישה של פחות מחצי פיקסל לא נראית, ועימוד חוזר בגללה לא משנה את העמוד
        if (fill < least - (pg.over || 0) - 0.5) {
          const key = part ? startKey(pages[k - 1]) : k
          keys.add(key)
          this.capCut.set(key, (this.capCut.get(key) || 0) - (fill - least) + 1)
          over = true
          if (first < 0) first = k
          last = k
        }
        const was = pg.fill || 0
        pg.fill = Math.max(least, fill)
        spans.set(pg.uid, spans.get(pg.uid) + Math.max(0, pg.fill) - Math.max(0, was))
        this.setFill(p, pg)
      }
    })
    this.near.settle(pages, spans)
    const big = pages.length > BIG_DOC_PAGES,
      rounds = part ? (big ? 3 : 12) : big ? 1 : 3
    if (over && (this.colFixes = (this.colFixes || 0) + 1) <= rounds) {
      this.capFix = true
      // במדידה בצד – רק העמודים שגלשו ומה שזז אחריהם
      if (part) this.redo = { first, last, keys }
      setTimeout(() => this.paginate(!part), 0)
    } else if (!over) this.colFixes = 0
  }

  wrap(uid, kind, pos) {
    const p = this.pageEl(uid)
    if (kind === 'row') {
      // מספר העמודות האמיתי: colspan גדול מדי מחלק את רוחב הטבלה (table-layout:fixed) בין עמודות ריקות
      // נספר בשורה הראשונה, שבה אין תאים שנמשכים מלמעלה
      let cols = 0
      docState.view.state.doc.resolve(pos).parent.firstChild?.forEach(c => (cols += c.attrs.colspan || 1))
      // גבול עמוד בתוך טבלה – שורת טבלה שבתא שלה (ברוחב 0, כדי לא להרחיב את הטבלה) תיבה ברוחב הדף
      const box = el('div', { class: 'pw-rowbox' }, p.el)
      const td = el('td', { colspan: String(Math.max(1, cols)) }, box)
      // שורת כותרת שחוזרת בראש העמוד הבא (כמו "חזור כשורת כותרת" ב־Word): עותק של שורות הכותרת אחרי הגבול
      const rep = headCopy(pos)
      if (rep) td.append(rep)
      return el('tr', { class: 'pw-w pw-row', contenteditable: 'false' }, td)
    }
    const w = document.createElement(kind === 'inline' ? 'span' : 'div')
    w.className = 'pw-w pw-' + kind
    w.contentEditable = 'false'
    w.dataset.pwUid = String(uid) // לכללי איזון הטורים (colbal.js)
    const size = this.pageByUid?.get(uid)?.g
    if (size) setSize(w.style, size)
    w.append(p.el)
    return w
  }
}
