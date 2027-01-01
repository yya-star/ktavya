// תצוגת דפים, מפרידים, כותרות צד, אותיות מיוחדות, סולם יישור, מספור סעיפים
import { docState } from '../ctx/doc.js'
import { shapeTemplate } from '../doc/model.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { addNestedNote, gotoAnchor, toggleNote } from '../editor/notes.js'
import { el } from '../util.js'
import { dialog, toast } from '../ui/dom.js'
import { navBack } from '../editor/navhistory.js'
import { RULE_STYLES, ruleStyle, setRuleStyle, isSideHead, SIDE_PLACES, sideConf } from '../doc/notelook.js'
import { sideHeadsDialog, currentSideNote, placeSideHeads } from '../ui/notes/sideheads.js'
import { commands, def } from './registry.js'
import { curBlock, setParaAttrs } from './format.js'
import { printLayoutOn, setPrintLayout } from '../ui/pages/printlayout.js'
import { previewUsesWritingPages } from '../ui/pages/printmode.js'
import { setParaCols, curParaCols } from './paracols.js'
import { REVIEW_ICONS } from '../ui/reviewicons.js'

// תצוגת דפים בכתיבה (ביאורים בתחתית כל עמוד) מול תצוגה רציפה; פתיחה וסגירה של חלונית העימוד
def(
  'write_pages',
  'תצוגת דפים בכתיבה',
  'תצוגה',
  () => services.ui.writeLayout(userPrefs.prefs.writeLayout === 'pages' ? 'flow' : 'pages', { ask: true }),
  {
    key: 'Shift-F5',
    icon: '▭',
    active: () => userPrefs.prefs.writeLayout === 'pages',
    desc: 'כמו פריסת Word: עמודים, והביאורים של כל עמוד בתחתיתו – כל מערכת בבלוק משלה, ניתנים לעריכה. העימוד התורני בחלונית שבצד.'
  }
)
def('write_flow', 'תצוגה רציפה בכתיבה', 'תצוגה', () => services.ui.writeLayout('flow', { ask: true }), {
  icon: '≡',
  active: () => userPrefs.prefs.writeLayout !== 'pages'
})
def('print_layout', 'פריסת Word (מה שרואים זה מה שמודפס)', 'תצוגה', () => setPrintLayout(), {
  icon: '▭✓',
  active: () => printLayoutOn(),
  desc: 'פריסת הדפסה: בחיבור הזה דפי הכתיבה הם העמודים שיודפסו, וכל הביאורים בתחתית העמוד זה אחר זה. כיבוי: עימוד תורני לפי תבנית (משנה ברורה, גמרא...)'
})
def(
  'columns_align',
  'יישור טורים',
  'פריסה',
  () => {
    import('../ui/pages/colalign.js').then(m => m.alignColumns())
    return true
  },
  {
    icon: '▥',
    desc: 'סוף הטורים באותו גובה בכל העמודים, בדפי הכתיבה ובתבנית שלפיה מדפיסים: בגוף ובביאורים שבטורים. לוחצים בסיום הכתיבה – אחרי שינוי בחיבור לוחצים שוב.'
  }
)
def('view_ruler', 'סרגל', 'תצוגה', () => import('../ui/pages/ruler.js').then(m => m.toggleRuler()), {
  icon: '╤',
  active: () => userPrefs.prefs?.ruler !== false,
  desc: 'סרגל מעל הדף: גרירת ההזחות של הפסקה, ובפריסת Word גם השוליים והרווח בין הטורים'
})
def('pages_panel', 'הצגה/הסתרה של חלונית העימוד', 'תצוגה', () => services.ui.togglePages(), { icon: '▯' })
def(
  'side_heading',
  'כותרת צד',
  'הערות',
  () => {
    const s = docState.meta.systems.find(isSideHead)
    if (!s) {
      services.toast('אין בחיבור מערכת בתפקיד "כותרת צד"')
      return false
    }
    return toggleNote(s.id)()
  },
  { icon: '⊣', desc: 'כותרת צד לשורה של הסמן. בתצוגת דפים היא מוצגת בשוליים; אפשר גם ללחוץ בשוליים ליד השורה.' }
)
// מפריד אחד להערות – בעמודים ובתצוגת דפים בכתיבה (ברירת מחדל: תורני)
for (const [k, n] of RULE_STYLES)
  def(
    'pw_sep_' + k,
    'מפריד הערות: ' + n,
    'עימוד',
    () => {
      setRuleStyle(docState.meta, k)
      editorHooks.metaChanged()
    },
    { active: () => !!docState.meta && ruleStyle(docState.meta) === k }
  )
