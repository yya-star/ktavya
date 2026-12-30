// @ts-check
// קריאת RTF בסיסית: פסקאות, יישור וכיוון, מודגש, נטוי, קו תחתון, גופן, גודל, צבע, טבלאות פשוטות, מעברי עמוד והערות
// שוליים וסיום. מה שאינו מוכר (תמונות, תיבות, שדות) מדולג, והטקסט שמסביבו נשאר.
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'
import { rtfTokens } from './tokens.js'

// קבוצות שאין בהן טקסט של המסמך
const SKIP = new Set(
  'stylesheet listtable listoverridetable revtbl rsidtbl generator pict object themedata colorschememapping datastore latentstyles header headerl headerr headerf footer footerl footerr footerf pntext listtext fldinst bkmkstart bkmkend xmlnstbl wgrffmtfilter mmathPr filetbl private'.split(
    ' '
  )
)
const INFO = new Set(['title', 'author', 'subject', 'keywords', 'doccomm'])
const ALIGN = { ql: 'left', qr: 'right', qc: 'center', qj: 'justify' }
// הקידוד לפי הגופן (‎\fcharset), ואם אין – לפי הקובץ (‎\ansicpg)
const CHARSETS = { 177: 1255, 178: 1256, 204: 1251, 238: 1250 }
/** @type {Map<number, TextDecoder>} */
const decoders = new Map()
function decode(bytes, page) {
  const known = [1250, 1251, 1252, 1255, 1256].includes(page) ? page : 1255
  if (!decoders.has(known)) decoders.set(known, new TextDecoder('windows-' + known))
  return decoders.get(known).decode(bytes)
}
const plain = () => ({
  b: false,
  i: false,
  ul: false,
  strike: false,
  sup: false,
  sub: false,
  v: false,
  f: null,
  fs: 24,
  cf: 0
})
const pard = () => ({ align: null, rtl: null, intbl: false, level: null })

class RtfReader {
  constructor() {
    this.fonts = new Map()
    this.pages = new Map() // גופן → דף הקידוד שלו
    this.page = 1255
    /** @type {(string | null)[]} */
    this.colors = []
    this.info = {}
    /** @type {{ para?: any, runs?: any[], rows?: any[], kind?: string }[]} */
    this.blocks = []
    this.runs = []
    this.table = null
    this.state = { char: plain(), para: pard(), to: 'body' }
    this.stack = []
    this.note = null
    this.color = [0, 0, 0]
    this.colorSet = false
  }

  read(source) {
    let fresh = false // מיד אחרי פתיחת קבוצה: המילה הראשונה אומרת מה יש בה
    for (const token of /** @type {Iterable<any>} */ (rtfTokens(source))) {
      if (token.kind === 'open') {
        this.stack.push({ ...this.state, char: { ...this.state.char }, para: { ...this.state.para } })
        fresh = true
        continue
      }
      if (token.kind === 'close') this.close()
      else if (token.kind === 'text') this.text(token.text)
      else if (token.kind === 'bytes') this.text(decode(token.bytes, this.pages.get(this.state.char.f) || this.page))
      else if (fresh && token.name === '*') {
        this.state.star = true
        continue
      } else this.word(token.name, token.value, fresh)
      fresh = false
    }
    if (this.runs.length) this.endPara()
    this.endTable()
    return this
  }

  close() {
    const was = this.state
    this.state = this.stack.pop() || this.state
    if (was.to === 'note' && this.state.to !== 'note' && this.note) {
      const { runs, outer, end } = this.note
      // ציון שנכתב כטקסט, לפני ההערה ובתחילתה: המספור של רושם במקומו
      const mark = outer.at(-1)
      if (mark?.sup && mark.text?.trim() && mark.text.trim() === runs[0]?.text?.trim()) {
        outer.pop()
        runs.shift()
      }
      while (runs.length && /^[\s*\d]*$/.test(runs[0].text || '')) runs.shift()
      if (runs[0]?.text) runs[0].text = runs[0].text.trimStart()
      this.runs = outer
      if (runs.length) this.runs.push({ note: runs, end })
      this.note = null
    }
  }

