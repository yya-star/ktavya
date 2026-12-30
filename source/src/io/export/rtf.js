// @ts-check
// ייצוא RTF – קובץ שגם מעבדי תמלילים ישנים פותחים: פסקאות וכותרות לפי הסגנונות, עיצוב תווים, רשימות, טבלאות, תמונות
// והערות שוליים וסיום. העימוד התורני, כותרות העמוד והתיבות אינם עוברים.
import { dividerText } from '../../doc/dividers.js'
import { listLabels } from '../../doc/listlabels.js'
import { markText } from '../../doc/flatlist.js'
import { styleFor } from '../../doc/paraframe.js'
import { propsOf } from '../../doc/docprops.js'
import { textStyleOf } from '../../doc/textstyles.js'
import { TO_RTF } from '../../doc/underline.js'
import { WORD_FONTS } from '../wordfonts.js'
import { notesBySystem } from './text.js'
import { rtfColors, rtfPicture, rtfText } from './rtfparts.js'
import { twips } from '../ooxml.js'

const ptTwips = pt => Math.round(pt * 20)
const HEB = /[\u0590-\u05ff\ufb1d-\ufb4f]/
// נקודות: ההזחה של כל רמה ברשימה, והמקום של המספר לפני הטקסט
const LIST_STEP = 24
const LIST_HANG = 18

class RtfWriter {
  constructor(doc, meta) {
    this.doc = doc
    this.meta = meta
    /** @type {string[]} */
    this.fonts = []
    this.colors = rtfColors()
    this.notes = notesBySystem(doc, meta)
    this.labels = listLabels(doc)
    this.item = 0
    this.newPage = false // מעבר עמוד שנכתב על הפסקה שאחריו
    const P = meta.layout.page
    this.page = P
    this.textWidth = twips(P.w - P.inner - P.outer)
    // כמה סוגי הערות: המספור האוטומטי של RTF הוא אחד, ולכן כל סוג מקבל את הציון שלו כטקסט
    this.ownMarks = this.notes.groups.filter(g => g.ids.length).length > 1
  }
  font(name) {
    const word = WORD_FONTS[name] || name || 'David'
    if (!this.fonts.includes(word)) this.fonts.push(word)
    return this.fonts.indexOf(word)
  }

  // ---------- תווים ----------
  /** העיצוב של קטע טקסט, מעל העיצוב של הפסקה */
  look(marks, base) {
    const named = this.meta.styles.wchars?.[textStyleOf(marks)] || {}
    const has = name => marks.find(m => m.type.name === name)
    const chars = this.meta.styles.chars || {}
    return {
      font: has('font')?.attrs.family || (has('rashi') && chars.rashi?.font) || named.font || base.font,
      size: has('size')?.attrs.pt || named.size || base.size,
      bold: !!(has('bold') || has('dibur') || named.bold || base.bold),
      italic: !!(has('italic') || named.italic || base.italic),
      line: has('underline')
        ? has('underline').attrs.kind || 'single'
        : named.underline || base.underline
          ? 'single'
          : '',
      strike: has('strike') ? (has('strike').attrs.double ? 'striked1' : 'strike') : '',
      color: has('color')?.attrs.color || named.color || base.color,
      back: has('highlight')?.attrs.color || has('textshade')?.attrs.color,
      extra: [
        has('sup') ? '\\super' : '',
        has('sub') ? '\\sub' : '',
        has('hidden') ? '\\v' : '',
        has('caps') ? (has('caps').attrs.kind === 'all' ? '\\caps' : '\\scaps') : '',
        has('letterspace') ? '\\expndtw' + ptTwips(has('letterspace').attrs.pt) : ''
      ].join('')
    }
  }
  run(text, marks, base) {
    if (!text) return ''
    const a = this.look(marks, base),
      f = this.font(a.font),
      half = Math.round((a.size || 12) * 2)
    // לכל קטע שתי קבוצות מאפיינים: של הכתב השני, ואחריה – של הכתב של הקטע עצמו (ימין לשמאל או שמאל לימין)
    const other = `\\af${f}\\afs${half}${a.bold ? '\\ab' : ''}${a.italic ? '\\ai' : ''}`,
      own = `\\f${f}\\fs${half}${a.bold ? '\\b' : ''}${a.italic ? '\\i' : ''}`
    const rtl = HEB.test(text) || !/[A-Za-z]/.test(text)
    const rest =
      (a.line ? '\\' + (TO_RTF[a.line] || 'ul') : '') +
      (a.strike ? '\\' + a.strike : '') +
      (a.color ? this.colors.ref('cf', a.color) : '') +
      (a.back ? this.colors.ref('chcbpat', a.back) : '') +
      a.extra
    return `{${rtl ? '\\ltrch' + other + '\\rtlch' : '\\rtlch' + other + '\\ltrch'}${own}${rest} ${rtfText(text)}}`
  }
  note(node, base) {
    const label = this.notes.num.labels.get(node.attrs.id),
      sys = this.meta.systems.find(s => s.id === node.attrs.sys)
    if (base.inNote) return this.run(' (', [], base) + this.inline(node, base) + this.run(')', [], base)
    const st = this.meta.styles.para.note || {},
      look = { font: st.font, size: st.size || 10, inNote: true }
    const mark = this.ownMarks || sys?.role === 'side' ? `{\\super ${rtfText(label?.mark || '*')}}` : '{\\super\\chftn}'
    const end = sys?.role === 'end' ? '\\ftnalt' : ''
    return `${mark}{\\footnote${end}\\pard\\plain\\rtlpar\\qj {\\ltrch\\rtlch${mark} }${this.inline(node, look)}}`
  }
  inline(node, base) {
    let out = ''
    node.forEach(c => {
      if (c.isText) out += this.run(c.text, c.marks, base)
      else if (c.type.name === 'note') out += this.note(c, base)
      else if (c.type.name === 'hard_break') out += '\\line '
      else if (c.type.name === 'xref') out += this.run(c.attrs.cache || '', c.marks, base)
      else if (c.type.name === 'list_mark') out += this.run(markText(c.attrs.li), c.marks, base)
      else if (c.type.name === 'inline_image') out += rtfPicture({ ...c.attrs, width: 100 }, twips(c.attrs.w))
    })
    return out
  }

