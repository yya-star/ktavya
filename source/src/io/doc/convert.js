// @ts-check
// מסמך Word ישן (‎.doc, ‏Word 97–2003) לחלקים של ‎.docx. ההמרה היא בזיכרון בלבד: הקורא של ‎.docx (io/docx/read.js) מקבל את
// התוצאה כמו כל מסמך, והקובץ שבדיסק לא משתנה.
// נכתב לפי התיעוד הציבורי של Microsoft‏ [MS-DOC] ו־[MS-ODRAW]. בפרטים שהתיעוד לא ברור בהם נעזר ב־FastDocView של כלי קודש
// (github.com/KleiKodesh/FastDocView), ברשות המפתח.
//   cfb, bytes, file, sprm – הקובץ והמבנה שלו · look, styles, table, section, pictures – עיצוב · convert – התוכן לפי הסדר
import { xml, plc, lastAtMost } from './bytes.js'
import { DocFile, TABLES } from './file.js'
import { charLook, charXml, paraLook, paraXml } from './look.js'
import { Lists, Styles, strings } from './styles.js'
import { rowLook, tableXml } from './table.js'
import { sections, sectionXml, settings } from './section.js'
import { floatingShapes, inlinePicture } from './pictures.js'
import { unpacked } from './unpack.js'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  RELS = 'http://schemas.openxmlformats.org/package/2006/relationships',
  DRAW = 'http://schemas.openxmlformats.org/drawingml/2006/',
  SHAPE = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape',
  HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const open = name =>
  `${HEAD}<w:${name} xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="${DRAW}wordprocessingDrawing" xmlns:a="${DRAW}main"` +
  ` xmlns:pic="${DRAW}picture" xmlns:wps="${SHAPE}">`