  text(text) {
    const { to, char } = this.state
    if (to === 'skip') return
    if (to === 'fonts') {
      const name = text.replace(/;.*$/s, '')
      if (this.font != null && name.trim()) this.fonts.set(this.font, ((this.fonts.get(this.font) || '') + name).trim())
    } else if (to === 'colors') {
      for (const c of text)
        if (c === ';') {
          this.colors.push(this.colorSet ? '#' + this.color.map(v => v.toString(16).padStart(2, '0')).join('') : null)
          this.color = [0, 0, 0]
          this.colorSet = false
        }
    } else if (to.startsWith('info:')) this.info[to.slice(5)] = (this.info[to.slice(5)] || '') + text
    else if (to === 'body' || to === 'note') this.runs.push({ text, ...char })
  }

  word(name, value, first) {
    const { state } = this
    if (first && (SKIP.has(name) || name.startsWith('sh'))) state.to = 'skip'
    if (state.to === 'skip') return
    if (first && name === 'footnote') {
      this.note = { outer: this.runs, runs: [], end: false }
      this.runs = this.note.runs
      state.to = 'note'
      state.char = plain()
      return
    }
    if (first && state.star && !['footnote', 'shppict'].includes(name)) {
      state.to = 'skip'
      return
    }
    if (name === 'fonttbl') state.to = 'fonts'
    else if (name === 'colortbl') state.to = 'colors'
    else if (name === 'info') state.to = 'info'
    else if (state.to === 'info' || state.to.startsWith('info:')) {
      state.to = INFO.has(name) ? 'info:' + name : 'info'
    } else if (state.to === 'fonts') {
      if (name === 'f') this.font = value
      else if (name === 'fcharset' && CHARSETS[value]) this.pages.set(this.font, CHARSETS[value])
    } else if (state.to === 'colors') {
      const at = ['red', 'green', 'blue'].indexOf(name)
      if (at >= 0) {
        this.color[at] = Math.max(0, Math.min(255, value || 0))
        this.colorSet = true
      }
    } else this.control(name, value)
  }