// כותרות צד – צד ועיצוב
def(
  'side_this',
  'עיצוב כותרת הצד הזו…',
  'עימוד',
  () => {
    const id = currentSideNote()
    if (!id) {
      services.toast('העמידו את הסמן בכותרת צד (או בחרו את הציון שלה)')
      return false
    }
    sideHeadsDialog('this', { noteId: id, scope: 'note' })
  },
  { icon: '⊣✎', desc: 'עיצוב ידני לכותרת צד אחת, או הפיכת העיצוב שלה לברירת מחדל לכל העמודים' }
)
def('side_style', 'עיצוב כותרות צד ומפריד ההערות…', 'עימוד', () => sideHeadsDialog('side'), {
  icon: '⊣',
  desc: 'בחירת צד (חיצוני, פנימי, ימין, שמאל), צורה, יישור, צבע, גופן וגודל לכותרות הצד, וסגנון המפריד מעל ההערות – עם תצוגה מקדימה.'
})
def('rule_style', 'סגנון מפריד ההערות…', 'עימוד', () => sideHeadsDialog('rule'), { icon: '❦' })
for (const [k, n] of SIDE_PLACES)
  def('side_place_' + k, 'כותרות צד ' + n, 'עימוד', () => placeSideHeads(k), {
    active: () => !!docState.meta && sideConf(docState.meta).side === k
  })
def(
  'pw_titles',
  'שמות המערכות בתצוגת דפים',
  'תצוגה',
  () => {
    docState.meta.settings.pwTitles = docState.meta.settings.pwTitles === false
    editorHooks.metaChanged()
  },
  { active: () => docState.meta?.settings?.pwTitles !== false }
)
def('zoom_in', 'הגדלת תצוגה', 'תצוגה', () => services.ui.zoom(1), { key: 'Mod-Alt-=', icon: '🔍+' })
def('zoom_out', 'הקטנת תצוגה', 'תצוגה', () => services.ui.zoom(-1), { key: 'Mod--', icon: '🔍−' })
def('zoom_fit', 'התאמה לרוחב', 'תצוגה', () => services.ui.zoom(0), { icon: '↔' })
def('focus_mode', 'הסתרת חלוניות (כתיבה ממוקדת)', 'תצוגה', () => services.ui.focusMode(), {
  key: 'F11',
  icon: '⛶'
})
def('word_count', 'ספירת מילים ותווים', 'סקירה', () => services.ui.wordCount(), {
  key: 'Mod-Shift-g',
  icon: '#',
  desc: 'עמודים, מילים, תווים, פסקאות ושורות, בקטע המסומן ובכל החיבור'
})
def('orphans', 'ביאורים שעוגנם נמחק', 'סקירה', () => services.ui.orphans(), { icon: '⚠ב' })
def('page_prev', 'עמוד קודם', 'תצוגה', () => services.ui.pageStep(-1), { key: 'Alt-ArrowRight', icon: '→עמ' })
def('page_next', 'עמוד הבא', 'תצוגה', () => services.ui.pageStep(1), { key: 'Alt-ArrowLeft', icon: 'עמ←' })
// הכפתורים חלים על הפסקה שבסמן או על הפסקאות המסומנות (commands/paracols.js). לכל החיבור – "טורים נוספים…" (חל על: כל החיבור)
for (const n of [1, 2, 3])
  def(
    'cols_' + n,
    n === 1 ? 'טור אחד' : n === 2 ? 'שני טורים' : 'שלושה טורים',
    'פריסה',
    () => (docState.activeInner ? toast('טורים לפסקאות זמינים בגוף החיבור. יש לחזור לציון תחילה.') : setParaCols(n)),
    {
      icon: '▯'.repeat(n),
      desc: 'לפסקה שבסמן או לפסקאות המסומנות. לכל החיבור: טורים נוספים… › חל על: כל החיבור',
      active: () => curParaCols() === n
    }
  )
