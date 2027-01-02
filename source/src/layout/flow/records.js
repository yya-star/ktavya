// הפיכת המסמך לקבוצות של רשומות זרימה: גוף כל פסקה וביאוריה לפי נתיב (ימין, שמאל, תחתון, שוליים, סוף)
import { bookColsFor } from '../../doc/sections.js'
import { leadRange, styleOf } from '../../editor/plugins.js'
import { hangOf } from '../../doc/hangindent.js'
import { dressItem, listLabels } from '../../doc/listlabels.js'
import { elem, boundaries, isNested } from './stream.js'
import { Bidi } from '../../editor/bidi.js'
import { sideConf, noteSide, styleSide, decorateRule, ruleStyle } from '../../doc/notelook.js'
import { ctxSpaceMap } from '../../doc/ctxspace.js'
import { applyJoin } from '../../doc/borderjoin.js'
import { headingStart } from '../../doc/pagerules.js'
import { isBeside } from '../../doc/placelook.js'
import { spacingCss } from '../../doc/spacing.js'
import { frozenTable, tableSlice } from '../../doc/tablesize.js'

// מדור "ברצף" (sec.runIn): כל ביאור ממשיך באותה שורה אחרי הקודם, כמו במשנה ברורה. בכל העמוד – לא בשוליים.
// FlowRecords.runIn – הגדרה ב"למפתחים" (layout/adaptive.js); כבוי – כל ביאור בשורה חדשה, כמו קודם
// מדור עם הזחת שורה שנייה או שורה אחרונה במרכז – כל ביאור פסקה משלו, ולכן לא ברצף
const runInSec = (sec, system) =>
  !!sec &&
  !!sec.runIn &&
  sec.position !== 'margin' &&
  sec.position !== 'end' &&
  !sec.indent2 &&
  (!sec.lastCenter || sec.lastCenter === 'run') &&
  !system?.smartIndent &&
  !system?.lastCenter

export class FlowRecords {
  static runIn = false
  static justifyCut = false

  // ctx: {doc, meta, num, ser, sys, sectionFor, template}
  constructor(ctx) {
    Object.assign(this, ctx)
    this.seriesRules =
      !this.meta.layout.body?.laneBySection &&
      this.meta.systems.some(
        s => s.separator || s.ruleWidth || s.ruleColor || s.ruleThickness || s.ruleSpace || s.sepLabel
      )
    this.expected = new Map() // מפתח יחידה → סוף הטווח שלה (לבדיקת הכיסוי בסוף)
    this.listInfo = new Map(listLabels(ctx.doc).map(l => [l.pos, l]))
    this.seq = 0
    this.ctxSpace = ctxSpaceMap(ctx.doc, ctx.meta) // בלי רווח בין פסקאות באותו סגנון
  }

  // רשומה: מפתח, נקודות חיתוך אפשריות, ו־render(from,to) שמצייר קטע
  // float: תמונה בעטיפת טקסט שמצוירת בתחילת הקטע הראשון של הפסקה
  record(n, sec = null, absolute = 0, float = null) {
    const key = n.attrs.id || 'unit-' + ++this.seq,
      ends = boundaries(n)
    this.expected.set(key, ends.at(-1))
    return {
      key,
      ends,
      note: !!sec,
      runIn: FlowRecords.runIn && runInSec(sec, sec && this.sys(n.attrs.sys)),
      attrs: n.attrs,
      render: (from, to) => this.render(n, sec, absolute, ends.at(-1), key, from, to, float)
    }
  }