const EMU = 635 // ב־twip
const HEADS = ['header even', 'header default', 'footer even', 'footer default', 'header first', 'footer first']
// תווים שיש להם תפקיד ואינם טקסט
const SPECIAL = /[\u0001-\u0008\u000b-\u000f\u0013-\u0015\u001e\u001f(]|\t/g

const two = n => String(n).padStart(2, '0')
/** התאריך המקוצר של Word (DTTM) */
const when = n =>
  n
    ? ` w:date="${1900 + ((n >> 20) & 511)}-${two((n >> 16) & 15)}-${two((n >> 11) & 31)}T${two((n >> 6) & 31)}:${two(n & 63)}:00Z"`
    : ''

class Converter {
  /** @param {Uint8Array} bytes */
  constructor(bytes) {
    this.file = new DocFile(bytes)
    this.styles = new Styles(this.file)
    this.lists = new Lists(this.file, this.styles)
    this.settings = settings(this.file)
    this.sections = sections(this.file)
    this.authors = strings(this.file.part(TABLES.authors))
    /** @type {Record<string, Uint8Array | string>} */
    this.parts = {}
    /** @type {Map<string, string[]>} הקישורים של כל חלק */
    this.links = new Map()
    this.media = new Map()
    this.ids = 0
    this.toggles = new Map()
    /** מה שלא הומר @type {Record<string, number>} */
    this.lost = { shapes: 0, pictures: 0 }
    /** @type {Map<string, import('./pictures.js').Picture>} ציורים שנשאר לפרוס */
    this.drawings = new Map()
    const { stories } = this.file
    this.refs = {
      foot: this.noteRefs(TABLES.footRefs, 2),
      end: this.noteRefs(TABLES.endRefs, 2),
      comment: this.noteRefs(TABLES.commentRefs, 30)
    }
    this.anchors = new Map([
      ...this.shapeAnchors(TABLES.shapes, stories.body.start),
      ...this.shapeAnchors(TABLES.headerShapes, stories.head.start)
    ])
    this.shapes = this.anchors.size ? floatingShapes(this.file) : new Map()
    this.marks = this.bookmarks()
    this.fields = this.pairedFields()
    this.sectionEnds = new Map(this.sections.map((s, i) => [s.end - 1, i]))
  }

  noteRefs(table, size) {
    const list = plc(this.file.part(table), size)
    return new Map(Array.from({ length: list.count }, (_, i) => [list.cps[i], { i, item: list.item(i) }]))
  }

  *shapeAnchors(table, start) {
    const list = plc(this.file.part(table), 26)
    for (let i = 0; i < list.count; i++) yield /** @type {[number, any]} */ ([start + list.cps[i], list.item(i)])
  }

  // סימניות של הגוף: מקום → התגים שלפניו
  bookmarks() {
    const names = strings(this.file.part(TABLES.bookmarkNames)),
      starts = plc(this.file.part(TABLES.bookmarkStarts), 4),
      ends = plc(this.file.part(TABLES.bookmarkEnds), 0),
      out = new Map(),
      most = this.file.stories.body.end
    const add = (cp, tag) => out.set(cp, (out.get(cp) || '') + tag)
    for (let i = 0; i < starts.count; i++) {
      const from = starts.cps[i],
        to = ends.cps[starts.item(i).u16(0)]
      if (!names[i] || to == null || to < from || to >= most) continue
      add(from, `<w:bookmarkStart w:id="${i}" w:name="${xml(names[i])}"/>`)
      add(to, `<w:bookmarkEnd w:id="${i}"/>`)
    }
    return { at: out, cps: [...out.keys()].sort((a, b) => a - b) }
  }

  // שדה בלי סוף היה בולע את כל הטקסט שאחריו, ולכן רק סימנים שיש להם זוג הם שדות
  pairedFields() {
    const { text, stories } = this.file,
      found = new Set()
    for (const { start, end } of Object.values(stories)) {
      const stack = [],
        marks = /[\u0013-\u0015]/g
      marks.lastIndex = start
      for (let m = marks.exec(text); m && m.index < end; m = marks.exec(text)) {
        if (m[0] === '\u0013') stack.push([m.index])
        else if (m[0] === '\u0014') stack.at(-1)?.push(m.index)
        else for (const cp of stack.length ? [.../** @type {number[]} */ (stack.pop()), m.index] : []) found.add(cp)
      }
    }
    return found
  }

  link(part, type, target) {
    const list = this.links.get(part) || []
    this.links.set(part, list)
    list.push(`<Relationship Id="rId${list.length + 1}" Type="${R}/${type}" Target="${target}"/>`)
    return 'rId' + list.length
  }

  base(name, para, char) {
    const key = name + para + ',' + char
    if (!this.toggles.has(key)) this.toggles.set(key, this.styles.toggle(name, para, char))
    return this.toggles.get(key)
  }

  look(list, para) {
    const style =
      list
        .filter(s => s.op === 0x4a30)
        .at(-1)
        ?.arg.u16(0) || 0
    return charLook(list, name => this.base(name, para, style))
  }

  /** הבלוקים שבין from ל־to @param {number} from @param {number} to @param {string} part שם החלק ב־docx */
  story(from, to, part, noteTag = '') {
    const { text } = this.file,
      body = part === 'document',
      out = []
    /** @type {{ rows: any[], cells: string[], cell: string[] }[]} */
    const tables = []
    const put = content => (tables.at(-1)?.cell || out).push(content)
    // סוף טבלה. מה שלא נסגר בסימן סוף שורה (קובץ פגום) נשאר כשורה
    const close = depth => {
      while (tables.length > depth) {
        const t = /** @type {any} */ (tables.pop())
        if (t.cell.length) t.cells.push(t.cell.join(''))
        if (t.cells.length) t.rows.push({ look: rowLook([]), cells: t.cells })
        if (t.rows.length) put(tableXml(t.rows))
      }
    }
    const ends = /[\r\u0007\f]/g
    const field = { code: [] }
    for (let at = from; at < to;) {
      ends.lastIndex = at
      let m = ends.exec(text)
      while (m && m[0] === '\f' && !(body && this.sectionEnds.has(m.index))) m = ends.exec(text)
      const mark = m ? Math.min(m.index, to) : to,
        { style, list } = this.file.paragraph(Math.min(mark, to - 1)),
        look = paraLook(list, !!this.styles.para(style).bidi),
        depth = Math.min(Math.max(look.depth ?? 0, look.inTable ? 1 : 0), 20),
        sign = text[mark]
      close(depth)
      while (tables.length < depth) tables.push({ rows: [], cells: [], cell: [] })
      const t = tables.at(-1)
      if (t && ((look.rowEnd && sign === '\u0007') || look.innerRowEnd)) {
        if (t.cell.length) t.cells.push(t.cell.splice(0).join(''))
        if (t.cells.length) t.rows.push({ look: rowLook(list), cells: t.cells.splice(0) })
      } else {
        const section = body && sign === '\f' ? this.sectionEnds.get(mark) : undefined
        put(this.paragraph(at, mark, style, look, part, noteTag, field, section))
        if (t && (sign === '\u0007' || look.innerCell)) t.cells.push(t.cell.splice(0).join(''))
      }
      at = mark + 1
    }
    close(0)
    return out
  }

  paragraph(from, to, style, look, part, noteTag, field, section) {
    const { file } = this
    let markLook = ''
    for (const run of file.runs(to, to + 1)) markLook = charXml(this.look(run.list, style), this.styles.names)
    const head =
      paraXml(look, this.styles.idOf(style), this.lists.has(look.list ?? null)) +
      (markLook && `<w:rPr>${markLook}</w:rPr>`) +
      (section == null ? '' : this.sectionOf(section))
    const out = []
    const { cps, at: tags } = this.marks
    let next = part === 'document' ? lastAtMost(cps, from - 1) + 1 : cps.length
    for (const run of this.joined(from, to, style)) {
      const { o } = run
      let at = run.from
      for (; next < cps.length && cps[next] < run.to; next++) {
        out.push(this.run(at, cps[next], o, part, noteTag, field), tags.get(cps[next]))
        at = cps[next]
      }
      out.push(this.run(at, run.to, o, part, noteTag, field))
    }
    if (cps[next] === to) out.push(tags.get(to))
    return `<w:p>${head && `<w:pPr>${head}</w:pPr>`}${out.join('')}</w:p>`
  }

  /** קטעים סמוכים באותו עיצוב – קטע אחד: Word שומר גבול גם בכל מקום שבו עבדו על הטקסט, ובמסמך גדול אלה רוב הקטעים */
  joined(from, to, style) {
    const out = []
    let last = null
    for (const run of this.file.runs(from, to)) {
      const o = this.look(run.list, style)
      const key = o.special || o.symbol ? null : charXml(o, this.styles.names) + this.changeOf(o)
      if (last && key !== null && key === last.key && last.to === run.from) last.to = run.to
      else out.push((last = { from: run.from, to: run.to, o, key }))
    }
    return out
  }

  changeOf = o => (o.ins || o.del ? [o.ins, o.insBy, o.insAt, o.del, o.delBy, o.delAt].join() : '')

  run(from, to, o, part, noteTag, field) {
    if (to <= from) return ''
    const text = this.file.text.slice(from, to),
      look = charXml(o, this.styles.names),
      out = []
    const wrap = content => {
      if (!content) return
      const r = `<w:r>${look && `<w:rPr>${look}</w:rPr>`}${content}</w:r>`
      const change = (tag, by, date) =>
        `<w:${tag} w:id="${9000 + ++this.ids}" w:author="${xml(this.authors[by] || 'Unknown')}"${when(date)}>${r}</w:${tag}>`
      out.push(
        o.del ? change('del', o.delBy ?? o.insBy, o.delAt ?? o.insAt) : o.ins ? change('ins', o.insBy, o.insAt) : r
      )
    }
    const words = s => {
      const clean = xml(s)
      if (!clean) return ''
      const tag = field.code.at(-1) ? (o.del ? 'delInstrText' : 'instrText') : o.del ? 'delText' : 't'
      return `<w:${tag} xml:space="preserve">${clean}</w:${tag}>`
    }
    let content = '',
      done = 0
    // matchAll ולא exec: תיבת טקסט בתוך הקטע מגיעה לכאן שוב, ומקום משותף בביטוי היה חוזר להתחלה
    for (const m of text.matchAll(SPECIAL)) {
      if (m[0] === '(' && !(o.special && o.symbol)) continue
      content += words(text.slice(done, m.index))
      done = m.index + 1
      const made = this.sign(m[0], from + m.index, o, part, noteTag, field)
      if (made.alone) {
        wrap(content)
        out.push(made.alone)
        content = ''
      } else content += made.content || ''
    }
    // ציון הערה שהכותב קבע לעצמו, במקום מספר
    const own = this.ownMark(from, part)
    wrap(own + content + words(text.slice(done)))
    return out.join('')
  }

  ownMark(from, part) {
    if (part !== 'document') return ''
    for (const [kind, tag] of [
      ['foot', 'footnote'],
      ['end', 'endnote']
    ]) {
      const ref = this.refs[kind].get(from)
      if (ref && this.file.text[from] !== '\u0002')
        return `<w:${tag}Reference w:customMarkFollows="1" w:id="${ref.i + 1}"/>`
    }
    return ''
  }

  /** תו בעל תפקיד @returns {{ content?: string, alone?: string }} alone – לא בתוך w:r */
  sign(c, cp, o, part, noteTag, field) {
    switch (c) {
      case '\t':
        return { content: '<w:tab/>' }
      case '\u000b':
        return { content: '<w:br/>' }
      case '\f':
        return { content: '<w:br w:type="page"/>' }
      case '\u000e':
        return { content: '<w:br w:type="column"/>' }
      case '\u001e':
        return { content: '<w:noBreakHyphen/>' }
      case '\u001f':
        return { content: '<w:softHyphen/>' }
      case '\u0013':
      case '\u0014':
      case '\u0015': {
        if (!this.fields.has(cp)) return {}
        if (c === '\u0013') field.code.push(true)
        else if (c === '\u0014') field.code[field.code.length - 1] = false
        else field.code.pop()
        const type = { '\u0013': 'begin', '\u0014': 'separate', '\u0015': 'end' }[c]
        return { content: `<w:fldChar w:fldCharType="${type}"/>` }
      }
      case '(': {
        const char = o.symbol.char,
          name = this.styles.names.font(o.symbol.font)
        return {
          content: `<w:sym w:font="${xml(name)}" w:char="${char.toString(16).padStart(4, '0').toUpperCase()}"/>`
        }
      }
    }
    if (!o.special) return {}
    if (c === '\u0002') {
      const foot = this.refs.foot.get(cp),
        end = this.refs.end.get(cp)
      if (part === 'document' && foot) return { content: `<w:footnoteReference w:id="${foot.i + 1}"/>` }
      if (part === 'document' && end) return { content: `<w:endnoteReference w:id="${end.i + 1}"/>` }
      return { content: noteTag }
    }
    if (c === '\u0005') {
      const ref = part === 'document' && this.refs.comment.get(cp)
      return ref ? { content: `<w:commentReference w:id="${ref.i}"/>` } : {}
    }
    if (c === '\u0001' && o.pic != null && !o.data) return { content: this.inline(o.pic, part) }
    if (c === '\u0008') return this.floating(cp, part)
    return {}
  }

  image(picture, part) {
    // אותה תמונה במקומות רבים נשמרת פעם אחת
    const key = picture.data.length + ':' + picture.data.subarray(0, 4096).join() + picture.data.subarray(-512).join()
    let name = this.media.get(key)
    if (!name) {
      name = `media/image${this.media.size + 1}.${picture.ext}`
      this.media.set(key, name)
      this.parts['word/' + name] = picture.data
      if (picture.packed || picture.head) this.drawings.set('word/' + name, picture)
    }
    return this.link(part, 'image', name)
  }

  picXml(picture, crop, cx, cy, part) {
    const cut = crop.some(Boolean)
      ? `<a:srcRect l="${Math.round(crop[2] * 1e5)}" t="${Math.round(crop[0] * 1e5)}" r="${Math.round(crop[3] * 1e5)}" b="${Math.round(crop[1] * 1e5)}"/>`
      : ''
    return (
      `<a:graphic><a:graphicData uri="${DRAW}picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name=""/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${this.image(picture, part)}"/>${cut}<a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`
    )
  }

  inline(at, part) {
    const found = inlinePicture(this.file, at)
    if (!found) {
      this.lost.pictures++
      return ''
    }
    const cx = found.width * EMU,
      cy = found.height * EMU,
      id = ++this.ids
    return (
      `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/>` +
      `${this.picXml(found.picture, found.crop, cx, cy, part)}</wp:inline></w:drawing>`
    )
  }

  // צורה צפה: התמונות שבה, ותיבת טקסט לכל טקסט שבה. צורה בלי תמונה ובלי טקסט (קו, מלבן) לא מומרת
  floating(cp, part) {
    const spot = this.anchors.get(cp),
      shape = spot && this.shapes.get(spot.u32(0))
    if (!shape || (!shape.pictures.length && !shape.texts.length)) {
      if (spot) this.lost.shapes++
      return {}
    }
    const [x, y, right, bottom] = [4, 8, 12, 16].map(at => spot.i32(at) * EMU),
      bits = spot.u16(20),
      cx = Math.max(EMU * 20, right - x),
      cy = Math.max(EMU * 20, bottom - y),
      wrap = (bits >> 5) & 15,
      from = ['margin', 'page']
    const anchor = content => {
      const id = ++this.ids
      return (
        `<w:drawing><wp:anchor distT="0" distB="0" distL="114300" distR="114300" simplePos="0" relativeHeight="${id}" behindDoc="${(bits >> 14) & 1}" locked="0" layoutInCell="1" allowOverlap="1">` +
        `<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="${from[(bits >> 1) & 3] || 'column'}"><wp:posOffset>${x}</wp:posOffset></wp:positionH>` +
        `<wp:positionV relativeFrom="${from[(bits >> 3) & 3] || 'paragraph'}"><wp:posOffset>${y}</wp:posOffset></wp:positionV>` +
        `<wp:extent cx="${cx}" cy="${cy}"/>` +
        (wrap === 1
          ? '<wp:wrapTopAndBottom/>'
          : wrap === 3
            ? '<wp:wrapNone/>'
            : '<wp:wrapSquare wrapText="bothSides"/>') +
        `<wp:docPr id="${id}" name="Shape ${id}"/>${content}</wp:anchor></w:drawing>`
      )
    }
    const { stories } = this.file,
      head = /^(header|footer)/.test(part),
      texts = plc(this.file.part(head ? TABLES.headerBoxTexts : TABLES.boxTexts), 22),
      start = (head ? stories.headBox : stories.box).start
    return {
      content:
        shape.pictures.map(p => anchor(this.picXml(p.picture, p.crop, cx, cy, part))).join('') +
        shape.texts
          .filter(i => i > 0 && i <= texts.count)
          .map(i => {
            const blocks = this.story(start + texts.cps[i - 1], start + texts.cps[i], part + ' box')
            if (blocks.length > 1 && !/<w:(t|drawing|tab|br)\b/.test(blocks.at(-1) || '')) blocks.pop()
            return anchor(
              `<a:graphic><a:graphicData uri="${SHAPE}"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
                `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></wps:spPr><wps:txbx><w:txbxContent>${blocks.join('')}</w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic>`
            )
          })
          .join('')
    }
  }

  // ההגדרות של מקטע, עם הכותרות שלו. כותרת שאינה כתובה עוברת מהמקטע הקודם, וכך גם ב־docx
  sectionOf(i) {
    const list = plc(this.file.part(TABLES.headers), 0),
      { start, end } = this.file.stories.head,
      refs = []
    HEADS.forEach((what, k) => {
      const at = 6 + i * 6 + k,
        from = start + (list.cps[at] ?? 0),
        to = Math.min(end, start + (list.cps[at + 1] ?? 0))
      if (to <= from) return
      const [tag, type] = what.split(' '),
        name = `${tag}${i * 6 + k + 1}`,
        blocks = this.story(from, to, name)
      // סימן הפסקה האחרון מפריד בין הכותרות ואינו חלק מהן
      if (blocks.length > 1) blocks.pop()
      const short = tag === 'header' ? 'hdr' : 'ftr'
      this.parts[`word/${name}.xml`] = open(short) + blocks.join('') + `</w:${short}>`
      refs.push(`<w:${tag}Reference w:type="${type}" r:id="${this.link('document', tag, name + '.xml')}"/>`)
    })
    return sectionXml(this.sections[i]?.list || [], this.settings, refs.join(''))
  }

  notes(kind, textTable, root, item, mark) {
    const { start, end } = this.file.stories[kind],
      texts = plc(this.file.part(textTable), 0),
      count = this.refs[kind].size
    if (!count) return
    const list = []
    for (let i = 0; i < count; i++) {
      const from = start + (texts.cps[i] ?? 0),
        to = Math.min(end, start + (texts.cps[i + 1] ?? 0))
      const blocks = to > from ? this.story(from, to, root, mark) : []
      list.push(`<w:${item} w:id="${i + 1}">${blocks.join('') || '<w:p/>'}</w:${item}>`)
    }
    const line = (id, type, tag) =>
      `<w:${item} w:type="${type}" w:id="${id}"><w:p><w:r><w:${tag}/></w:r></w:p></w:${item}>`
    this.parts[`word/${root}.xml`] =
      open(root) +
      line(-1, 'separator', 'separator') +
      line(0, 'continuationSeparator', 'continuationSeparator') +
      list.join('') +
      `</w:${root}>`
    this.link('document', root, root + '.xml')
  }

  comments() {
    const { start, end } = this.file.stories.comment,
      texts = plc(this.file.part(TABLES.commentTexts), 0),
      owners = this.file.part(TABLES.commentAuthors),
      names = []
    for (let at = 0; at < owners.length; at += 2 + owners.u16(at) * 2) names.push(owners.text(at + 2, owners.u16(at)))
    if (!this.refs.comment.size) return
    const list = [...this.refs.comment.values()].map(({ i, item }) => {
      const from = start + (texts.cps[i] ?? 0),
        to = Math.min(end, start + (texts.cps[i + 1] ?? 0))
      const blocks = to > from ? this.story(from, to, 'comments') : ['<w:p/>']
      return `<w:comment w:id="${i}" w:author="${xml(names[item.u16(20)] || '')}" w:initials="${xml(item.text(2, Math.min(9, item.u16(0))))}">${blocks.join('')}</w:comment>`
    })
    this.parts['word/comments.xml'] = open('comments') + list.join('') + '</w:comments>'
    this.link('document', 'comments', 'comments.xml')
  }

  convert() {
    const { body } = this.file.stories
    const last = this.sections.length - 1
    const blocks = this.story(body.start, body.end, 'document')
    // המקטע האחרון: הסימן שלו הוא סוף הגוף
    this.parts['word/document.xml'] =
      open('document') +
      `<w:body>${blocks.join('') || '<w:p/>'}${this.sectionOf(Math.max(0, last))}</w:body></w:document>`
    this.notes('foot', TABLES.footTexts, 'footnotes', 'footnote', '<w:footnoteRef/>')
    this.notes('end', TABLES.endTexts, 'endnotes', 'endnote', '<w:endnoteRef/>')
    this.comments()
    this.parts['word/styles.xml'] = open('styles') + this.styles.xml(this.lists.has) + '</w:styles>'
    this.link('document', 'styles', 'styles.xml')
    this.parts['word/numbering.xml'] = open('numbering') + this.lists.xml() + '</w:numbering>'
    this.link('document', 'numbering', 'numbering.xml')
    this.parts['word/settings.xml'] =
      open('settings') +
      (this.settings.evenHeads ? '<w:evenAndOddHeaders/>' : '') +
      `<w:defaultTabStop w:val="${this.settings.tab}"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="11"/></w:compat></w:settings>`
    this.link('document', 'settings', 'settings.xml')
    for (const [name, list] of this.links)
      this.parts[`word/_rels/${name.split(' ')[0]}.xml.rels`] =
        `${HEAD}<Relationships xmlns="${RELS}">${list.join('')}</Relationships>`
    this.parts['_rels/.rels'] =
      `${HEAD}<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`
    this.parts['[Content_Types].xml'] = this.types()
    return { parts: this.parts, lost: this.lost, drawings: this.drawings }
  }

  types() {
    const kind = { document: 'document.main', header: 'header', footer: 'footer' }
    return (
      `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      ['png', 'jpeg', 'bmp', 'tiff', 'emf', 'wmf']
        .map(x => `<Default Extension="${x}" ContentType="image/${{ emf: 'x-emf', wmf: 'x-wmf' }[x] || x}"/>`)
        .join('') +
      Object.keys(this.parts)
        .filter(name => /^word\/\w+\.xml$/.test(name))
        .map(name => {
          const own = name.slice(5, -4).replace(/\d+$/, '')
          return `<Override PartName="/${name}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${kind[own] || own}+xml"/>`
        })
        .join('') +
      '</Types>'
    )
  }
}

/** @param {Uint8Array} bytes קובץ ‎.doc
 * @returns {Promise<{ parts: Record<string, Uint8Array | string>, lost: Record<string, number> }>} חלקי ה־docx, וכמה דברים לא הומרו */
export async function convertDoc(bytes) {
  const { parts, lost, drawings } = new Converter(bytes).convert()
  for (const [name, picture] of drawings) {
    const data = await unpacked(picture)
    if (data) parts[name] = data
    else {
      // ההפניה נשארת, והקורא של Word מציג במקומה ציון של תמונה חסרה
      delete parts[name]
      lost.pictures++
    }
  }
  return { parts, lost }
}