def(
  'cols_inherit',
  'טורים כמו החיבור',
  'פריסה',
  () => (docState.activeInner ? toast('טורים לפסקאות זמינים בגוף החיבור. יש לחזור לציון תחילה.') : setParaCols(null)),
  {
    icon: '▯↺',
    desc: 'מבטל את הטורים שנקבעו לפסקה – היא חוזרת לטורים של הסגנון או של החיבור',
    active: () => false
  }
)
// חלון טורים כמו "טורים נוספים" ב־Word (ui/dialogs/columns.js)
def(
  'columns_dialog',
  'טורים נוספים…',
  'פריסה',
  () => {
    import('../ui/dialogs/columns.js').then(m => m.columnsDialog())
  },
  { icon: '▥⚙', desc: 'מספר טורים (עד 6), רווח, קו בין הטורים, ולמה זה חל: כל החיבור, מכאן והלאה או הטקסט המסומן' }
)
// חזרה למקום הקודם (כמו Ctrl+Alt+Z ב־Word) – editor/navhistory.js
def(
  'nav_back',
  'חזרה למקום הקודם',
  'תצוגה',
  () => {
    if (!navBack(docState.view)) toast('אין מקום קודם לחזור אליו')
  },
  {
    key: 'Mod-Alt-z',
    icon: '↶',
    desc: 'חוזר למקום שבו היה הסמן לפני קפיצה (חיפוש, מבנה, ביאור, עמוד), ואם אין – למקום העריכה האחרון'
  }
)
def('goto_page', 'מעבר אל עמוד, כותרת, ביאור ועוד…', 'תצוגה', () => services.ui.gotoPage(), {
  key: 'Mod-g',
  icon: 'עמ#',
  short: 'מעבר אל',
  desc: 'לפי מספר עמוד (גם המספר שמודפס), מקטע, שורה, סימנייה, הערה, ביאור, כותרת, טבלה או תמונה'
})
def('heading_gallery', 'עיצוב כותרות', 'כותרות', () => services.ui.headingGallery(), { icon: '✦כ' })
def('para_dialog', 'הגדרות פסקה', 'פסקה', () => services.ui.paraDialog(), { icon: '¶⚙' })
def('body_notes', 'גוף וביאורים', 'סגנונות', () => services.ui.bodyNotes(), {
  icon: '¶⇥',
  desc: 'הזחת שורה שנייה, דיבור המתחיל ושורה אחרונה במרכז – לגוף ולכל סוג ביאור'
})
def('font_dialog', 'גופן…', 'תווים', () => services.ui.fontDialog(), { key: 'Mod-d', icon: 'א⚙' })
def('error_report', 'דוח תקלות (להעתקה ושליחה)', 'יישום', () => services.ui.errorReport(), { icon: '⚠' })
def('help', 'עזרה וקיצורי מקלדת', 'יישום', () => services.ui.help(), { key: 'F1', icon: '?' })
for (const [id, fn, name, icon] of [
  ['transfer', 'moveNote', 'העברת ביאור למערכת', '⇄'],
  ['query', 'addQuery', 'סימון טעון בירור', '?'],
  ['queries', 'queries', 'רשימת בירורים', '☑'],
  ['extensions', 'toolsDialog', 'כלי כתיבה', '◇'],
  ['plugins', 'pluginsDialog', 'תוספים…', '⊞']
])
  def(id, name, 'כלי מחבר', () => services.ui[fn](), { icon })
for (const [id, name, icon] of [
  ['backup', 'גיבוי נייד', '⇩'],
  ['restore', 'שחזור גיבוי', '⇧'],
  ['compare', 'השוואת גרסאות', '≍']
])
  def(id, name, 'חיבורים', () => services.ui[id](), { icon })
for (const [id, name, run, icon] of [
  ['spread', 'עמודים זה לצד זה', () => services.pv.toggleSpread(), '◫'],
  ['sync_page', 'סנכרון עם הסמן', () => services.pv.toggleSync(), '⇄'],
  ['page_smaller', 'הקטנת העמודים', () => services.pv.setZoom(services.pv.state.zoom - 0.1), '−'],
  ['page_larger', 'הגדלת העמודים', () => services.pv.setZoom(services.pv.state.zoom + 0.1), '+'],
  ['fit_pages', 'התאמת העמוד לרוחב', () => services.pv.fitWidth(), '↔']
])
  def(id, name, 'תצוגה', run, { icon })