  // ---------- פסקאות ----------
  /** ההגדרות והתוכן של פסקה, בלי סימן הסוף. list – רמה ותווית */
  para(node, list = null, inCell = false) {
    const a = node.attrs,
      st = styleFor(node, this.meta) || {},
      heading = node.type.name === 'heading'
    const pick = key => a[key] ?? st[key]
    const size = pick('size') || 12,
      ltr = a.dir === 'ltr'
    const align = pick('align') || (heading ? 'right' : 'justify')
    const start = (pick('indent') || 0) * size + (list ? LIST_STEP * (list.depth + 1) : 0),
      end = (pick('indentEnd') || 0) * size,
      first = list ? -LIST_HANG : (pick('firstIndent') || 0) * 12
    const props = [
      '\\pard\\plain',
      inCell ? '\\intbl' : '',
      ltr ? '\\ltrpar' : '\\rtlpar',
      { justify: '\\qj', center: '\\qc', left: '\\ql', right: '\\qr' }[align] || '\\qj',
      a.breakBefore || this.newPage ? '\\pagebb' : '',
      a.keepNext || heading ? '\\keepn' : '',
      a.keepTogether ? '\\keep' : '',
      heading ? '\\outlinelevel' + (a.level - 1) : '',
      // \li ו־\ri הם שמאל וימין על הדף; \lin – הצד שבו הפסקה מתחילה
      ltr ? `\\li${ptTwips(start)}\\ri${ptTwips(end)}` : `\\li${ptTwips(end)}\\ri${ptTwips(start)}`,
      `\\lin${ptTwips(start)}\\rin${ptTwips(end)}\\fi${ptTwips(first)}`,
      `\\sb${ptTwips(pick('spaceBefore') || 0)}\\sa${ptTwips(pick('spaceAfter') || 0)}`,
      a.lineExact
        ? `\\sl-${ptTwips(a.lineExact)}\\slmult0`
        : `\\sl${Math.round((a.lineHeight || st.lh || 1.3) * 200)}\\slmult1`,
      pick('shade') ? this.colors.ref('cbpat', pick('shade')) : ''
    ].join('')
    const base = {
      font: pick('font'),
      size,
      bold: heading ? st.bold !== false : st.bold,
      italic: st.italic,
      underline: st.underline,
      color: st.color
    }
    this.newPage = false
    const number = this.notes.num.heads.get(a.id) || this.notes.num.paras?.get(a.id)
    const prefix = list ? this.run(list.label + '\t', [], base) : number ? this.run(number + ' ', [], base) : ''
    return props + (list ? `\\tx${ptTwips(start)}` : '') + ' ' + prefix + this.inline(node, base)
  }
  list(node, depth) {
    let out = ''
    node.forEach(item => {
      const info = this.labels[this.item++]
      item.forEach((child, off, i) => {
        if (i === 0 && child.isTextblock) out += this.para(child, { depth, label: info?.label ?? '•' }) + '\\par\n'
        else out += this.block(child, depth + 1)
      })
    })
    return out
  }