  render(n, sec, absolute, max, key, from, to, float = null) {
    const box = elem('div', 'flow-piece')
    Object.assign(box.dataset, { flowId: key, from: String(from), to: String(to) })
    const part = n.inlineContent
      ? n.content.cut(Math.min(from, n.content.size), Math.min(to, n.content.size))
      : n.content
    const el = sec ? this.renderNote(n, sec, max, from, to, part) : this.renderBlock(n, absolute, max, from, to, part)
    if (FlowRecords.runIn && runInSec(sec, this.sys(n.attrs.sys))) {
      box.classList.add('runin')
      // קטע שנחתך (ממשיך בעמוד הבא או ברוחב מלא) – השורה האחרונה שלו היא אמצע ביאור ומיושרת לשני הצדדים
      if (!(FlowRecords.justifyCut && to < max)) el.style.textAlignLast = ''
    }
    if (sec && this.seriesRules && sec.position !== 'margin') {
      box.dataset.series = n.attrs.sys
      const rule = elem('div', 'pw-sep series-rule')
      rule.dataset.k = ruleStyle(this.meta, n.attrs.sys)
      decorateRule(rule, this.sys(n.attrs.sys))
      box.append(rule)
    }
    if (float && !from) {
      // התמונה צפה בתחילת הפסקה, והקטע גבוה לפחות כמוה
      const fig = this.ser.serializeNode(float)
      el.prepend(fig)
      el.classList.add('has-float')
      box.classList.add('flow-float')
    }
    box.append(Bidi.isolateDOM(el))
    return box
  }

  renderNote(n, sec, max, from, to, part) {
    const { ser, num } = this
    const system = this.sys(n.attrs.sys),
      p = elem('div', 'flow-note')
    p.dataset.nid = n.attrs.id
    p.style.fontFamily = '"' + String(sec.font).replaceAll('"', '') + '",serif'
    p.style.fontSize = sec.fontSize + 'pt'
    p.style.lineHeight = String(sec.lh || 1.45)
    p.style.cssText += ';' + spacingCss(sec).join(';')
    // הזחת שורה שנייה ושורה אחרונה במרכז – לפי מערכת הביאורים או לפי המדור
    if (!from && (system.smartIndent || sec.indent2)) p.classList.add('smart-indent')
    if (!from && !system.smartIndent && sec.indent2 === 'label') p.dataset.indent = 'label'
    if (to === max && (system.lastCenter || sec.lastCenter)) p.style.textAlignLast = 'center'
    if (!from) {
      const label = num.labels.get(n.attrs.id)?.label
      if (label) p.append(elem('span', 'sl', label + '\u00a0'))
    }
    const lead = leadRange(n, sec.lead === 'words' ? sec.leadN : 0, sec.lead === 'until' ? sec.leadTo || '.' : null)
    const stop = lead ? Math.min(to, lead.to) : from
    if (stop > from) {
      const span = elem('span', 'lead')
      span.append(ser.serializeFragment(n.content.cut(from, stop)))
      p.append(span, ser.serializeFragment(n.content.cut(stop, Math.min(to, n.content.size))))
    } else p.append(ser.serializeFragment(part))
    if (sec.align && sec.align !== 'justify') p.style.textAlign = sec.align
    else if (to < max) p.style.textAlignLast = 'justify'
    if (sec.position === 'margin') {
      p.classList.add('side-note')
      styleSide(
        p,
        n.attrs.look || noteSide(system)
          ? sideConf(this.meta, { look: n.attrs.look, sys: system })
          : this.sideLook || (this.sideLook = sideConf(this.meta)),
        system.color || '#555'
      )
    }
    return p
  }