def('dir_rtl', 'פסקה מימין לשמאל (Ctrl+Shift ימני)', 'פסקה', () => setParaAttrs({ dir: null }), { icon: '⁋←' })
def('dir_ltr', 'פסקה משמאל לימין (Ctrl+Shift שמאלי)', 'פסקה', () => setParaAttrs({ dir: 'ltr' }), { icon: '→¶' })
def('dir_auto', 'כיוון הפסקה לפי האות הראשונה', 'פסקה', () => setParaAttrs({ dir: 'auto' }), { icon: '⇄¶' })
def('text_tools', 'כלי טקסט עברי: גרשיים, מקף, הסרת ניקוד או טעמים, רווחים', 'עיצוב', () => services.ui.textTools(), {
  icon: 'א״ב'
})
// אותיות מיוחדות, דיבור המתחיל אוטומטי, איחוד מסמכי Word, מה חדש וסיור
const HL = () => import('../editor/hebletters.js')
def(
  'letter_big',
  'אות גדולה',
  'עיצוב תורני',
  () => {
    HL().then(m => m.applyLetter('big'))
  },
  { icon: '<b style="font-size:15px">א</b>', desc: 'אות גדולה (כמו ב׳ של בראשית). בלי סימון: האות שלפני הסמן' }
)
def(
  'letter_small',
  'אות קטנה',
  'עיצוב תורני',
  () => {
    HL().then(m => m.applyLetter('small'))
  },
  { icon: '<small>א</small>', desc: 'אות קטנה (כמו א׳ של ויקרא). בלי סימון: האות שלפני הסמן' }
)
def(
  'letter_hang',
  'אות תלויה',
  'עיצוב תורני',
  () => {
    HL().then(m => m.applyLetter('hang'))
  },
  { icon: '<sup>א</sup>', desc: 'אות תלויה – קטנה ומוגבהת (כמו נ׳ של מנשה). בלי סימון: האות שלפני הסמן' }
)
def(
  'letter_normal',
  'אות רגילה',
  'עיצוב תורני',
  () => {
    HL().then(m => m.applyLetter('normal'))
  },
  { icon: 'א', desc: 'ביטול אות גדולה / קטנה / תלויה' }
)
def(
  'nun_inverted',
  'נו"ן הפוכה (׆)',
  'עיצוב תורני',
  () => {
    HL().then(m => m.insertInvertedNun())
  },
  { icon: '׆' }
)
def(
  'auto_dibur',
  'הדגשת מילים ראשונות אוטומטית',
  'עיצוב תורני',
  () => {
    HL().then(m => m.autoDibur())
  },
  {
    icon: 'ד״ה✓',
    desc: 'מדגיש בכל פסקה (בסימון, או בכל החיבור) את המילים הפותחות עד נקודה, נקודתיים או מקף – עד 5 מילים'
  }
)
def(
  'merge_docx',
  'איחוד מסמכי Word לחיבור אחד',
  'קובץ',
  () => {
    import('../io/mergedocx.js').then(m => m.mergeDocxDialog())
  },
  { icon: '⧉', desc: 'בוחרים כמה קבצי Word; הסדר לפי המספר שבשם הקובץ (ספרות או אותיות)' }
)
def(
  'import_codes',
  'ייבוא קבצים עם קודים',
  'קובץ',
  () => {
    import('../ui/dialogs/importcodes.js').then(m => m.importCodesDialog())
  },
  {
    icon: '@',
    desc: 'קובץ Word או טקסט, אחד או כמה, שהוקלדו בו קודים לעימוד (כמו ‎@01 או ‎<b>): קובעים מה כל קוד מסמן, ונוצר חיבור אחד מעוצב'
  }
)
def(
  'whats_new',
  'מה חדש בגרסה',
  'עזרה',
  () => {
    import('../ui/shell/whatsnew.js').then(m => m.whatsNewDialog())
  },
  { icon: '✦' }
)
def(
  'tour',
  'סיור היכרות',
  'עזרה',
  () => {
    import('../ui/shell/whatsnew.js').then(m => m.startTour())
  },
  { icon: '➜' }
)
// סולם יישור, מפת שורות מרווחות, כוס הפוכה, אות פתיחה לפי שורות, מספור סעיפים, תצוגה מקדימה
def(
  'just_ladder',
  'סולם יישור: ריווח אותיות עדין בשורות מרווחות',
  'עימוד',
  () => {
    const L = docState.meta.layout
    L.justLadder = !L.justLadder
    editorHooks.metaChanged()
    services.toast(
      L.justLadder
        ? 'סולם יישור פעיל: בשורות שהרווחים בהן רחבים מדי נוסף ריווח אותיות עדין. שבירת השורות והעמודים לא משתנה.'
        : 'סולם היישור כובה'
    )
  },
  {
    icon: '↔א',
    active: () => !!docState.meta?.layout.justLadder,
    desc: 'בשורות שהרווחים בהן רחבים מדי, חלק מהתוספת עובר לריווח אותיות עדין (בעימוד הספר בלבד)'
  }
)
def(
  'loose_map',
  'סימון שורות מרווחות',
  'עימוד',
  () => {
    if (userPrefs.prefs.view === 'write') services.ui.setView('split')
    setTimeout(() => services.pv.loose.toggle(), services.pv.state.result ? 0 : 900)
  },
  {
    icon: '▤!',
    active: () => !!userPrefs.prefs.looseMap,
    desc: 'צובע בעמודים שורות שהרווחים בהן רחבים: צהוב מעט, כתום מרווחת, אדום מרווחת מאוד'
  }
)
def(
  'print_preview',
  'תצוגה מקדימה להדפסה',
  'קובץ',
  () => {
    if (userPrefs.prefs.view === 'write' && !docState.meta?.word && !previewUsesWritingPages())
      services.ui.setView('split')
    import('../ui/pages/printpreview.js').then(m => m.printPreview())
  },
  { icon: '🔍', desc: 'הגיליונות בדיוק כפי שיודפסו או יישמרו כ־PDF, עם גלישה וסימני חיתוך לפי הבחירה' }
)
def(
  'ending_goblet',
  'סיום בצורת כוס הפוכה',
  'פסקה',
  () => {
    const b = curBlock()
    return setParaAttrs({ ending: b && b.attrs.ending === 'goblet' ? null : 'goblet' })
  },
  {
    icon: '▽',
    active: () => {
      const b = curBlock()
      return !!(b && b.attrs.ending === 'goblet')
    },
    desc: 'השורות האחרונות של הפסקה הולכות וצרות, והאחרונה במרכז (בעימוד הספר). בכתיבה רואים רק שורה אחרונה במרכז'
  }
)
for (const n of [2, 3, 4])
  def('dropcap_' + n, 'אות פתיחה בגובה ' + n + ' שורות', 'פסקה', () => setParaAttrs({ dropcap: n === 3 ? true : n }), {
    icon: 'א' + n,
    active: () => {
      const b = curBlock()
      return !!(b && b.attrs.dropcap && (b.attrs.dropcap === true ? 3 : b.attrs.dropcap) === n)
    }
  })