  control(name, value) {
    const { char, para } = this.state,
      on = value !== 0
    if (name === 'ansicpg') this.page = value
    const flag = { b: 'b', i: 'i', ul: 'ul', strike: 'strike', striked: 'strike', v: 'v' }[name]
    if (flag) char[flag] = on
    else if (/^ul(db|th|d|dash|dashd|wave|uldbwave|w)$/.test(name)) char.ul = on
    else if (name === 'ulnone') char.ul = false
    else if (name === 'super' || name === 'sub')
      Object.assign(char, { sup: name === 'super' && on, sub: name === 'sub' && on })
    else if (name === 'nosupersub') Object.assign(char, { sup: false, sub: false })
    else if (name === 'f' || name === 'fs' || name === 'cf') char[name] = value ?? 0
    else if (name === 'plain') this.state.char = plain()
    else if (name === 'pard') this.state.para = pard()
    else if (ALIGN[name]) para.align = ALIGN[name]
    else if (name === 'rtlpar' || name === 'ltrpar') para.rtl = name === 'rtlpar'
    else if (name === 'outlinelevel') para.level = value
    else if (name === 'intbl') para.intbl = true
    else if (name === 'pagebb') para.pageBefore = on
    else if (name === 'ftnalt') this.note && (this.note.end = true)
    else if (name === 'par' || name === 'sect') this.state.to === 'note' ? this.runs.push({ br: true }) : this.endPara()
    else if (name === 'line') this.runs.push({ br: true })
    else if (name === 'tab') this.runs.push({ text: '\t', ...char })
    else if (name === 'page') {
      if (this.runs.length) this.endPara()
      this.endTable()
      this.blocks.push({ kind: 'page' })
    } else if (name === 'cell') {
      this.endPara()
      this.table?.row.push(this.table.cell)
      if (this.table) this.table.cell = []
    } else if (name === 'row' && this.table) {
      if (this.table.row.length) this.table.rows.push(this.table.row)
      this.table.row = []
    } else {
      const CHARS = { emdash: '—', endash: '–', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”', bullet: '•' }
      if (CHARS[name]) this.text(CHARS[name])
    }
  }

  endPara() {
    const block = { para: { ...this.state.para }, runs: this.runs }
    this.runs = []
    if (!block.para.intbl) {
      this.endTable()
      this.blocks.push(block)
      return
    }
    this.table ||= { rows: [], row: [], cell: [] }
    this.table.cell.push(block)
  }
  endTable() {
    const { table } = this
    this.table = null
    if (table?.rows.length) this.blocks.push({ kind: 'table', rows: table.rows })
  }

  // ---------- לחיבור רושם ----------
  build() {
    // העיצוב הנפוץ הוא של הסגנון, ורק מה ששונה ממנו נרשם על הטקסט (כמו בקריאת Word)
    const count = new Map()
    const all = blocks => blocks.flatMap(b => (b.kind === 'table' ? b.rows.flat().flatMap(all) : b.runs || []))
    for (const r of all(this.blocks))
      if (r.text) for (const key of ['f' + r.f, 's' + r.fs]) count.set(key, (count.get(key) || 0) + r.text.length)
    const top = kind =>
      [...count]
        .filter(([k]) => k[0] === kind)
        .sort((a, b) => b[1] - a[1])[0]?.[0]
        .slice(1)
    this.usual = { f: top('f'), fs: +(top('s') || 24) }
    const nodes = this.blocks.flatMap(b => this.node(b))
    // פסקאות ריקות בסוף הקובץ
    while (nodes.length > 1 && nodes.at(-1).isTextblock && !nodes.at(-1).content.size) nodes.pop()
    return schema.nodes.doc.create(null, nodes.length ? nodes : [schema.nodes.paragraph.create({ id: newId() })])
  }
  marks(r) {
    const M = schema.marks,
      out = []
    for (const [key, mark] of Object.entries({
      b: 'bold',
      i: 'italic',
      ul: 'underline',
      strike: 'strike',
      sup: 'sup',
      sub: 'sub',
      v: 'hidden'
    }))
      if (r[key]) out.push(M[mark].create())
    const color = this.colors[r.cf]
    if (color && color !== '#000000') out.push(M.color.create({ color }))
    const font = this.fonts.get(r.f)
    if (font && String(r.f) !== this.usual.f) out.push(M.font.create({ family: font }))
    if (r.fs && r.fs !== this.usual.fs) out.push(M.size.create({ pt: r.fs / 2 }))
    return out
  }
  inline(runs, inNote = false) {
    return runs.flatMap(r => {
      if (r.br) return [schema.nodes.hard_break.create()]
      if (r.note) {
        if (inNote) return []
        while (r.note.at(-1)?.br) r.note.pop()
        const attrs = { id: newId('n'), sys: r.end ? 's5' : 's4' }
        return [schema.nodes.note.create(attrs, this.inline(r.note, true))]
      }
      return r.text ? [schema.text(r.text, inNote ? this.marks({ ...r, fs: 0, f: null }) : this.marks(r))] : []
    })
  }
  node(b) {
    if (b.kind === 'page') return [schema.nodes.page_break.create({ id: newId() })]
    if (b.kind === 'table') {
      const cols = Math.max(...b.rows.map(row => row.length))
      const cell = (blocks = []) =>
        schema.nodes.table_cell.create(
          null,
          blocks.length ? blocks.flatMap(x => this.node(x)) : schema.nodes.paragraph.create({ id: newId() })
        )
      const rows = b.rows.map(row =>
        schema.nodes.table_row.create(
          null,
          Array.from({ length: cols }, (_, i) => cell(row[i]))
        )
      )
      return [schema.nodes.table.create({ id: newId() }, rows)]
    }
    const { align, rtl, level, intbl, pageBefore } = b.para
    const attrs = { id: newId(), align: align === 'justify' ? null : align, dir: rtl === false ? 'ltr' : null }
    if (pageBefore && !intbl) Object.assign(attrs, { breakBefore: 'page' })
    const content = this.inline(b.runs)
    if (level != null && level < 4 && !intbl && content.length)
      return [
        schema.nodes.heading.create(
          { ...attrs, level: level + 1 },
          content.map(n =>
            n.isText ? n.mark(n.marks.filter(m => m.type.name !== 'size' && m.type.name !== 'bold')) : n
          )
        )
      ]
    return [schema.nodes.paragraph.create(attrs, content)]
  }
}

/** @param {ArrayBuffer} buffer @returns {{ doc: any, title: string, props: Record<string, string> }} */
export function readRtf(buffer) {
  const bytes = new Uint8Array(buffer)
  let source = ''
  for (let i = 0; i < bytes.length; i += 0x8000) source += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  if (!/^\s*\{\\rtf/.test(source)) throw new Error('זה אינו קובץ RTF')
  const reader = new RtfReader().read(source)
  const { title = '', author, subject, keywords, doccomm } = reader.info
  return { doc: reader.build(), title: title.trim(), props: { author, subject, keywords, comments: doccomm } }
}
