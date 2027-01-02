// @ts-check
// readDocx – המרת מסמך Word למסמך רושם
import { runFonts } from './runFonts.js'
import { schema } from '../../doc/schema.js'
import { fxFromRPr } from '../../doc/runfx.js'
import { markedText } from '../../doc/underline.js'
import { isDocField } from '../../doc/fieldids.js'
import { dropStyleLang } from '../../doc/textlang.js'
import { ownLine, wordParaExtras } from './paraextras.js'
import { newId } from '../../util.js'
import { defaultSystems } from '../../doc/model.js'
import { alignOf, wordContext, changeSig, nodeSig } from '../../word/wordimport.js'
import { noteRecord } from '../../word/wordmode/noteLook.js'
import { textWidth } from '../../doc/picturesize.js'
import { closest } from '../../word/tableobject.js'
import { marksIntoParagraphs } from './rangemarks.js'
import { readAround } from '../../word/wordmode/around.js'
import { RefReader, readLinkRels, normalizeFields } from './refs.js'
import { readComments } from './comments.js'
import { readCore } from '../docxcore.js'
import { twipsToMm } from '../ooxml.js'
import { readFrame } from './frame.js'
import { readHighlight } from '../highlight.js'
import { TAB_GAP } from '../../doc/tabplan.js'
import { readDecor } from './decor.js'
import {
  MATH_NS,
  attr,
  child,
  imageSizes,
  pageGeometry,
  PICTURE_LOST,
  readImages,
  readKtavyaMeta,
  readKtavyaHints,
  word,
  zipParts
} from './parts.js'
import { joinVertical, readRowSize, readTableWidth } from './tablesize.js'
import { readTableLook } from './tablelook.js'
import { lean } from './tablelean.js'
import { inked } from '../export/docxtablelook.js'
import { readHeads } from './headers.js'
import { sectionReader } from './sections.js'
import { dividerReader } from './dividers.js'
import { titleReader } from './titles.js'
import { headingLook } from './headinglook.js'
import { listReader } from './lists.js'
import { joinChapter, mergeCaptions } from './captions.js'
import { readNoteProps } from '../export/docxnoteprops.js'
import { ownMark } from './notemark.js'
import { wordModeReader } from './wordpara.js'
import { textStyleReader } from './textstyles.js'
import { wordObjectInline, drawingInline } from './drawings.js'
import { lostPictures, pictureOf } from './lostpicture.js'
import { readObjects } from './objects.js'
import { formulaInline, isFormula } from './formula.js'
import { isRuby, rubyInline } from './ruby.js'
import { readDrawings } from './shapes.js'
import { sectionRoom } from './columns.js'
import { NoteKinds } from '../../word/wordmode/notesystems.js'
import { ForeignNotes } from '../../word/foreignnotes.js'
import { changeKind, lineMarks, markChange, paragraphChange, readChange, wholeTableChange } from './track.js'
import { CAP_MARK, hintsByParagraph, applyHint } from '../../doc/wordhints.js'

const HEAD_CUT =
  'בכותרת עליונה או תחתונה אחת לפחות יש יותר משלוש שורות, או כמה תמונות באותו מקום. השורות והתמונות הנוספות לא הומרו.'

