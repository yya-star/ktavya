// בחירת מנוע העימוד. שני המנועים עצמאיים: הקודם (engine, flow) ומנוע השורות (lines). אף אחד מהם לא מייבא מהשני,
// ומה שמשותף להם – סידור התוכן ל־DOM, מידות הדף והגימור של עמודים מוכנים – נמסר למנוע השורות מכאן
import { layoutDocument as previousEngine } from './engine/api.js'
import { makeSerializer } from './engine/serialize.js'
import { geometry } from './engine/measure.js'
import { pageNumText, pageLabel } from '../doc/pagenumbers.js'
import { writePageRef, writeRefPages } from './refpages.js'
import { typeset } from './typography.js'
import { isBasicLayout, basicMeta } from '../doc/basiclayout.js'
import { userPrefs } from '../ctx/prefs.js'
import { dressBook } from './decor/book.js'
import { withHeadRoom } from './hfzones.js'
import { notSupported } from './lines/support.js'
import { shownDoc } from '../editor/track/display.js'

// הפניה לעמוד נמדדת עם המספר שלה, כשהוא ידוע (ctx.refs)
const serializer = ctx => {
  const ser = makeSerializer(ctx),
    { xref } = ser.nodes
  ser.nodes.xref = node => {
    const spec = xref(node)
    if (node.attrs.show === 'page') writePageRef(spec.dom, ctx.refs.get(node.attrs.to || '') ?? '000')
    return spec
  }
  return ser
}

/** כמה עימודים נעשו בכל מנוע מאז הפתיחה, ולמה חיבור עבר למנוע הקודם. הבדיקות קוראות מכאן */
export const engineLog = { lines: 0, book: 0, why: [] }

export const linesEngineOn = () => userPrefs.prefs?.layoutEngine === 'lines'

/** @param {import('prosemirror-model').Node} source @param {any} meta
 * @param {HTMLElement} measureRoot @param {HTMLElement} pagesRoot @param {any} [opts] */
export async function layoutDocument(source, meta, measureRoot, pagesRoot, opts = {}) {
  const doc = shownDoc(source),
    // כותרת גבוהה מהשוליים דוחפת את הטקסט
    roomy = withHeadRoom(doc, meta, measureRoot)
  const r = await layoutPages(doc, roomy, measureRoot, pagesRoot, opts)
  dressBook(r, doc, roomy, measureRoot)
  return r
}

async function layoutPages(doc, meta, measureRoot, pagesRoot, opts) {
  if (!linesEngineOn()) {
    if (opts.reuse) opts.reuse.lines = opts.reuse.parts = null
    engineLog.book++
    return previousEngine(doc, meta, measureRoot, pagesRoot, opts)
  }
  const m = isBasicLayout(meta) ? basicMeta(meta) : meta
  try {
    // מקטע לרוחב או בשוליים משלו: כל רצף של דפים מאותו סוג מעומד לחוד
    const parts = await import('./lines/parts.js'),
      { layoutLines } = await import('./lines/api.js'),
      parted = parts.hasParts(doc, m),
      run = parted ? parts.layoutParts : layoutLines
    if (parted && opts.range) throw notSupported('מקטע עם דף משלו')
    const { PageFinish } = await import('./flow/pagefinish.js')
    const { loadImages } = await import('./adaptive.js')
    const settings = {
      stale: opts.stale,
      progress: opts.progress,
      runIn: userPrefs.prefs?.notesRunIn !== 'off',
      // אותה הגדרה כמו ביישור הטורים של המנוע הקודם (ui/pages/bookalign.js), אבל תמיד ולא רק בלחיצה
      // 'more' – אחרי לחיצה על "יישור טורים": מותר גם שינוי גדול יותר ברווחים
      alignCols:
        userPrefs.prefs?.bookColAlign !== false &&
        (m.layout.body.alignCols ?? true) !== false &&
        (meta.settings?.colsFull ? 'more' : true),
      // טורי גוף עם מספר שורות אי־זוגי: בעימוד הבסיסי, כמו בגיליונות של פריסת ההדפסה
      respace: isBasicLayout(meta),
      // השורות בטורי הגוף זו מול זו. העימוד הבסיסי נראה כמו פריסת ההדפסה, ושם הרווחים מדויקים
      colGrid: userPrefs.prefs?.colGrid !== 'off' && !isBasicLayout(meta),
      // בטורי הגוף: שבירת שורות שמשווה את הרווחים בין המילים. העימוד הבסיסי נראה כמו פריסת ההדפסה, ושם השורות כמו בכתיבה
      evenLines: userPrefs.prefs?.colLines !== 'off' && !isBasicLayout(meta),
      // מדור אחד בלבד בעמוד במשנה ברורה: בשני טורים, או לרוחב העמוד
      solo: userPrefs.prefs?.soloNotes === 'wide' ? 'wide' : 'cols',
      // בלי רווח ריק בין הגוף לביאורים; אותו מתג בשני המנועים
      fullPages: userPrefs.prefs?.bookFill !== 'off',
      // מרווח בין הביאורים. העימוד הבסיסי נראה כמו פריסת ההדפסה, ושם אין
      noteGaps: userPrefs.prefs?.noteGaps !== 'off' && !isBasicLayout(meta),
      // מילה שכמעט נכנסת בשורה מיושרת נכנסת, והרווחים בשורה קטנים מעט
      isolateMeasure: userPrefs.prefs?.isolateMeasure !== false,
      shrink: userPrefs.prefs?.spaceShrink === 'on',
      printedParity: userPrefs.prefs?.printedParity !== false,
      longBlocks: userPrefs.prefs?.longBlocks !== false,
      lineAtoms: userPrefs.prefs?.lineAtoms !== false,
      // גמרא ושולחן ערוך במנוע הזה (הגדרות › למפתחים)
      sides: userPrefs.prefs?.linesSides === 'on',
      sideTitles: m.layout.template === 'sa' && userPrefs.prefs?.bookSides !== 'off',
      reuse: opts.reuse,
      lazy: opts.lazy,
      range: opts.range,
      makeSerializer: serializer,
      loadImages,
      typeset,
      geometry,
      pageNumText,
      pageLabel,
      writeRefs: writeRefPages,
      runningHeads: PageFinish.runningHeads,
      // הזחות מראה ודף שער נקבעים לפי מידות בדף, ולכן רק הם מצריכים את העמוד בתוך הדף
      finishPage: (page, index, stage) => {
        if (!page.querySelector('[data-mirror],section.titlepage')) return
        if (!page.isConnected) stage.append(page)
        PageFinish.titlePages([page])
        PageFinish.mirrorIndents([page], index)
      }
    }
    const r = await run(doc, m, measureRoot, settings)
    engineLog.lines++
    // העמודים ששמורים לעימוד חוזר של המנוע הקודם אינם אלה שבחלונית עכשיו
    if (opts.reuse) opts.reuse.last = null
    // החלונית מציגה את העמודים בעצמה: מה שלא השתנה נשאר במקומו
    if (!opts.lazy) pagesRoot.replaceChildren(r.style.cloneNode(true), ...r.pages)
    return r
  } catch (e) {
    if (!e.unsupported) throw e
    engineLog.book++
    engineLog.why.push(e.unsupported)
    if (opts.reuse) opts.reuse.lines = null
    const r = await previousEngine(doc, meta, measureRoot, pagesRoot, opts)
    // לא תקלה בחיבור, ולכן לא בהערות העימוד: החלונית מציגה את זה בפרטי העימוד
    r.fallback = e.unsupported
    return r
  }
}