  renderBlock(n, absolute, max, from, to, part) {
    if (n.type.name === 'table') n = frozenTable(n)
    const a = { ...n.attrs }
    const hang = a.indent2 ?? styleOf(this.meta, n)?.indent2
    if (from) {
      a.indent2 = false
      a.lead = 0
      a.leadEnd = null
      a.firstIndent = 0
      a.spaceBefore = 0
      a.dropcap = false
    }
    const cs = this.ctxSpace.get(n.attrs.id)
    if (cs) {
      if (cs.top) a.spaceBefore = 0
      if (cs.bottom) a.spaceAfter = 0
    }
    let src = n.inlineContent ? n.type.create(a, part, n.marks) : n
    if (n.type.name === 'table' && n.childCount > 1 && (from > 0 || to < max)) {
      // בהמשך טבלה חוזרת שורת הכותרת (אם השורה הראשונה כולה תאי כותרת)
      let rows = n.content.cut(from, to)
      const head = n.firstChild,
        isHead =
          head.childCount && [...Array(head.childCount).keys()].every(i => head.child(i).type.name === 'table_header')
      if (from > 0 && isHead) rows = rows.addToStart(head)
      src = tableSlice(n, rows, n.marks)
    }
    const nested = isNested(n) && (from > 0 || to < max)
    if (nested) src = n.type.create(n.attrs, n.content.cut(from, to), n.marks)
    const { ser } = this,
      el = ser.serializeNode(src)
    if (src !== n) applyJoin(el, ser.joins?.get(n), { start: !from, end: to >= max })
    if (nested) this.openEnds(el, n, from, to, max)
    if (n.type.name === 'table' && from > 0) el.classList?.add('table-cont')
    if (el.classList.contains('i2')) {
      el.classList.add('smart-indent')
      el.querySelectorAll(':scope > .i2a,:scope > .i2b').forEach(x => x.remove())
    }
    // המשך של פסקה עם הזחה תלויה לפי הטקסט: כל השורות שבו מוזחות (typography.js)
    if (from && hangOf(hang) && !n.attrs.dropcap) el.classList.add('hang-rest')
    if (to < max) {
      if (!nested) el.style.textAlignLast = 'justify'
      el.style.marginBottom = 0
      el.classList.remove('goblet')
    }
    if (from) el.querySelector(':scope > .hnum')?.remove()
    if (n.type.name.includes('list')) {
      const items = []
      n.descendants((child, pos) => {
        // פריט שהתחיל בעמוד הקודם ממשיך בלי התווית
        if (child.type.name !== 'list_item' || pos >= to || pos + child.nodeSize <= from) return
        items.push({ info: this.listInfo.get(absolute + 1 + pos), opens: pos >= from })
      })
      el.querySelectorAll('li').forEach((li, i) => items[i] && dressItem(li, items[i].info, items[i].opens))
    }
    return el
  }

  // רשימה או ציטוט שנחתכו: הפסקה שבקצה היא המשך של פסקה, או ממשיכה בעמוד הבא
  openEnds(el, n, from, to, max) {
    const list = el.matches('p') ? [el] : [...el.querySelectorAll('p')]
    if (from) {
      el.style.marginTop = '0'
      if (list[0] && n.resolve(from).parent.isTextblock)
        Object.assign(list[0].style, { textIndent: '0', marginTop: '0' })
    }
    if (to < max && n.resolve(to).parent.isTextblock && list.length) {
      const { style } = list.at(-1)
      style.marginBottom = '0'
      if (!style.textAlign || style.textAlign === 'justify') style.textAlignLast = 'justify'
    }
  }

  // נתיב של ביאור לפי מיקום המדור ותבנית העימוד
  laneFor(s) {
    const template = this.template
    if (s.position === 'margin') return 'margin'
    if (s.position === 'right' || s.position === 'inner') return 'right'
    if (s.position === 'left' || s.position === 'outer') return 'left'
    if (template === 'mb' && s.position === 'bottom') return s.id === 'x1' ? 'right' : s.id === 'x2' ? 'left' : 'bottom'
    if (template === 'parallel' && s.id === 'x1') return 'right'
    // העימוד הבסיסי (doc/basiclayout.js): אזור תחתון לכל מדור, כמו בפריסת ההדפסה
    if (this.meta.layout.body?.laneBySection && s.position === 'bottom') return 'b:' + s.id
    return 'bottom'
  }