def(
  'dropcap_look',
  'עיצוב אות הפתיחה…',
  'פסקה',
  () => {
    import('../ui/looks/capdialog.js').then(m => m.capDialog())
    return true
  },
  { icon: '🄰', desc: 'הגובה של אות הפתיחה ומסגרת מעוטרת סביבה' }
)
const SN = () => import('../editor/seifnum.js')
def(
  'seif_numbering',
  'מספור סעיפים אוטומטי',
  'פסקה',
  () => {
    SN().then(m => m.seifDialog())
  },
  {
    icon: 'א.',
    desc: 'מספר אוטומטי (א. / (א) / סעיף א׳...) לכל פסקה בסגנון הזה, מתחיל מחדש אחרי כותרת, ומתעדכן לבד. גם המרת מספרים שהוקלדו ביד'
  }
)
def(
  'seif_skip',
  'פסקה זו בלי מספר',
  'פסקה',
  () => {
    SN().then(m => m.toggleThisNumbered())
  },
  { icon: 'א̶.' }
)
def('special_chars', 'תווים מיוחדים (מקף, גרשיים, פסק, רווח קשיח…)', 'הוספה', () => services.ui.specialChars(), {
  icon: '׳״'
})
def('brackets', 'עיצוב סוגריים (הקטנה או סגנון, בכל החיבור)', 'עיצוב', () => services.ui.brackets(), {
  icon: '( )'
})
def(
  'style_to_side',
  'סגנון ← כותרות צד…',
  'הערות',
  () => {
    import('../ui/notes/convertnotes.js').then(m => m.styleToSideDialog())
  },
  { icon: '⊣', desc: 'פסקאות בסגנון שבוחרים יוצאות מהטקסט ועומדות בשוליים ככותרות צד' }
)
const bracketNotes = () => import('../ui/notes/bracketnotes.js')
def(
  'brackets_to_notes',
  'סוגריים ← הערות',
  'הערות',
  () => {
    bracketNotes().then(m => m.bracketNotesDialog(true))
  },
  { icon: 'א¹', desc: 'הופך טקסט שבסוגריים להערות, בכל החיבור או בקטע המסומן' }
)
def(
  'notes_to_brackets',
  'הערות ← סוגריים',
  'הערות',
  () => {
    bracketNotes().then(m => m.bracketNotesDialog(false))
  },
  { icon: '( )', desc: 'מכניס את ההערות לתוך הטקסט, בסוגריים' }
)
def(
  'typed_to_notes',
  'סימנים ורשימה ← הערות…',
  'הערות',
  () => {
    import('../ui/notes/typednotes.js').then(m => m.typedNotesDialog())
  },
  { icon: 'א¹', desc: 'סימנים שהוקלדו בטקסט, כמו (א), ורשימה של אותם סימנים בהמשך: כל הערה עוברת למקום הסימן שלה' }
)
def(
  'style_to_notes',
  'סגנון ← הערות…',
  'הערות',
  () => {
    import('../ui/notes/stylednotes.js').then(m => m.styledNotesDialog())
  },
  {
    icon: 'א¹',
    desc: 'פירוש שכתוב בתוך החיבור בסגנון משלו הופך להערות: כל אחת במקום הסימן שלה, אחרי הדיבור המתחיל או בסוף הפסקה'
  }
)
def(
  'notes_split',
  'פיצול הערות לסוגים…',
  'הערות',
  () => {
    import('../ui/notes/splitnotes.js').then(m => m.splitNotesDialog())
  },
  { icon: '⑂', desc: 'מחלק את ההערות לסוגים לפי צבע, גופן, מילות פתיחה או סגנון. מתאים למסמך Word שכל ההערות בו יחד' }
)
def(
  'brackets_smaller',
  'הקטנת סוגריים',
  'עיצוב',
  () => {
    bracketNotes().then(m => m.resizeBrackets(-10))
  },
  { icon: '<small>( )</small>', desc: 'מקטין את הסוגריים ואת מה שבתוכם, בכל החיבור או בקטע המסומן' }
)
def(
  'brackets_larger',
  'הגדלת סוגריים',
  'עיצוב',
  () => {
    bracketNotes().then(m => m.resizeBrackets(10))
  },
  { icon: '( )', desc: 'מגדיל את הסוגריים ואת מה שבתוכם, בכל החיבור או בקטע המסומן' }
)
def(
  'check_page_objects',
  'בדיקת דף: טבלאות ותמונות גדולות מדי',
  'עימוד',
  () => import('../ui/pages/pagecheck.js').then(m => m.checkPageObjects()),
  { icon: '⚠' }
)
def('preflight', 'בדיקה לפני הדפסה', 'קובץ', () => import('../ui/pages/preflight.js').then(m => m.preflightDialog()), {
  icon: '✔',
  desc: 'מוצאת בעיות (גופן חסר, ניקוד שלא מוצג, תמונה באיכות נמוכה, טקסט שלא נכנס…) ומציעה תיקון בלחיצה'
})
def(
  'print_ready',
  'מוכן להדפסה (אשף)',
  'קובץ',
  () => import('../ui/pages/printready.js').then(m => m.printReadyWizard()),
  { icon: '🧭', desc: 'בוחרים למה מדפיסים, רושם בודק ומכין' }
)
def('print_ways', 'דרכים להדפסה…', 'קובץ', () => import('../ui/pages/printways.js').then(m => m.printWays()), {
  icon: '🖨⋯',
  desc: 'כשההדפסה הרגילה לא עובדת: הדפדפן, PDF, תצוגה מקדימה או Word'
})
def(
  'print_options',
  'אפשרויות הדפסה…',
  'קובץ',
  () => import('../ui/pages/printoptions.js').then(m => m.printOptions()),
  {
    icon: REVIEW_ICONS.printPick,
    short: 'אפשרויות הדפסה',
    desc: 'עמודים מסוימים, הבחירה, זוגיים, עותקים, וכמה עמודים על כל דף'
  }
)
def('print_booklet', 'הדפסת חוברת…', 'קובץ', () => import('../ui/pages/booklet.js').then(m => m.bookletDialog()), {
  icon: '📖',
  desc: 'שני עמודים על כל צד של דף לרוחב, בסדר לקיפול ולהידוק באמצע'
})
def(
  'fit_n_pages',
  'התאמה למספר עמודים',
  'עימוד',
  () => import('../ui/pages/fitpages.js').then(m => m.fitPagesDialog()),
  { icon: '📏', desc: 'מקטינה או מגדילה מעט את הכתב כדי שהחיבור ייכנס במספר העמודים שתבחרו' }
)
def('print_book_pages', 'הדפסת עימוד הספר', 'קובץ', () => services.ui.printBook(), { icon: '🖨' })
def('print_write_pages', 'הדפסת דפי הכתיבה (כמו שהם על המסך)', 'קובץ', () => services.ui.printWriting(), {
  icon: '🖨▭'
})
def('note_nested', 'ביאור פנימי', 'הערות', addNestedNote, {
  key: 'Shift-F4',
  desc: 'הוספת ביאור פנימי במקום הסמן בתוך ביאור פתוח'
})
def('back_to_anchor', 'חזרה לציון', 'הערות', gotoAnchor)
def('selection_properties', 'מאפיינים', 'תצוגה', () => services.ui.sidePane('properties'), {
  icon: '☷',
  desc: 'חלונית מאפיינים לפי הבחירה בטקסט, בטבלה או בתמונה'
})
def('styles_pane', 'חלונית סגנונות', 'סגנונות', () => services.ui.stylesPane(), { icon: '¶', key: 'Alt-Shift-s' })
// נתיב ממשק בלבד: במראה הניסיוני נפתח המנהל המשולב; במראה הרגיל נשארת טבלת הסגנונות.
def(
  'style_manager',
  'מנהל הסגנונות',
  'סגנונות',
  () => import('../ui/styles/stylemanager.js').then(m => m.openStyleManager()),
  {
    icon: '¶',
    desc: 'חיפוש, ניהול, עריכת סגנונות פסקה, כותרות, תווים וביאורים'
  }
)
def('style_by_word', 'החלת סגנון לפי מילה (למשל "סעיף")', 'סגנונות', () => services.ui.stylesPane('find'), {
  icon: '¶🔎'
})
def(
  'chapter_tpl',
  'תבנית לפרק זה (מהכותרת הנוכחית)',
  'פריסה',
  () => {
    const v = docState.view,
      at = v.state.selection.from
    let hpos = null,
      hnode = null
    v.state.doc.forEach((n, pos) => {
      if (pos <= at && n.type.name === 'heading') {
        hpos = pos
        hnode = n
      }
    })
    if (hnode == null) {
      services.toast('הציבו את הסמן בפרק שמתחיל בכותרת, ואז בחרו תבנית לפרק.')
      return
    }
    const names = {
      doc: 'כמו החיבור (ביטול)',
      regular: 'רגיל',
      classic: 'ספר קלאסי',
      mb: 'משנה ברורה',
      sa: 'שולחן ערוך',
      gemara: 'דף גמרא',
      parallel: 'טקסט מקביל'
    }
    dialog({
      title: 'תבנית לפרק: ' + (hnode.textContent || 'כותרת'),
      size: 'small',
      body: (host, close) => {
        host.append(
          el(
            'p',
            {},
            'הפרק מתחיל בעמוד חדש ומעומד בתבנית שנבחרה, עד הכותרת הבאה שיש לה תבנית משלה. גודל העמוד והשוליים נשארים של החיבור.'
          )
        )
        const row = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } })
        for (const [id, name] of Object.entries(names))
          row.append(
            el(
              'button',
              {
                class: 'btn' + ((hnode.attrs.tpl || 'doc') === id ? ' pri' : ''),
                onclick: () => {
                  close()
                  v.dispatch(v.state.tr.setNodeMarkup(hpos, null, { ...hnode.attrs, tpl: id === 'doc' ? null : id }))
                  services.toast(id === 'doc' ? 'הפרק חוזר לתבנית החיבור' : 'הפרק יעומד בתבנית ' + name)
                }
              },
              name
            )
          )
        host.append(row)
      },
      buttons: [{ label: 'סגירה' }]
    })
  },
  { icon: '▤¶' }
)
def('layout_save_mine', 'שמירת העימוד כתבנית…', 'פריסה', () => services.ui.saveLayoutTemplate(), {
  icon: '★',
  desc: 'העימוד של החיבור (העמוד, הגוף והמדורים) נשמר כתבנית בשם, לשימוש בכל חיבור'
})
def('layout_wizard', 'יוצר תבניות עימוד…', 'פריסה', () => services.ui.layoutWizard(), {
  icon: '✎▤',
  desc: 'בניית תבנית עימוד בשלבים: העמוד, ומקום וצורה לכל סוג ביאור'
})
def('layout_maker', 'יוצר תבניות – החלון החדש…', 'פריסה', () => services.ui.layoutMaker(), {
  icon: '✎▦',
  desc: 'כל הגדרות העימוד של תבנית בחלון אחד: מצב פשוט, או כל ההגדרות'
})
def('layout_doc_template', 'תבנית למסמך הנוכחי…', 'פריסה', () => services.ui.docTemplate(), {
  icon: '▤✓',
  desc: 'המקום והמראה של סוגי ההערות שיש במסמך. התבנית חלה עליו, ונשמרת גם ברשימת תבניות העימוד'
})
def('layout_import_mine', 'ייבוא תבנית עימוד…', 'פריסה', () => services.ui.importLayoutTemplates(), { icon: '★↓' })
for (const t of ['regular', 'mb', 'sa', 'gemara', 'parallel'])
  def(
    'tpl_' + t,
    'תבנית עימוד: ' +
      { parallel: 'טקסט מקביל', regular: 'רגיל', mb: 'משנה ברורה', sa: 'שולחן ערוך', gemara: 'דף גמרא' }[t],
    'פריסה',
    () => services.ui.setTemplate(shapeTemplate(t, docState.meta)),
    { icon: { parallel: '◧', regular: '▭', mb: '▤', sa: '▥', gemara: '▦' }[t] }
  )

