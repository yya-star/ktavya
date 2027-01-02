// @ts-check
// מצב תאימות Word בקריאה – סגנונות, עיצוב ריצות ופסקאות של המסמך עצמו,
// ו־XML מקורי לכל פסקה שלא תיערך (W.orig), הערות על מה שלא מוצג, וסגנונות המסמך בסוף.
import { paragraphSnapshot } from '../../word/wordmode/paragraphPatch.js'
import { contentRecord } from '../../word/wordmode/contentPatch.js'
import { partRecords } from '../../word/wordmode/partedPatch.js'
import { refOf } from '../../word/wordmode/docLook.js'
import { readFrame } from './frame.js'
import { readCap } from './dropcap.js'
import { schema } from '../../doc/schema.js'
import { newId } from '../../util.js'
import { alignOf, styleKey, nodeSig, attrSig, changeSig } from '../../word/wordimport.js'
import { paragraphChange, rowsChange } from './track.js'
import { closest, rowsIn, tableParts } from '../../word/tableobject.js'
import { attr, child } from './parts.js'

// inline – קריאת התוכן של פסקה (מ־read.js); curPara – הסגנון של הפסקה שבקריאה (לעיצוב הריצות)
export function wordModeReader({ WM, W, warnings, counts, xmlOf, inline }) {
  let curPara = null,
    lastId = '' // הפסקה הקודמת שנרשמה
  function wordRunMarks(run, props, marks, inNote) {
    const txt = run.textContent
    const cs = !!child(props, 'rtl') || !!child(props, 'cs') || /[\u0590-\u05FF]/.test(txt) || !/[A-Za-z0-9]/.test(txt)
    const d = WM.rProps(props, {})
    const ps = curPara?.r || WM.dR
    const rs = attr(child(props, 'rStyle'), 'val')
    let eff = ps
    const ink = refOf(name => attr(child(props, 'color'), name))
    const out = marks
      .filter(m => !['bold', 'italic'].includes(m.type.name))
      .map(m => (ink && m.type.name === 'color' ? m.type.create({ ...m.attrs, ref: ink }) : m))
    if (rs && !inNote && WM.styleMap.has(rs) && rs !== WM.byName('character', /^Default Paragraph Font$/i)) {
      const key = styleKey(rs),
        c = WM.charStyle(rs)
      if (!/^(footnote|endnote) reference$/i.test(c.name)) {
        W.chars[key] = c
        out.push(schema.marks.wchar.create({ id: key }))
        eff = { ...ps, font: c.font || ps.font, size: c.size || ps.size }
      }
    }
    if ((cs ? d.bold : d.boldA) === true) out.push(schema.marks.bold.create())
    if ((cs ? d.italic : d.italicA) === true) out.push(schema.marks.italic.create())
    const font = cs ? d.font : d.fontA || d.font,
      size = cs ? d.size : d.sizeA
    const effFont = cs ? eff.font : eff.fontA || eff.font,
      effSize = cs ? eff.size : eff.sizeA || eff.size
    // בהערה סגנון התו אינו מוצג. מה שנקבע ישירות מולו מוצג תמיד, כדי ששינוי עיצוב אחר לא יחזיר את הטקסט לסגנון
    const under = inNote && rs && WM.styleMap.has(rs) ? WM.charStyle(rs) : {}
    if (font && (font !== effFont || (under.font && under.font !== font)))
      out.push(schema.marks.font.create({ family: font, ref: (cs || !d.fontA ? d.fontRef : d.fontARef) || null }))
    if (size && (size !== effSize || (under.size && under.size !== size)) && size >= 4 && size <= 1638)
      out.push(schema.marks.size.create({ pt: size }))
    return out
  }
  /** תוכן של פסקה בהערה: העיצוב שלה נמדד מול הסגנון שלה, ולא מול הפסקה שהציון עומד בה
   * @param {Element} p @param {() => any[]} read */
  function inNoteParagraph(p, read) {
    const outer = curPara
    curPara = WM.resolve(attr(child(child(p, 'pPr'), 'pStyle'), 'val') || WM.defaultParaId)
    const made = read()
    curPara = outer
    return made
  }
  // Only fold a plain Caption run. A field, bookmark or manually formatted
  // caption must remain an independent paragraph with its original XML.
  const plainCaptions = new WeakSet()
  function joinImageCaptions(nodes) {
    const result = []
    for (const node of nodes) {
      const prev = result.at(-1)
      const raw = prev?.type.name === 'image' && W.orig[prev.attrs.id]
      if (raw && !prev.attrs.caption && plainCaptions.has(node) && node.textContent) {
        const image = prev.type.create({ ...prev.attrs, caption: node.textContent })
        const caption = W.orig[node.attrs.id],
          kept = W.pictures[image.attrs.drawn]
        if (kept) kept.was.caption = node.textContent
        W.orig[image.attrs.id] = [nodeSig(image), raw[1] + caption[1], attrSig(image), null, null, changeSig(image)]
        result[result.length - 1] = image
      } else result.push(node)
    }
    return result
  }
  /** הפסקה כמו שהייתה בקובץ, ומה שלפיו יודעים אם נערכה @param {any} n @param {string} xml @param {boolean} bidi */
  const recordOf = (n, xml, bidi) => [
    nodeSig(n),
    xml,
    attrSig(n),
    n.isTextblock ? paragraphSnapshot(n, bidi) : null,
    n.isTextblock ? contentRecord(n) : null,
    changeSig(n)
  ]
  function wordParagraph(node) {
    const props = child(node, 'pPr')
    const sid = attr(child(props, 'pStyle'), 'val') || WM.defaultParaId
    const R = WM.resolve(sid)
    const d = WM.pProps(props, {})
    const p = { ...R.p, ...d }
    const key = sid ? styleKey(sid) : null
    if (key && !W.styles[key]) {
      W.styles[key] = WM.toKtavya(sid, R.p, R.r)
      if (R.p.num?.numId) W.styleNum[key] = R.p.num.numId + ':' + (R.p.num.ilvl || 0)
    }
    const size = R.r.size || R.r.sizeA || 11
    const em = tw => tw / (20 * size)
    const bidi = p.bidi === true
    // היישור של הסגנון נרשם לפסקה מימין לשמאל (wordimport.js). בפסקה משמאל לימין אותו jc הוא הצד השני
    const jc = d.jc || (!bidi && /^(left|right|start|end)$/.test(R.p.jc || '') ? R.p.jc : null)
    // רמת חלוקה של הסגנון → כותרת; ישירה על הפסקה → פסקה עם רמת חלוקה
    const level = R.p.outline != null && R.p.outline < 9 ? Math.min(4, R.p.outline + 1) : 0
    const outline = !level && d.outline != null && d.outline < 9 ? Math.min(4, d.outline + 1) : null
    const txt = node.textContent
    const attrs = {
      id: newId(),
      style: key,
      align: jc ? alignOf(jc, bidi) : null,
      // כיוון שנקבע בפסקה עצמה חל גם על עברית
      dir: !bidi && (d.bidi === false || (/[A-Za-z]/.test(txt) && !/[\u0590-\u05FF]/.test(txt))) ? 'ltr' : null,
      ...readFrame(props, bidi, 240, true),
      indentEnd: d.ind_end != null ? em(d.ind_end) : null,
      indent: d.ind_start != null ? em(d.ind_start) : null,
      firstIndent: d.first != null ? em(d.first) : d.hang != null ? -em(d.hang) : null,
      spaceBefore: d.before != null ? d.before : null,
      spaceAfter: d.after != null ? d.after : null,
      lineHeight: d.line && d.lineRule === 'auto' ? Math.round((d.line / 240) * 1000) / 1000 : null,
      lineExact: d.line && d.lineRule === 'exact' ? d.line / 20 : null,
      lineMin: d.line && d.lineRule === 'atLeast' ? d.line / 20 : null,
      ctxSpace: d.ctx != null ? d.ctx : null,
      widow: d.widow != null ? d.widow : null,
      mirror: d.mirror ? true : null,
      noLineNum: d.noLineNum ? true : null,
      cap: readCap(props),
      outline,
      keepNext: d.keepNext ? true : null,
      keepTogether: d.keepLines ? true : null,
      breakBefore: p.pageBefore ? 'page' : null,
      wnum: d.num?.numId != null ? (d.num.numId === '0' ? '0' : d.num.numId + ':' + (d.num.ilvl || 0)) : null
    }
    curPara = R
    const parts = inline(node)
    curPara = null
    // סוף הפסקה במעקב שייך לחלק האחרון שלה
    let tc = null
    const make = content =>
      level
        ? schema.nodes.heading.create({ ...attrs, tc, id: newId(), level, numbered: false }, content)
        : schema.nodes.paragraph.create({ ...attrs, tc, id: newId() }, content)
    const out = [],
      /** @type {{ el: Element, text: boolean }[]} */
      splits = [] // מה שחילק את הפסקה, והאם יש אחריו טקסט
    let run = []
    const flush = force => {
      if (run.length || force) {
        out.push(make(run))
        if (splits.length) splits[splits.length - 1].text = true
      }
      run = []
    }
    for (const x of parts) {
      if (x && x.split) {
        flush(false)
        out.push(x.split === 'page' ? schema.nodes.page_break.create({ id: newId() }) : x.node)
        splits.push({ el: x.el, text: false })
        if (x.split === 'page') counts.pageBreaks = (counts.pageBreaks || 0) + 1
      } else run.push(x)
    }
    tc = paragraphChange(node)
    flush(!out.length)
    if (
      sid === 'Caption' &&
      out.length === 1 &&
      out[0].isTextblock &&
      [...node.getElementsByTagNameNS('*', '*')].every(e =>
        ['pPr', 'pStyle', 'bidi', 'jc', 'r', 't'].includes(e.localName)
      )
    ) {
      plainCaptions.add(out[0])
    }
    // פסקה ריקה שכל תפקידה סוף מקטע: Word לא מונה אותה (word/wordnumbers.js)
    if (out.length === 1 && !out[0].content.size && child(props, 'sectPr')) W.ends.push(out[0].attrs.id)
    if (out.length === 1) W.orig[out[0].attrs.id] = recordOf(out[0], xmlOf(node), bidi)
    else {
      // תמונה או מעבר עמוד חילקו את הפסקה: כל החלקים יחד הם הפסקה המקורית (word/wordmode/partedPatch.js)
      W.parted ||= {}
      W.parted[out[0].attrs.id] = {
        ids: out.map(n => n.attrs.id),
        sigs: out.map(nodeSig),
        tcs: out.map(changeSig),
        xml: xmlOf(node),
        after: lastId,
        records: partRecords(node, splits, out, (n, part) => recordOf(n, xmlOf(part), bidi))
      }
    }
    lastId = out[out.length - 1].attrs.id
    return out
  }
  /** בתא יש רק פסקאות: כותרת נעשית פסקה, ומעבר עמוד לא מוצג. הרשומה של הפסקה המקורית מתאימה למה שנשאר
   * @param {any[]} read מה שנקרא מהתא @param {any[]} kept הפסקאות שבתא; פסקה שהיה בה רק מעבר עמוד נוספת להן */
  function inCell(read, kept) {
    const left = new Map(kept.map(n => [n.attrs.id, n]))
    read.forEach((n, i) => {
      const { id } = n.attrs,
        record = W.orig[id],
        now = left.get(id)
      if (record && now && now.type !== n.type) W.orig[id] = recordOf(now, record[1], record[3]?.rtl)
      if (record && n.type.name === 'page_break') {
        const empty = schema.nodes.paragraph.create({ id, tc: n.attrs.tc })
        W.orig[id] = recordOf(empty, record[1], false)
        const next = kept.findIndex(x => read.findIndex(r => r.attrs.id === x.attrs.id) > i)
        kept.splice(next < 0 ? kept.length : next, 0, empty)
      }
    })
    for (const n of read) {
      const parts = W.parted?.[n.attrs.id]
      if (!parts || parts.ids.every(id => left.has(id))) continue
      const ids = parts.ids.filter(id => left.has(id))
      delete W.parted[n.attrs.id]
      const rest = ids.map(id => left.get(id))
      if (ids.length) W.parted[ids[0]] = { ...parts, ids, sigs: rest.map(nodeSig), tcs: rest.map(changeSig) }
    }
  }
  // הערות על מה שלא מוצג ברושם
  function warnAbout(body, main, read) {
    const top = Array.from(body.children).map(n => n.localName)
    if (top.some(n => n === 'sdt' || n === 'customXml'))
      warnings.add('פקדי תוכן של Word מוצגים כטקסט רגיל, ונשמרים בקובץ.')
    const hf = read.names().filter(n => /^word\/(header|footer)\d*\.xml$/.test(n))
    const has = tag => main.getElementsByTagNameNS(main.namespaceURI, tag).length > 0
    if (main.getElementsByTagNameNS('*', 'txbxContent').length)
      warnings.add(
        'תיבות טקסט בגוף הפסקה מוצגות בתצוגה מקורבת. מבנה התיבה נשמר גם כשעורכים טקסט סמוך באותה פסקה. לחיצה כפולה מאפשרת עריכת טקסט בתיבה בעלת פסקה אחת וריצת טקסט אחת. תיבות מעוצבות מורכבות ניתנות לעריכה ב־Word.'
      )
    if (hf.length)
      warnings.add('הכותרת העליונה והתחתונה (כולל מספרי העמודים) אינן מוצגות ברושם, אבל נשמרות בקובץ כמו שהן.')
  }
  // סגנונות Word שהמסמך צריך (גם הבא בתור, הערות שוליים וסגנונות מהירים)
  function finish() {
    W.num = WM.numbering
    W.defaultPara = WM.defaultParaId ? styleKey(WM.defaultParaId) : null
    for (const [k, re] of /** @type {[string, RegExp][]} */ ([
      ['footText', /^footnote text$/i],
      ['footRef', /^footnote reference$/i],
      ['endText', /^endnote text$/i],
      ['endRef', /^endnote reference$/i]
    ]))
      W[k] = WM.byName(k.endsWith('Ref') ? 'character' : 'paragraph', re)
    for (const st of Object.values(W.styles)) {
      const nid =
        st.next && Object.keys(Object.fromEntries([...WM.styleMap.keys()].map(i => [styleKey(i), i]))).includes(st.next)
          ? [...WM.styleMap.keys()].find(i => styleKey(i) === st.next)
          : null
      if (nid && !W.styles[st.next]) {
        const R = WM.resolve(nid)
        W.styles[st.next] = WM.toKtavya(nid, R.p, R.r)
      } else if (!nid) st.next = ''
    }
    const ft = W.footText && WM.resolve(W.footText)
    if (ft) W.noteStyle = WM.toKtavya(W.footText, ft.p, ft.r)
    // סגנונות מהירים של המסמך (גם אם לא בשימוש) – כדי שאפשר יהיה להחיל אותם. סגנונות הכותרות באים תמיד, גם כשהקובץ מסתיר
    // אותם עד לשימוש: בלעדיהם פקודת הכותרת הייתה מוסיפה לקובץ סגנון שני באותו שם
    W.spare = [] // סגנונות כותרת שהקובץ הסתיר: בהמרה לחיבור עוברים רק אלה שנעשה בהם שימוש
    const isHeading = (/** @type {Element} */ s) => /^heading [1-4]$/i.test(attr(child(s, 'name'), 'val') || '')
    for (const [id, s] of WM.styleMap) {
      if (
        attr(s, 'type') !== 'paragraph' ||
        (!(child(s, 'qFormat') && !child(s, 'semiHidden')) && !isHeading(s)) ||
        Object.keys(W.styles).length > 60
      )
        continue
      const key = styleKey(id)
      if (W.styles[key]) continue
      const R = WM.resolve(id)
      W.styles[key] = WM.toKtavya(id, R.p, R.r)
      if (!child(s, 'qFormat') || child(s, 'semiHidden')) W.spare.push(key)
      if (R.p.num?.numId) W.styleNum[key] = R.p.num.numId + ':' + (R.p.num.ilvl || 0)
    }
  }
  // טבלה שהעורך לא יכול להציג לפי תאים – נשארת שלמה, בפסקה משלה
  function tableObject(table) {
    const { head, parts } = tableParts(table)
    const id = newId('obj')
    W.objects[id] = head.map(xmlOf).join('')
    const rows = parts.map(({ nodes, grid, texts, label }) => {
      const key = newId('obj')
      W.objects[key] = nodes.map(xmlOf).join('')
      // בתיבת טקסט אותו טקסט כתוב פעמיים (מבנה חדש ומבנה ישן), ולכן שם אין עריכה
      const boxed = nodes.some(n => n.getElementsByTagNameNS('*', 'txbxContent').length)
      if (!boxed && texts.some(row => row.length)) W.boxTexts[key] = texts
      const signs = Object.entries(rowsChange(nodes.flatMap(n => rowsIn(n, table))) || {})
      return schema.nodes.word_object.create(
        { key, label, grid: { ...grid, table: id } },
        null,
        signs.map(([kind, stamp]) => schema.marks[kind].create(stamp))
      )
    })
    counts.tables++
    warnings.add(
      closest(table, 'tc')
        ? 'טבלה שבתוך תא מוצגת בתצוגה מקורבת ונשמרת כמו שהיא. לחיצה כפולה על שורה מאפשרת לערוך את הטקסט שלה.'
        : 'טבלה במבנה מורכב מוצגת בתצוגה מקורבת ונשמרת כמו שהיא. לחיצה כפולה על שורה מאפשרת לערוך את הטקסט שלה.'
    )
    if (['footnoteReference', 'endnoteReference'].some(tag => table.getElementsByTagNameNS('*', tag).length))
      warnings.add('הערות שוליים שבתוך טבלה כזו אינן מוצגות, אבל נשמרות בקובץ.')
    return schema.nodes.paragraph.create({ id: newId(), spaceBefore: 0, spaceAfter: 0, firstIndent: 0 }, rows)
  }
  return { inNoteParagraph, inCell, tableObject, joinImageCaptions, wordRunMarks, wordParagraph, warnAbout, finish }
}