  // קבוצה לכל בלוק בטווח: {body,right,left,bottom,margin,heading}; מעבר עמוד = {break:true}; ביאורי סוף בקבוצה אחרונה
  groups(range = [0, Infinity]) {
    const groups = [],
      endRecords = []
    const kids = []
    this.doc.forEach((block, pos, bi) => kids.push([block, pos, bi]))
    const brk = parity => {
      if (!groups.length) return
      if (!groups.at(-1).break) groups.push({ break: true })
      if (parity) groups.at(-1).parity = parity
    }
    let float = null,
      contCols = null
    for (let j = 0; j < kids.length; j++) {
      const [block, pos, bi] = kids[j]
      if (bi < range[0] || bi >= range[1]) continue
      const type = block.type.name
      if (type === 'page_break') {
        groups.push({ break: true })
        continue
      }
      // מעבר מקטע – גבול בין קטעי עימוד (layout/engine/api.js chapterSegments); מעבר טור בגוף של טור אחד = עמוד חדש
      // מקטע רציף (באותו עמוד) – מספר טורים חדש מכאן; סגנון פסקה עם טורים משלו גובר (doc/sections.js bookColsFor)
      if (type === 'section_break') {
        if (block.attrs.start === 'continuous') contCols = block.attrs.cols ?? null
        continue
      }
      const cols = bookColsFor(this.meta, block, contCols)
      if (type === 'column_break' && cols < 2) {
        groups.push({ break: true })
        continue
      }
      // ליטוש עמוד: פסקה שמתחילה בעמוד חדש
      if (block.attrs.breakBefore) brk()
      // פתיחת פרק; או לפי סגנון הכותרת (doc/pagerules.js) – עמוד חדש / אי־זוגי / זוגי
      const hs = headingStart(this.meta, block)
      if (hs) brk(hs === 'page' ? null : hs)
      // תמונה בעטיפת טקסט נצמדת לפסקה שאחריה
      if (type === 'image' && isBeside(block.attrs)) {
        const nextBlock = kids[j + 1]
        if (nextBlock && nextBlock[2] < range[1] && nextBlock[0].isTextblock && !nextBlock[0].attrs.breakBefore) {
          float = block
          continue
        }
      }
      // דף שער: עמוד משלו
      if (type === 'title_page') brk()
      const group = {
        body: [this.record(block, null, pos, float)],
        right: [],
        left: [],
        bottom: [],
        margin: [],
        heading: type === 'heading',
        bi,
        cols
      }
      float = null
      if (type === 'image' && (block.attrs.anchor === 'top' || block.attrs.anchor === 'bottom'))
        group.pageFloat = block.attrs.anchor
      if (block.attrs.keepTogether) group.keep = true
      if (block.attrs.keepNext && type !== 'heading') group.keepNext = true
      if (block.attrs.nudge) group.nudge = block.attrs.nudge
      if (block.attrs.widow != null) group.widow = block.attrs.widow // שורה יתומה/אלמנה לפסקה
      const gi = groups.length,
        open = [] // הביאורים שהסריקה נמצאת בתוכם
      block.descendants((n, off) => {
        if (n.type.name !== 'note') return true
        if (this.sys(n.attrs.sys).nestedOnly) return false
        const section = this.sectionFor.get(n.attrs.sys)
        if (!section || section.position === 'hidden') return false
        if (section.position === 'inline') return true
        const rec = this.record(n, section)
        rec.gi = gi
        rec.off = off
        rec.lane = this.laneFor(section)
        while (open.length && off >= open.at(-1).end) open.pop()
        // ביאור בתוך ביאור: outer – הביאור שמסביב, at – המקום של הציון בתוכו
        if (open.length) Object.assign(rec, { outer: open.at(-1).rec, at: off - open.at(-1).rec.off - 1 })
        if (section.position !== 'end') open.push({ rec, end: off + n.nodeSize })
        if (section.position === 'end') {
          endRecords.push(rec)
          return true
        }
        ;(group[rec.lane] ||= []).push(rec)
        return true
      })
      groups.push(group)
      if (type === 'title_page' && j + 1 < kids.length) groups.push({ break: true })
    }
    if (endRecords.length) groups.push({ body: [], right: [], left: [], margin: [], bottom: endRecords })
    return groups
  }
}