// שמות קצרים לכפתורי הסרגל
for (const [k, v] of Object.entries({
  save_as: 'שמירה בשם',
  sample: 'דוגמאות',
  library: 'טיוטות',
  snapshot: 'נקודת שחזור',
  versions: 'היסטוריה',
  focus_mode: 'כתיבה ממוקדת',
  word_count: 'ספירת מילים',
  orphans: 'ביאורים מנותקים',
  note_delete: 'מחיקת הביאור',
  note_prev: 'ביאור קודם',
  note_next: 'ביאור הבא',
  systems_settings: 'מערכות הביאור',
  layout_settings: 'הגדרות עימוד',
  page_break: 'מעבר עמוד',
  hard_break: 'שורה בתוך פסקה',
  lead_more: 'מילה נוספת',
  lead_less: 'מילה פחות',
  lead_until: 'עד הנקודה',
  indent2: 'הזחת שורה שנייה',
  last_center: 'אחרונה במרכז',
  dropcap: 'אות פתיחה',
  print: 'הדפסה / PDF',
  heading_nonum: 'ללא מספור',
  palette: 'פקודות F2',
  help: 'עזרה',
  move_up: 'פסקה למעלה',
  move_down: 'פסקה למטה',
  transfer: 'העברה למערכת',
  view_write: 'Word',
  view_split: 'זה לצד זה',
  view_pages: 'עמודים',
  view_onpage: 'רושם',
  view_notes: 'שולחן הביאורים',
  outline: 'חלונית צד',
  compare: 'השוואת גרסאות',
  backup: 'גיבוי נייד',
  restore: 'שחזור גיבוי',
  query: 'טעון בירור',
  queries: 'רשימת בירורים',
  extensions: 'כלי כתיבה',
  chapter_tpl: 'תבנית לפרק',
  title_page: 'דף שער',
  pl_break: 'פסקה בעמוד חדש',
  pl_keep: 'לא לפצל',
  pl_keepnext: 'צמודה לבאה',
  pl_nudge: 'שורה לעמוד הבא',
  pl_unnudge: 'שורה בחזרה',
  pl_tighter: 'צמצום',
  pl_looser: 'ריווח',
  pl_track0: 'ריווח רגיל',
  pl_fit_less: 'חיסכון שורה',
  pl_fit_more: 'הוספת שורה',
  pl_lock: 'נעילת עמוד',
  pl_unlock: 'שחרור נעילות',
  pl_clear: 'ניקוי',
  fill_page: 'מילוי עמודים',
  print_press: 'הפקה לדפוס',
  image_props: 'מאפייני תמונה',
  image_crop: 'חיתוך',
  image_caption: 'כיתוב',
  image_wrap: 'עטיפת טקסט'
}))
  if (commands.get(k)) commands.get(k).short = v

// כותרת עליונה ותחתונה בשלושה אזורים – זוגי/אי־זוגי/עמוד ראשון (ui/dialogs/headers.js)
def(
  'header_footer',
  'כותרת עליונה ותחתונה…',
  'עימוד',
  () => {
    if (docState.meta?.word) import('../ui/dialogs/wordheads.js').then(m => m.wordHeadsDialog('header'))
    else import('../ui/dialogs/headers.js').then(m => m.headersDialog())
    return true
  },
  {
    icon: '▔',
    desc: 'ימין, מרכז ושמאל למעלה ולמטה: מספר עמוד, הכותרת הנוכחית, שם החיבור או טקסט; זוגי ואי־זוגי, עמוד ראשון שונה'
  }
)

// A read-only view of the document's existing notes.
def('notes_list', 'רשימת ביאורים', 'ביאורים', () => services.ui.sidePane('notes'), { icon: '☰' })