export async function readDocx(buffer, opts = {}) {
  const read = zipParts(buffer)
  const [main, styles, footnotes, endnotes, numbering] = await Promise.all(
    ['document', 'styles', 'footnotes', 'endnotes', 'numbering'].map(part => read('word/' + part + '.xml'))
  )
  imageSizes.clear()
  const warnings = new Set(),
    unseen = () => warnings.add(PICTURE_LOST)
  const images = await readImages(read, unseen),
    lost = await lostPictures(read, images),
    { title = '', ...props } = await readCore(read)
  const ktMeta = await readKtavyaMeta(read)
  // מצב תאימות Word – סגנונות, מספור וגופנים של המסמך עצמו; פסקאות שלא נערכו נשמרות בשמירה כמו במקור
  const WM = opts.word ? await wordContext(read, styles, numbering) : null
  // רמזי עיצוב של רושם לפסקאות שאין להן מקבילה ב־Word (לא במצב Word – שם הפסקה נשמרת כמו במקור)
  const hintOf = WM ? new Map() : hintsByParagraph(main, await readKtavyaHints(read), word)
  const W = WM
    ? {
        styles: {},
        chars: {},
        orig: {},
        notes: {},
        objects: {},
        pictures: {},
        boxTexts: {},
        tables: {},
        styleNum: {},
        ends: []
      }
    : null
  const serializer = WM ? new XMLSerializer() : null
  // קישורים, סימניות, הפניות, מפתח ותוכן עניינים (במצב Word – נשמרים כמו שהם ב־XML המקורי)
  const RR = WM ? null : new RefReader(await readLinkRels(read), ktMeta, { title, author: props.author })
  if (RR) for (const part of [main, footnotes, endnotes]) normalizeFields(part?.documentElement || part)
  else marksIntoParagraphs(main)
  // הערות מגיה (comments.xml)
  const CR = await readComments(read, WM ? null : ktMeta)
  if (CR) for (const part of [main, footnotes, endnotes]) CR.tag(part)
  const rootNs =
    WM && main
      ? Array.from(main.attributes)
          .filter(a => a.name.startsWith('xmlns'))
          .map(a => a.name + '="' + a.value + '"')
      : []
  const xmlOf = node => {
    let x = serializer.serializeToString(node)
    for (const d of rootNs) x = x.split(' ' + d).join('')
    return x
  }
  // מערכת הביאורים של כל הערה לפי הסגנון שלה ("כתביא – <שם>", מזהה KtavyaNote_<id>); מערכות שלא מוכרות נוצרות
  const systems = (ktMeta?.systems || defaultSystems()).map(s => ({ ...s }))
  const addedSystems = []
  const sysKey = sid => String(sid).replace(/[^A-Za-z0-9]/g, '') || 'x'
  const WN = WM ? new NoteKinds(WM) : null // סוגי ההערות של מסמך Word, לפי הסגנונות שלו
  function systemOf(styleIds, fallback) {
    if (WN) return fallback === 's4' ? WN.of(styleIds[0], styleIds[1]) : fallback
    for (const sid of styleIds.filter(Boolean)) {
      const byId = /^Ktavya(?:Note|Ref)_(\w+)$/.exec(sid)
      if (byId) {
        const s = systems.find(x => sysKey(x.id) === byId[1])
        if (s) return s.id
      }
      const nm = attr(child(styleMap.get(sid), 'name'), 'val') || ''
      const named = /^(?:כתביא|רושם)\s*[–-]\s*(.+?)(?:\s*[–-]\s*ציון)?$/.exec(nm.trim())
      if (named) {
        let s = systems.find(x => x.name === named[1].trim())
        if (!s) {
          const base = systems.find(x => x.id === fallback) || defaultSystems()[3]
          let n = 7
          while (systems.some(x => x.id === 's' + n)) n++
          s = { ...base, id: 's' + n, name: named[1].trim(), key: '', role: base.role }
          systems.push(s)
          addedSystems.push(s.name)
        }
        return s.id
      }
    }
    return fallback
  }
  // רוחב אזור הטקסט (לחישוב רוחב התמונות באחוזים)
  const sect = main && Array.from(main.getElementsByTagNameNS(main.namespaceURI, 'sectPr')).at(-1)
  // הערות שוליים בטורים (Word 2013 ואילך: w15:footnoteColumns בהגדרות המקטע; מספר אחד לכל ההערות).
  // התכונה w:val במרחב השמות של w, לא של w15 – ולכן לא דרך attr
  const fcEl = sect && Array.from(sect.children).find(n => n.localName === 'footnoteColumns')
  const footCols = fcEl
    ? Math.min(3, Math.max(1, Math.round(+[...fcEl.attributes].find(a => a.localName === 'val')?.value || 1)))
    : 1
  const pgW = +attr(child(sect, 'pgSz'), 'w') || 11906,
    mar = child(sect, 'pgMar')
  const saved = WM ? null : ktMeta?.layout?.page || null
  // בקובץ שיצא מרושם התמונות נמדדו לפי הדף של החיבור, גם כשלמקטע האחרון יש דף אחר
  const textW = saved
    ? textWidth(saved) * 36000 // מ״מ → EMU
    : Math.max(2000, pgW - (+attr(mar, 'left') || 1440) - (+attr(mar, 'right') || 1440)) * 635 // twips → EMU
  // רוחב הטור במקום של תמונה; ב־w:cols של המקטע שבו היא נמצאת (במצב Word – לפי העמוד, כמו בשמירה)
  const roomAt = node => (WM ? textW : sectionRoom(main, node, textW))
  // צורות, תרשימים ותיבות טקסט של רושם חוזרים להיות ניתנים לעריכה
  const objects = await readObjects(ktMeta)
  // צורות, תיבות טקסט ותרשימים של Word עצמו. במצב Word הם נשמרים כמו שהם
  const shapes = WM ? null : await readDrawings(read, { main, styles, numbering, ktMeta, textW, roomAt, sect })
  const body = child(main, 'body')
  if (!word(main, 'document') || !body) throw new Error('לא נמצא גוף מסמך Word תקין.')
  const readDivider = WM ? null : dividerReader(main, ktMeta?.dividers) // לפני שהציורים של רושם נמחקים
  const titles = WM ? null : titleReader(main, ktMeta?.titles) // דפי שער של רושם
  const { baseFont, baseSize, runFont, runSize } = runFonts(main, titles?.holds)
  const styleMap = new Map(
    Array.from(styles?.children || [])
      .filter(n => word(n, 'style'))
      .map(n => [attr(n, 'styleId'), n])
  )
  const foreign = WM ? null : new ForeignNotes(styleMap)
  const TS = WM ? null : textStyleReader(styleMap, ktMeta) // סגנונות תו
  const noteParts = { footnoteReference: footnotes, endnoteReference: endnotes }
  const notes = new Map()
  for (const [reference, part] of Object.entries(noteParts)) {
    const kind = reference.replace('Reference', '')
    for (const note of part?.children || []) {
      if (word(note, kind) && !attr(note, 'type')) notes.set(reference + ':' + attr(note, 'id'), note)
    }
  }
  let curHeading = false
  const counts = { footnotes: 0, endnotes: 0, tables: 0 },
    bySys = {}
  const settings = await read('word/settings.xml')
  const mirrorSetting = child(settings, 'mirrorMargins')
  const mirror = !!mirrorSetting && !['0', 'false', 'off'].includes(attr(mirrorSetting, 'val'))
  const S = sectionReader(main, counts, { saved, mirror, titles }),
    { sectionAfter } = S // מקטעים
  // כותרות ומספרי עמודים. במצב Word הם נשארים בקובץ כמו שהם
  const heads = WM
    ? null
    : await readHeads(
        read,
        main,
        S.allSects,
        settings,
        saved,
        s => !!titles?.isTitle(s),
        unseen,
        () => warnings.add(HEAD_CUT)
      )
  if (heads) S.setMore(heads.sections)
  const LR = listReader(numbering, counts),
    { numDefs, numInfo } = LR // רשימות ממוספרות
  const WR = WM ? wordModeReader({ WM, W, warnings, counts, xmlOf, inline }) : null // מצב Word
  const wordRunMarks = WR?.wordRunMarks,
    wordParagraph = WR?.wordParagraph
  const captions = new Set()
  /** @type {Map<any, { name: string, font: string }>} */
  const wordStyles = new Map()
  // ריווח השורות של הסגנון, כמו שהוא נכתב לקובץ (io/export/docx.js)
  const usualLine = level => {
    const { heading, para } = ktMeta.styles || {},
      st = level ? heading?.[Math.min(level, 4)] : para?.[ktMeta.settings?.defaultStyle] || para?.body
    return st?.lh || 1.3
  }
  const line = () => schema.nodes.hard_break.create()
  const text = value => schema.text(value)
  function paragraphInfo(p) {
    const props = child(p, 'pPr')
    const styleId = attr(child(props, 'pStyle'), 'val')
    const style = styleMap.get(styleId)
    // רמת חלוקה של הסגנון → כותרת; רמת חלוקה ישירה על פסקה רגילה → פסקה עם רמת חלוקה (outline)
    const outline = attr(child(child(style, 'pPr'), 'outlineLvl'), 'val'),
      direct = attr(child(props, 'outlineLvl'), 'val')
    const named = /^(?:heading|כותרת)[ _-]*([1-9])$/i.exec(attr(child(style, 'name'), 'val') || styleId || '')
    const level = /^[0-8]$/.test(outline || '') ? +outline + 1 : Number(named?.[1] || 0)
    const extras = wordParaExtras(props, child, attr, level ? null : direct) // לפחות, בלי רווח באותו סגנון, יתומה/אלמנה, מראה, רמת חלוקה
    if (ktMeta) Object.assign(extras, ownLine(child(props, 'spacing'), attr, usualLine(level)))
    const numPr = child(props, 'numPr') || child(child(style, 'pPr'), 'numPr')
    let num = null
    if (numPr) {
      const numId = attr(child(numPr, 'numId'), 'val'),
        ilvl = +(attr(child(numPr, 'ilvl'), 'val') || 0)
      if (numId && numId !== '0' && numDefs.has(numId))
        num = { numId, ilvl: Math.min(ilvl, 8), ind: null, counts: undefined }
      else if (numId && numId !== '0') warnings.add('חלק מהמספור האוטומטי לא נמצא בקובץ ולכן לא יובא.')
    }
    if (level > 4) warnings.add('כותרות ברמה 5 ומטה יובאו כרמה 4 (ברושם יש ארבע רמות כותרת).')
    // כיוון: פסקה בלי bidi שכולה לועזית היא משמאל לימין
    const bidiEl = child(props, 'bidi') || child(child(style, 'pPr'), 'bidi')
    const bidi = bidiEl && !['0', 'false', 'off'].includes(attr(bidiEl, 'val'))
    const txt = p.textContent
    const foreign = /[A-Za-z]/.test(txt) && !/[\u0590-\u05FF]/.test(txt)
    // רושם כותב bidi=0 רק בפסקה שהכיוון שלה נקבע משמאל לימין
    const dir = !bidi && (foreign || (ktMeta && child(props, 'bidi'))) ? 'ltr' : null
    const jc = attr(child(props, 'jc'), 'val'),
      align = jc ? alignOf(jc, !!bidi) : undefined
    const ind = child(props, 'ind'),
      first = +attr(ind, 'firstLine') || 0
    // הזחה תלויה והזחה מההתחלה (בפסקה שאינה ברשימה)
    const hang = +attr(ind, 'hanging') || 0,
      start = +(attr(ind, 'start') || attr(ind, bidi ? 'right' : 'left')) || 0
    // הזחה של הפסקה עצמה גוברת על זו של הרשימה
    const from = +(attr(ind, 'start') || attr(ind, 'left')) || 0
    if (num && from && !ktMeta) num.ind = { start: from, hang: hang || -first }
    const firstIndent =
      first > 60 ? Math.round((first / 240) * 10) / 10 : hang > 60 ? -Math.round((hang / 240) * 10) / 10 : null
    const runProps = child(props, 'rPr')
    // הזחות ביחידות em: בייצוא שמסומן indentUnit=size הן חושבו לפי גודל סימן הפסקה (כמו בעורך).
    // בקובץ ישן יותר, או בקובץ שלא יצא מרושם, em הוא 12 נקודות – כמו שהיה.
    const markSize = (+attr(child(runProps, 'szCs'), 'val') || +attr(child(runProps, 'sz'), 'val')) / 2
    const points = ktMeta?.indentUnit === 'size' && markSize >= 4 && markSize <= 96 ? markSize : 0
    const scale = hintOf.get(p)?.hang || !points ? 240 : points * 20
    const indent = attr(ind, 'start') != null || start !== 0 ? start / scale : null
    const pbb = child(props, 'pageBreakBefore')
    const pageBefore = !!pbb && !['0', 'false', 'off'].includes(attr(pbb, 'val'))
    const kl = child(props, 'keepLines'),
      keepTogether = (!!kl && !['0', 'false', 'off'].includes(attr(kl, 'val'))) || null
    const kn = child(props, 'keepNext'),
      keepNext = (!!kn && !['0', 'false', 'off'].includes(attr(kn, 'val'))) || null
    const caption = /^caption$|^כיתוב/i.test(attr(child(style, 'name'), 'val') || styleId || '')
    const frame = readFrame(props, bidi, points > 0 ? points * 20 : 240) // הזחה מהסוף, גבול, הצללה, טאבים
    // שם הסגנון ב־Word והגופן שלו – למיפוי לסגנונות רושם בהמרה (io/fileops/stylemap.js)
    const rf = child(child(style, 'rPr'), 'rFonts')
    const wordStyle =
      style && !level && !caption
        ? { name: attr(child(style, 'name'), 'val') || styleId, font: attr(rf, 'cs') || attr(rf, 'ascii') || '' }
        : null
    return {
      wordStyle,
      level: Math.min(level, 4),
      align,
      num,
      dir,
      firstIndent,
      indent,
      pageBefore,
      keepTogether,
      keepNext,
      caption,
      frame,
      extras
    }
  }
  function inline(node, marks = [], inNote = false) {
    // שומרים את הציור ואת שני ענפי התאימות כשעורכים טקסט סמוך.
    // תמונה שעומדת לבד היא עדיין צומת תמונה רגיל שאפשר לערוך.
    const whole = ['AlternateContent', 'drawing', 'pict'].includes(node.localName)
    if (WM && !inNote && (whole || (word(node, 'object') && !pictureOf(node)))) {
      const o = wordObjectInline(node, { W, images, lost, counts, warnings, textW, xmlOf, inline, line, text })
      if (o) return o
    }
    const asOne = WM && (isFormula(node) ? formulaInline : isRuby(node) ? rubyInline : null)
    const one = asOne && asOne(node, W, inNote ? x => serializer.serializeToString(x) : xmlOf)
    if (one) return [one]
    // mc:AlternateContent מכיל את אותו אובייקט פעמיים (Choice ו־Fallback) – לוקחים רק אחד
    if (node.localName === 'AlternateContent') {
      const alt =
        Array.from(node.children).find(c => c.localName === 'Choice') ||
        Array.from(node.children).find(c => c.localName === 'Fallback')
      return alt ? Array.from(alt.children).flatMap(c => inline(c, marks, inNote)) : []
    }
    // נוסחה (OMML) – הטקסט שלה נשמר כטקסט רגיל
    if (node.localName === 't' && node.namespaceURI === MATH_NS) {
      warnings.add(
        WM
          ? 'נוסחאות מוצגות כטקסט רגיל ונשמרות בקובץ. נוסחה שעורכים את הטקסט שלה הופכת לטקסט רגיל.'
          : 'נוסחאות יובאו כטקסט רגיל.'
      )
      return node.textContent ? [schema.text(node.textContent, marks)] : []
    }
    if (changeKind(node))
      return markChange(
        node,
        Array.from(node.children).flatMap(c => inline(c, marks, inNote))
      )
    if (word(node, 'pPr') || word(node, 'rPr') || word(node, 'instrText') || (WM && word(node, 'delInstrText')))
      return []
    if (markParts.has(node)) return []
    if (word(node, 't') || word(node, 'delText')) return markedText(schema, node.textContent || '', marks)
    if (word(node, 'tab')) return markedText(schema, '\t', marks)
    if (word(node, 'noBreakHyphen')) return [schema.text('\u2011', marks)]
    if (word(node, 'softHyphen')) return [schema.text('\u00ad', marks)]
    if (word(node, 'sym')) {
      const c = parseInt(attr(node, 'char') || '', 16)
      return c && !(c >= 0xf000 && c <= 0xf0ff) ? [schema.text(String.fromCodePoint(c), marks)] : []
    }
    if (word(node, 'br') && attr(node, 'type') === 'page') return inNote ? [line()] : [{ split: 'page', el: node }]
    if (word(node, 'br') && attr(node, 'type') === 'column' && !inNote)
      return WM ? [schema.nodes.hard_break.create({ col: true })] : [{ split: 'column' }]
    if (word(node, 'br') || word(node, 'cr')) return [line()]
    if (word(node, 'drawing') || word(node, 'pict') || word(node, 'object'))
      return drawingInline(node, marks, inNote, {
        WM,
        W,
        images,
        lost,
        counts,
        warnings,
        textW,
        roomAt,
        objects,
        shapes,
        caps: ktMeta?.caps,
        own: !!ktMeta,
        xmlOf,
        inline,
        line,
        text
      })
    if (word(node, 'hyperlink') && RR) {
      const mark = RR.linkMark(node),
        kids = Array.from(node.children).flatMap(c => inline(c, marks, inNote))
      return mark ? kids.map(n => (n.isText ? n.mark(mark.addToSet(n.marks)) : n)) : kids
    }
    if (word(node, 'hyperlink'))
      warnings.add('הקישורים נשמרים בקובץ, אבל אי אפשר ללחוץ עליהם או לשנות את הכתובת שלהם כאן.')
    if (word(node, 'fldSimple') && RR) {
      const f = RR.inlineField(node)
      // העיצוב של פרט מהמסמך – כמו של הטקסט שהשדה הציג
      const shown = f && isDocField(f.attrs.to) && Array.from(node.children).flatMap(c => inline(c, [], inNote))[0]
      if (f) return [shown ? f.mark(shown.marks) : f]
    }
    if (word(node, 'r')) {
      const props = child(node, 'rPr')
      const enabled = name => {
        const value = child(props, name)
        return value && !['0', 'false', 'off', 'none'].includes(attr(value, 'val'))
      }
      marks = [
        [enabled('b') || enabled('bCs'), 'bold'],
        [enabled('i') || enabled('iCs'), 'italic'],
        [attr(child(props, 'vertAlign'), 'val') === 'superscript', 'sup'],
        [attr(child(props, 'vertAlign'), 'val') === 'subscript', 'sub']
      ]
        .filter(([on]) => on)
        .map(([, kind]) => schema.marks[/** @type {string} */ (kind)].create())
      marks.push(...fxFromRPr(props, child, attr, schema)) // קו תחתון לפי סוג וצבע, קו חוצה כפול, מוסתר, הגבהה, ריווח, אותיות
      const named = TS?.markOf(props)
      if (named) marks.push(named)
      // צבע, הדגשת רקע, גופן וגודל שאינם הנפוצים במסמך
      const color = attr(child(props, 'color'), 'val')
      if (color && /^[0-9a-f]{6}$/i.test(color) && !/^0{6}$/.test(color))
        marks.push(schema.marks.color.create({ color: '#' + color.toLowerCase() }))
      const back = readHighlight(props)
      if (back) marks.push(schema.marks.highlight.create({ color: back }))
      if (WM) marks = wordRunMarks(node, props, marks, inNote)
      // בכותרות ובהערות הגופן והגודל באים מהסגנון של רושם
      else if (!inNote && !curHeading) {
        const f = runFont(props)
        if (f && f !== baseFont) marks.push(schema.marks.font.create({ family: f }))
        const z = runSize(props)
        if (z && z !== baseSize && z >= 5 && z <= 72) marks.push(schema.marks.size.create({ pt: z }))
      }
      if (curHeading && !WM) marks = marks.filter(m => m.type.name !== 'bold')
      if (CR) marks = CR.marks(node, marks)
    }
    const kind = node.localName
    if (!inNote && Object.hasOwn(noteParts, kind) && word(node, kind)) {
      const source = notes.get(kind + ':' + attr(node, 'id'))
      if (!source) {
        warnings.add('במסמך נמצא ציון בלי טקסט של הערה.')
        return [text('[הערה חסרה]')]
      }
      const paras = Array.from(source.getElementsByTagNameNS(source.namespaceURI, 'p'))
      const content = paras.flatMap((p, i) => {
        const marks = i ? lineMarks(paras[i - 1]) : []
        const inner = () => inline(p, [], true)
        return [
          ...(i ? [line().mark(marks)] : []),
          ...noteItem(p, !i, marks),
          ...(WR ? WR.inNoteParagraph(p, inner) : inner())
        ]
      })
      const mark = takeOwnMark(node, content)
      // רווח אחרי ציון ההערה בתחילת הטקסט
      const from = content[0]?.type.name === 'list_mark' ? 1 : 0
      while (content[from]?.isText && /^\s/.test(content[from].text)) {
        const rest = content[from].text.replace(/^\s+/, '')
        content.splice(from, 1, ...(rest ? [schema.text(rest, content[from].marks)] : []))
      }
      const foot = kind === 'footnoteReference'
      counts[foot ? 'footnotes' : 'endnotes']++
      const pStyle = paras.length ? attr(child(child(paras[0], 'pPr'), 'pStyle'), 'val') : null
      const rStyle = attr(child(child(node.parentNode, 'rPr'), 'rStyle'), 'val')
      const sys = systemOf([pStyle, rStyle], foot ? 's4' : 's5')
      bySys[sys] = (bySys[sys] || 0) + 1
      const nn = schema.nodes.note.create({ id: newId(), sys, mark }, content)
      if (sys === 's4') foreign?.see(nn.attrs.id, pStyle, rStyle)
      if (RR && word(node.parentNode, 'r')) RR.noteRefBookmarks(node.parentNode, nn.attrs.id)
      if (W && word(node.parentNode, 'r')) W.notes[nn.attrs.id] = noteRecord(nn, xmlOf(node.parentNode), sys)
      return [nn]
    }
    return Array.from(node.children).flatMap(c => inline(c, marks, inNote))
  }
  /** הסימן של פסקה ממוספרת בהערה @param {any} p @param {boolean} opens הפסקה הראשונה של ההערה
   * @param {readonly any[]} marks הסימנים של מעבר השורה שלפניה: פריט שנוסף במעקב נוסף עם המספר שלו */
  function noteItem(p, opens, marks) {
    const { num } = WM ? { num: null } : paragraphInfo(p)
    if (opens || !num) LR.noteItems.gap()
    const added = marks.filter(m => m.type.name === 'ins')
    return num ? [schema.nodes.list_mark.create({ li: LR.noteItems.read(num) }, null, added)] : []
  }
  /** סימנים של הערות, שנקראו עם הציון @type {WeakSet<Element>} */
  const markParts = new WeakSet()
  // הערה עם סימן משלה: הסימן כתוב אחרי הציון, ושוב בתחילת ההערה
  function takeOwnMark(node, content) {
    const own = ownMark(node)
    if (!own) return null
    const { mark, parts } = own,
      first = content[0]
    for (const part of parts) markParts.add(part)
    if (first?.isText && first.text.startsWith(mark)) {
      const rest = first.text.slice(mark.length)
      content.splice(0, 1, ...(rest ? [schema.text(rest, first.marks)] : []))
    }
    return mark
  }
  /** פסקה ממוספרת בתא: הפריט, וההזחה שלו במקום ההזחה של הפסקה @param {any} n */
  function itemOf(n) {
    const num = WM ? null : numInfo.get(n)
    if (!num) LR.cellItems.gap()
    return num ? { li: LR.cellItems.read(num, num.ind), ...(num.ind ? { indent: null, firstIndent: null } : {}) } : {}
  }
  function simpleTable(table) {
    const rows = Array.from(table.children).filter(n => word(n, 'tr'))
    // במצב Word טבלה פנימית נשמרת כאובייקט בתוך התא, ולכן רק מה ששייך לטבלה עצמה קובע
    const own = tag => {
      const found = Array.from(table.getElementsByTagNameNS(table.namespaceURI, tag))
      return WM ? found.filter(n => closest(n, 'tbl') === table) : found
    }
    const allRows = own('tr')
    if (!rows.length || allRows.length !== rows.length) return null
    const grid = rows.map(row => Array.from(row.children).filter(n => word(n, 'tc')))
    for (const tag of ['hMerge', 'gridBefore', 'gridAfter']) if (own(tag).length) return null
    // במצב Word מה שבתוך פסקה או במאפייני השורה נשמר עם המקור; מחוצה לו השינויים במעקב נקראים (track.js)
    const kept = n => (WM || changeKind(n)) && (closest(n, 'p') || closest(n, 'trPr'))
    for (const tag of ['sdt', 'customXml', 'ins', 'del']) if (own(tag).some(n => !kept(n))) return null
    // תא ממוזג לגובה (vMerge) – הטקסט נשאר בתא העליון, ובשורות שמתחתיו תא ריק
    const vCont = cell => {
      const m = child(child(cell, 'tcPr'), 'vMerge')
      return !!m && attr(m, 'val') !== 'restart'
    }
    // תא ממוזג לרוחב (gridSpan) נשמר כתא רחב; כל השורות חייבות להגיע לאותו מספר עמודות
    const span = cell => Math.max(1, +attr(child(child(cell, 'tcPr'), 'gridSpan'), 'val') || 1)
    const widthOf = cells => cells.reduce((a, c) => a + span(c), 0)
    if (!grid[0].length || grid.some(cells => widthOf(cells) !== widthOf(grid[0]))) return null
    if (!WM) LR.cellItems.newTable()
    const { fit, widths } = readTableWidth(table, grid, widthOf(grid[0]))
    const look = readTableLook(table, grid, widthOf(grid[0]), { styles: styleMap, plain: !!WM })
    const made = grid.map((cells, index) => {
      let column = 0
      const header = child(child(rows[index], 'trPr'), 'tblHeader')
      const cellType =
        header && !['false', '0', 'off'].includes(attr(header, 'val'))
          ? schema.nodes.table_header
          : schema.nodes.table_cell
      return cells.map((cell, place) => {
        const continuation = vCont(cell)
        const hasContent =
          continuation &&
          ['t', 'drawing', 'object', 'footnoteReference', 'endnoteReference'].some(tag =>
            Array.from(cell.getElementsByTagNameNS('*', tag)).some(item => tag !== 't' || item.textContent.length > 0)
          )
        if (hasContent) warnings.add('נמצא תוכן בתא המשך של מיזוג אנכי. הוא מוצג בתא נפרד כדי לשמור על הטקסט.')
        const inner = continuation && !hasContent && !WM ? [] : blocks(cell)
        LR.cellItems.gap()
        const paragraphs = inner
          .filter(n => n.isTextblock)
          .map(n => schema.nodes.paragraph.create({ ...n.attrs, ...itemOf(n) }, n.content))
        if (WM) WR.inCell(inner, paragraphs)
        const fill = attr(child(child(cell, 'tcPr'), 'shd'), 'fill')
        const background = /^[a-f0-9]{6}$/i.test(fill || '') ? '#' + fill.toUpperCase() : null
        const colwidth = widths && widths.slice(column, column + span(cell))
        column += span(cell)
        const va = attr(child(child(cell, 'tcPr'), 'vAlign'), 'val')
        const valign = va === 'center' ? 'middle' : va === 'bottom' ? 'bottom' : null
        const { fill: areaFill, ink, bold, ...own } = look.cell(index, place)
        const node = cellType.createAndFill(
          { colspan: span(cell), background: background || areaFill, colwidth, valign, ...own },
          paragraphs.map(p => inked(p, { ink, bold }))
        )
        return { node, follows: continuation && !hasContent }
      })
    })
    const joined = joinVertical(made, !!WM)
    const lines = joined.map((cells, i) =>
      schema.nodes.table_row.createChecked(
        { ...readRowSize(rows[i]), tc: readChange(child(rows[i], 'trPr')) },
        cells.map(c => c.node)
      )
    )
    counts.tables++
    const read0 = lean(schema.nodes.table.createChecked({ ...look.table, fit }, lines), look, !!WM),
      tableNode = WM ? read0 : wholeTableChange(read0),
      nodes = tableNode.content.content,
      { fit: _, ...original } = tableNode.attrs
    if (W) {
      const first = tableNode.firstChild?.firstChild?.firstChild,
        tcPrOf = cell => (child(cell, 'tcPr') ? xmlOf(child(cell, 'tcPr')) : '')
      // תאי ההמשך נכתבים חזרה כמו שהיו, לפי העמודה שלהם
      const contsOf = r => {
        const kept = new Set(joined[r].map(c => c.index)),
          conts = {}
        let column = 0
        grid[r].forEach((cell, i) => {
          if (!kept.has(i)) conts[column] = { tcPr: tcPrOf(cell), xml: xmlOf(cell) }
          column += span(cell)
        })
        return conts
      }
      if (first?.attrs.id)
        W.tables[first.attrs.id] = {
          pre: Array.from(table.children)
            .filter(n => !word(n, 'tr'))
            .map(xmlOf)
            .join(''),
          ...original,
          fit,
          widths,
          complex: ['gridSpan', 'vMerge'].some(tag => own(tag).length > 0),
          // כל תאי ההמשך הצטרפו לתא שמעליהם
          joined: joined.every((cells, r) => cells.every(c => !vCont(grid[r][c.index]))),
          rows: rows.map((r, i) => ({
            size: readRowSize(r),
            header: nodes[i].firstChild?.type.name === 'table_header',
            fills: nodes[i].content.content.map(cell => cell.attrs.background),
            valigns: nodes[i].content.content.map(cell => cell.attrs.valign),
            edges: nodes[i].content.content.map(cell => cell.attrs.edges),
            pads: nodes[i].content.content.map(cell => cell.attrs.pad),
            turns: nodes[i].content.content.map(cell => cell.attrs.turn),
            ids: nodes[i].content.content.map(cell => cell.content.content.map(p => p.attrs.id).filter(Boolean)),
            ex: child(r, 'tblPrEx') ? xmlOf(child(r, 'tblPrEx')) : '',
            tc: changeSig(nodes[i]),
            trPr: child(r, 'trPr') ? xmlOf(child(r, 'trPr')) : '',
            cells: joined[i].map(c => tcPrOf(grid[i][c.index])),
            conts: contsOf(i)
          }))
        }
    }
    return [tableNode]
  }
  let pendingTitle = null
  // אות פתיחה של Word – פסקה עם w:framePr w:dropCap, שבה רק האות; היא מצטרפת לפסקה שאחריה (dropcap = מספר השורות)
  let pendingDrop = null
  const dropOf = node => {
    const fp = child(child(node, 'pPr'), 'framePr'),
      d = attr(fp, 'dropCap'),
      own = [...node.getElementsByTagNameNS('*', 'bookmarkStart')]
        .map(b => attr(b, 'name') || '')
        .find(name => name.startsWith(CAP_MARK))
    if (own) return Math.max(2, Math.min(4, parseInt(own.slice(CAP_MARK.length)) || 3))
    return d && d !== 'none' ? Math.max(2, Math.min(4, +attr(fp, 'lines') || 3)) : 0
  }
  /** @type {Map<Element, any[]>} הבלוקים שנקראו מכל אלמנט */
  const made = new Map()
  const blocks = parent =>
    Array.from(parent.children).flatMap(node => {
      const nodes = titles?.any && parent === body ? titles.block(node, () => blockOf(node)) : blockOf(node)
      if (WM) made.set(node, nodes)
      return nodes
    })
  function blockOf(node) {
    if (word(node, 'p') && WM) return wordParagraph(node)
    const rule = readDivider?.(node)
    if (rule) {
      const sp = child(child(node, 'pPr'), 'sectPr'),
        nb = sp && sectionAfter(sp, node)
      return nb ? [rule, nb] : [rule]
    }
    if (word(node, 'p') && RR) {
      // כותרת של תוכן עניינים / מפתח, ופסקה שכולה שדה TOC / INDEX
      const sname = sid => attr(child(styleMap.get(sid), 'name'), 'val') || sid
      const title = RR.titleOf(node, sname(attr(child(child(node, 'pPr'), 'pStyle'), 'val')))
      if (
        title &&
        node.nextElementSibling &&
        word(node.nextElementSibling, 'p') &&
        RR.blockField(node.nextElementSibling)
      ) {
        pendingTitle = title
        return []
      }
      const bf = RR.blockField(node, pendingTitle)
      pendingTitle = null
      if (bf) {
        const sp = child(child(node, 'pPr'), 'sectPr'),
          nb = sp ? sectionAfter(sp, node) : null
        return nb ? [bf, nb] : [bf]
      }
    }
    if (word(node, 'p') && !WM && dropOf(node)) {
      const t = Array.from(node.getElementsByTagNameNS(node.namespaceURI, 't'))
        .map(x => x.textContent)
        .join('')
      if (t.trim()) {
        pendingDrop = { text: t, lines: dropOf(node) }
        return []
      }
    }
    if (word(node, 'p')) {
      const {
        level,
        align,
        num,
        dir,
        firstIndent,
        indent,
        pageBefore,
        keepTogether,
        keepNext,
        caption,
        frame,
        extras,
        wordStyle
      } = paragraphInfo(node)
      // לפי הסדר במסמך, גם כותרות ופסקאות שבתאים
      if (num) num.counts = LR.number(num.numId, num.ilvl)
      let ending = false // החלק האחרון, שבו סוף הפסקה
      const make = content => {
        /** @type {Record<string, any>} */
        const attrs = {
          id: newId(),
          align,
          dir,
          firstIndent,
          indent,
          keepTogether,
          keepNext: level ? null : keepNext,
          ...frame,
          ...extras,
          tc: ending ? paragraphChange(node) : null
        }
        const decorated = level && hintOf.get(node)?.h
        if (decorated) content = headingLook(attrs, content, decorated)
        if (level) return schema.nodes.heading.create({ ...attrs, level, numbered: !!num }, content)
        if (hintOf.has(node)) applyHint(attrs, hintOf.get(node))
        if (pendingDrop) {
          attrs.dropcap = pendingDrop.lines === 3 ? true : pendingDrop.lines
          content = [schema.text(pendingDrop.text), ...content]
          pendingDrop = null
        }
        const p = schema.nodes.paragraph.create(attrs, joinChapter(content))
        if (wordStyle && !WM) wordStyles.set(attrs.id, wordStyle)
        if (caption) captions.add(p)
        if (num) numInfo.set(p, num)
        return p
      }
      // מעבר עמוד ותמונה מפצלים את הפסקה (הם צמתי בלוק ברושם)
      const out = pageBefore ? [schema.nodes.page_break.create({ id: newId() })] : []
      const before = out.length
      let ahead = 0 // צורות צפות, שעומדות לפני הפסקה שהן מעוגנות בה
      let run = []
      const flush = force => {
        if (run.length || force) out.push(make(run))
        run = []
      }
      curHeading = !!level
      const parts = inline(node)
      curHeading = false
      for (const x of parts) {
        if (x?.ahead) out.splice(before + ahead++, 0, x.node)
        else if (x && x.split) {
          flush(false)
          out.push(
            x.split === 'page'
              ? schema.nodes.page_break.create({ id: newId() })
              : x.split === 'column'
                ? schema.nodes.column_break.create({ id: newId() })
                : x.node
          )
          if (x.split === 'page') counts.pageBreaks = (counts.pageBreaks || 0) + 1
        } else run.push(x)
      }
      ending = true
      flush(out.length === before)
      // סוף מקטע (w:sectPr בפסקה) – מעבר מקטע עם המאפיינים של המקטע הבא
      const sp = child(child(node, 'pPr'), 'sectPr')
      if (sp) {
        const nb = sectionAfter(sp, node)
        if (nb) out.push(nb)
      }
      if (RR) RR.noteBlock(node, out.find(n => n.isTextblock)?.attrs.id)
      return out
    }
    if (word(node, 'tbl')) {
      const table = WM && closest(node, 'tc') ? null : simpleTable(node)
      if (table) return table
      if (WM) return [WR.tableObject(node)]
      warnings.add('טבלה מורכבת הומרה לפסקאות לפי סדר התאים. יש לבדוק את המבנה לאחר הייבוא.')
    }
    if (word(node, 'sectPr') || word(node, 'del')) return []
    return blocks(node)
  }
  if (WM) WR.warnAbout(body, main, read)
  const content = WM
    ? WR.joinImageCaptions(blocks(body))
    : LR.wordNumbers(LR.groupLists(mergeCaptions(blocks(body), captions, (from, to) => RR.moveTarget(from, to))))
  if (!WM) {
    const fb = S.firstBreak()
    if (fb) content.unshift(fb)
  } // המקטע הראשון בטורים או בשוליים משלו
  let doc = schema.nodes.doc.createChecked(null, content.length ? content : [schema.nodes.paragraph.create()])
  if (RR) {
    doc = RR.resolve(doc)
    for (const [k, v] of Object.entries(RR.counts)) if (v) counts[k] = v
  }
  const noteProps = sect || WM ? readNoteProps(sect, child, attr, WM && (settings || main)) : null
  const page = sect ? pageGeometry(sect, warnings, mirror) : null
  const tabStop = twipsToMm(attr(child(settings, 'defaultTabStop'), 'val')) || TAB_GAP
  if (addedSystems.length)
    warnings.add('נוספו מערכות ביאורים לפי סגנונות ההערות במסמך: ' + addedSystems.join(', ') + '.')
  const decor = await readDecor(read, main, settings, warnings)
  const revisions = child(settings, 'trackRevisions')
  if (W) {
    WR.finish()
    W.around = readAround(body, made, xmlOf)
    W.noteKinds = WN.finish()
    W.sect = sect && word(sect.parentNode, 'body') ? xmlOf(sect) : ''
  }
  if (W) W.comments = CR?.origin() || {}
  return {
    // המעקב פועל במסמך
    track: !!revisions && !['0', 'false', 'off'].includes(attr(revisions, 'val')),
    doc: ktMeta ? dropStyleLang(doc, ktMeta) : doc,
    counts,
    bySys,
    warnings: [...warnings],
    title,
    props,
    page,
    tabStop,
    footCols,
    noteProps,
    decor,
    heads: heads?.page || null,
    vAlign: attr(child(sect, 'vAlign'), 'val') || '',
    systems,
    foreignNotes: foreign?.list,
    ktMeta,
    word: W,
    // טורי המקטע הראשון – במצב Word אין מעבר מקטע בתחילת המסמך, ולכן הטורים עוברים להגדרת הגוף (רק לתצוגה)
    canResizePage: !!(
      WM &&
      page &&
      S.allSects.length === 1 &&
      sect.parentNode === body &&
      sect.prefix === 'w' &&
      child(sect, 'pgSz')?.prefix === 'w'
    ),
    firstCols: WM && S.allSects.length ? S.sectAttrs(S.allSects[0]) : undefined,
    bookmarks: RR ? RR.bookmarks() : undefined,
    comments: CR ? CR.list() : undefined,

    wordStyles,
    textStyles: TS?.found
  }
}