  // ---------- טבלה ----------
  table(node) {
    const cols = Math.max(1, ...node.children.map(row => row.children.reduce((n, c) => n + (c.attrs.colspan || 1), 0)))
    const unit = this.textWidth / cols
    const EDGE = '\\brdrs\\brdrw10',
      edges = ['t', 'l', 'b', 'r'].map(side => `\\clbrdr${side}${EDGE}`).join('')
    /** @type {number[]} שורות שעוד מכוסות בתא שהתחיל למעלה */
    const covered = Array(cols).fill(0)
    /** @type {number[]} */
    const spans = []
    let out = ''
    node.forEach(row => {
      const cells = [...row.children]
      let defs = '',
        body = '',
        col = 0
      const add = (span, flags, content) => {
        col += span
        defs += `${flags}${edges}\\cellx${Math.round(unit * col)}`
        body += content + '\\cell\n'
      }
      while (col < cols) {
        if (covered[col]) {
          const span = spans[col] || 1
          for (let k = col; k < col + span; k++) covered[k]--
          add(span, '\\clvmrg', '\\pard\\intbl\\rtlpar ')
          continue
        }
        const cell = cells.shift()
        if (!cell) {
          add(1, '', '\\pard\\intbl\\rtlpar ')
          continue
        }
        const { colspan = 1, rowspan = 1 } = cell.attrs
        for (let k = col; k < col + colspan; k++) covered[k] = rowspan - 1
        spans[col] = colspan
        const paras = cell.children.map(p => {
          const { li } = p.attrs
          return this.para(p, li ? { depth: li.level, label: li.label || '' } : null, true)
        })
        add(colspan, rowspan > 1 ? '\\clvmgf' : '', paras.join('\\par\n'))
      }
      const head = row.firstChild?.type.name === 'table_header' ? '\\trhdr' : ''
      out += `\\trowd\\rtlrow\\trgaph80${head}${defs}\n${body}\\row\n`
    })
    return out
  }

  block(node, depth = 0) {
    const kind = node.type.name
    if (node.isTextblock) return this.para(node) + '\\par\n'
    if (kind === 'ordered_list' || kind === 'bullet_list') return this.list(node, depth)
    if (kind === 'table') return this.table(node)
    if (kind === 'page_break') return '\\pard\\plain\\rtlpar\\page\\par\n'
    if (kind === 'column_break') return '\\column\n'
    if (kind === 'divider') return `\\pard\\plain\\rtlpar\\qc ${this.run(dividerText(node), [], { size: 12 })}\\par\n`
    if (kind === 'image') {
      const caption = node.attrs.caption ? this.run(node.attrs.caption, [], { size: 10 }) + '\\par\n' : ''
      return `\\pard\\plain\\rtlpar\\qc ${rtfPicture(node.attrs, this.textWidth)}\\par\n${caption && '\\pard\\plain\\rtlpar\\qc ' + caption}`
    }
    let out = ''
    if (['blockquote', 'title_page'].includes(kind)) node.forEach(c => (out += this.block(c, depth)))
    return out
  }

  write() {
    let body = ''
    this.doc.forEach((node, off, i) => {
      if (node.type.name === 'page_break' && this.doc.maybeChild(i + 1)?.isTextblock) {
        this.newPage = true
        return
      }
      body += this.block(node)
      // אחרי טבלה חייבת לבוא פסקה, אחרת הטבלה הבאה נדבקת אליה
      const next = this.doc.maybeChild(i + 1)
      if (node.type.name === 'table' && (!next || next.type.name === 'table')) body += '\\pard\\plain\\rtlpar\\par\n'
    })
    const P = this.page,
      props = propsOf(this.meta)
    const info = [
      ['title', this.meta.title],
      ['author', props.author],
      ['subject', props.subject],
      ['keywords', props.keywords],
      ['doccomm', props.comments]
    ]
    const fonts = this.fonts.map((name, i) => `{\\f${i}\\fnil\\fcharset177 ${rtfText(name)};}`).join('')
    return (
      `{\\rtf1\\ansi\\ansicpg1255\\uc1\\deff0\\deflang1037\n{\\fonttbl${fonts || '{\\f0\\fnil David;}'}}\n` +
      `${this.colors.table()}\n{\\info${info.map(([k, v]) => (v ? `{\\${k} ${rtfText(v)}}` : '')).join('')}}\n` +
      `\\paperw${twips(P.w)}\\paperh${twips(P.h)}\\margl${twips(P.outer)}\\margr${twips(P.inner)}\\margt${twips(P.top)}\\margb${twips(P.bottom)}` +
      `\\rtldoc\\ftnbj\\aftnnar\\sectd\\rtlsect\n${body}}`
    )
  }
}

/** @param {any} doc @param {any} meta @returns {string} */
export const exportRTF = (doc, meta) => new RtfWriter(doc, meta).write()
