// עריכה, יישום (קובץ, תצוגה) ועלון
import { selectAll as pmSelectAll } from 'prosemirror-commands'
import { undo, redo } from 'prosemirror-history'
import { TextSelection } from 'prosemirror-state'
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { events } from '../ctx/events.js'
import { V, def, run } from './registry.js'

// ----- עריכה -----
def('undo', 'ביטול', 'עריכה', () => undo(docState.view.state, docState.view.dispatch), { key: 'Mod-z', icon: '↶' })
def('redo', 'ביצוע מחדש', 'עריכה', () => redo(docState.view.state, docState.view.dispatch), { key: 'Mod-y', icon: '↷' })
def(
  'cut',
  'גזירה',
  'עריכה',
  () => {
    V().focus()
    return document.execCommand('cut')
  },
  { icon: '✂' }
)
def(
  'copy',
  'העתקה',
  'עריכה',
  () => {
    V().focus()
    return document.execCommand('copy')
  },
  { icon: '⎘' }
)
def(
  'paste',
  'הדבקה',
  'עריכה',
  async () => {
    V().focus()
    if (!document.execCommand('paste')) {
      try {
        const t = await navigator.clipboard.readText()
        const v = V()
        v.dispatch(v.state.tr.insertText(t))
      } catch (e) {
        services.toast('הדבקה מהתפריט חסומה כאן – השתמש ב-Ctrl+V')
      }
    }
    return true
  },
  { icon: '📋' }
)
def('select_all', 'בחירת הכול', 'עריכה', run(pmSelectAll), { icon: '⬚' })
def('move_up', 'העברת פסקה למעלה (עם הערותיה)', 'עריכה', () => moveBlock(-1), { key: 'Alt-ArrowUp', icon: '⇡¶' })
def('move_down', 'העברת פסקה למטה (עם הערותיה)', 'עריכה', () => moveBlock(1), { key: 'Alt-ArrowDown', icon: '⇣¶' })
function moveBlock(dir) {
  const v = docState.view
  const { state } = v
  const $f = state.selection.$from
  if ($f.depth < 1) return false
  const idx = $f.index(0)
  const doc = state.doc
  const other = idx + dir
  if (other < 0 || other >= doc.childCount) return true
  const start = $f.before(1),
    node = doc.child(idx)
  const off = state.selection.from - start
  let tr = state.tr.delete(start, start + node.nodeSize)
  let insertAt
  if (dir < 0) {
    insertAt = start - doc.child(other).nodeSize
  } else {
    insertAt = start + doc.child(other).nodeSize
  }
  tr = tr.insert(insertAt, node)
  tr.setSelection(TextSelection.near(tr.doc.resolve(insertAt + off)))
  tr.setMeta('explicitDelete', true)
  v.dispatch(tr.scrollIntoView())
  return true
}

// ----- יישום -----
def('palette', 'פלטת פקודות', 'יישום', () => services.ui.palette(), { key: 'F2', icon: '⌘' })
def('find', 'חיפוש והחלפה', 'סקירה', () => services.ui.find(false), {
  key: 'Mod-f',
  icon: '🔍',
  desc: 'חיפוש בחיבור; הכפתור "החלפה" בשורת החיפוש פותח את שורת ההחלפה (גם Ctrl+H)'
})
def(
  'notes_side',
  'כפתורי הוספת ביאור בצד ימין של הסרגל',
  'יישום',
  () => {
    userPrefs.prefs.notesSide = userPrefs.prefs.notesSide === 'right' ? 'left' : 'right'
    userPrefs.savePrefs()
    events.emit('ribbon')
    return true
  },
  { icon: '⇥', active: () => userPrefs.prefs.notesSide === 'right' }
)
def('replace', 'החלפה', 'סקירה', () => services.ui.find(true), { key: 'Mod-h', icon: '🔁' })
def('save', 'שמירה', 'קובץ', () => services.file.save(), { key: 'Mod-s', icon: '💾' })
def('save_as', 'שמירה בשם', 'קובץ', () => services.file.saveAs(), { key: 'Mod-Shift-s', icon: '💾…' })
def('close_tab', 'סגירת המסמך', 'קובץ', () => services.file.closeTab(docState.tab), { key: 'Mod-w', icon: '✕' })
def('exit_app', 'יציאה מרושם', 'קובץ', () => services.file.exitApp(), { icon: '⏻' })
def('open', 'פתיחת קובץ', 'קובץ', () => services.file.open(), { key: 'Mod-o', icon: '📂' })
def('new', 'מסמך חדש…', 'קובץ', () => services.ui.newDoc(), {
  key: 'Alt-n',
  icon: '📄',
  desc: 'סוגי מסמכים עם תבניות מוכנות'
})
// עלון בעימוד חופשי
{
  const L = () => services.leaflet
  const need = f => () => {
    if (!docState.meta?.leaflet) {
      services.toast('הפעולה זמינה בעלון. ליצירת עלון: קובץ › מסמך חדש › עלון.')
      return false
    }
    return f()
  }
  const sel = f =>
    need(() => {
      if (!L().frame(L().sel)) {
        services.toast('בחרו קודם מסגרת (לחיצה עליה)')
        return false
      }
      return f()
    })
  def('new_leaflet', 'עלון חדש…', 'עלון', () => services.ui.newDoc('leaflet'), {
    icon: '📰',
    desc: 'עלון שבת, דף מקורות, עלון מקופל או עמוד ריק'
  })
  def('new_ad', 'מודעה / הזמנה חדשה…', 'עלון', () => services.ui.newDoc('ad'), { icon: '✉' })
  def(
    'ly_text',
    'מסגרת טקסט',
    'עלון',
    need(() => L().addText()),
    { icon: '▤', desc: 'מסגרת טקסט חדשה במרכז העמוד; הכתיבה בה עם כל כלי העורך' }
  )
  def(
    'ly_image',
    'תמונה',
    'עלון',
    need(() => L().addImage()),
    { icon: '🖼' }
  )
  for (const [k, n, i] of [
    ['rect', 'מלבן', '▭'],
    ['roundrect', 'מלבן מעוגל', '▢'],
    ['ellipse', 'אליפסה', '◯'],
    ['line', 'קו', '─']
  ])
    def(
      'ly_' + k,
      'צורה: ' + n,
      'עלון',
      need(() => L().addShape(k)),
      { icon: i }
    )
  def(
    'ly_link',
    'קישור למסגרת הבאה',
    'עלון',
    sel(() => L().startLink()),
    { icon: '🔗', desc: 'הטקסט ימשיך מהמסגרת הנבחרת למסגרת שתלחצו עליה' }
  )
  def(
    'ly_unlink',
    'ניתוק מהשרשרת',
    'עלון',
    sel(() => L().unlink()),
    { icon: '⛓' }
  )
  def(
    'ly_wrap',
    'עטיפת טקסט סביב האובייקט',
    'עלון',
    sel(() => L().toggle('wrap')),
    { icon: '⤾', active: () => !!services.leaflet?.frame(services.leaflet.sel)?.wrap }
  )
  def(
    'ly_front',
    'הבאה לחזית',
    'עלון',
    sel(() => L().layer('front')),
    { icon: '⬆' }
  )
  def(
    'ly_back',
    'שליחה לרקע',
    'עלון',
    sel(() => L().layer('back')),
    { icon: '⬇' }
  )
  def(
    'ly_forward',
    'שכבה אחת קדימה',
    'עלון',
    sel(() => L().layer('forward')),
    { icon: '↑' }
  )
  def(
    'ly_backward',
    'שכבה אחת אחורה',
    'עלון',
    sel(() => L().layer('backward')),
    { icon: '↓' }
  )
  def(
    'ly_dup',
    'שכפול מסגרת',
    'עלון',
    sel(() => L().duplicate()),
    { icon: '⧉' }
  )
  def(
    'ly_delete',
    'מחיקת מסגרת',
    'עלון',
    sel(() => L().deleteFrame()),
    { icon: '🗑' }
  )
  def(
    'ly_lock',
    'נעילת מסגרת במקומה',
    'עלון',
    sel(() => L().toggle('lock')),
    { icon: '🔒', active: () => !!services.leaflet?.frame(services.leaflet.sel)?.lock }
  )
  def(
    'ly_rot0',
    'ביטול סיבוב',
    'עלון',
    sel(() => L().set({ rot: 0 })),
    { icon: '⟲' }
  )
  def(
    'ly_page_add',
    'הוספת עמוד',
    'עלון',
    need(() => L().addPage()),
    { icon: '＋' }
  )
  def(
    'ly_page_del',
    'מחיקת העמוד',
    'עלון',
    need(() => L().deletePage()),
    { icon: '−' }
  )
  for (const k of ['A4', 'A5', 'A3', 'Letter'])
    def(
      'ly_size_' + k,
      'גודל עמוד ' + k,
      'עלון',
      need(() => L().pageSize(k)),
      { active: () => docState.meta?.leaflet?.size === k }
    )
  def(
    'ly_zoom_in',
    'הגדלה',
    'עלון',
    need(() => L().setZoom(L().zoom + 0.1)),
    { icon: '🔍+' }
  )
  def(
    'ly_zoom_out',
    'הקטנה',
    'עלון',
    need(() => L().setZoom(L().zoom - 0.1)),
    { icon: '🔍−' }
  )
  def(
    'ly_zoom_fit',
    'התאמה לרוחב',
    'עלון',
    need(() => L().fitWidth()),
    { icon: '↔' }
  )
  def(
    'ly_continue',
    'מסגרת המשך לטקסט שלא נכנס',
    'עלון',
    sel(() => L().autoContinue()),
    { icon: '⤵', desc: 'מוסיפה בעמוד הבא מסגרת זהה שהטקסט ממשיך אליה' }
  )
  for (const [k, n, i] of [
    ['right', 'יישור לימין', '⇥'],
    ['center', 'מרכוז אופקי', '↔'],
    ['left', 'יישור לשמאל', '⇤'],
    ['top', 'יישור למעלה', '⤒'],
    ['middle', 'מרכוז אנכי', '↕'],
    ['bottom', 'יישור למטה', '⤓']
  ])
    def(
      'ly_align_' + k,
      n,
      'עלון',
      sel(() => L().align(k)),
      { icon: i, desc: 'מסגרת אחת: ביחס לעמוד. כמה מסגרות (Shift+לחיצה): ביחס זו לזו' }
    )
  def(
    'ly_dist_x',
    'פיזור שווה לרוחב',
    'עלון',
    sel(() => L().distribute('x')),
    { icon: '⋯', desc: 'לפחות 3 מסגרות נבחרות (Shift+לחיצה)' }
  )
  def(
    'ly_dist_y',
    'פיזור שווה לגובה',
    'עלון',
    sel(() => L().distribute('y')),
    { icon: '⋮' }
  )
  def(
    'ly_same_w',
    'אותו רוחב',
    'עלון',
    sel(() => L().matchSize('w')),
    { icon: '⟷' }
  )
  def(
    'ly_same_h',
    'אותו גובה',
    'עלון',
    sel(() => L().matchSize('h')),
    { icon: '⭥' }
  )
  def(
    'ly_edit_done',
    'סיום עריכת טקסט במסגרת',
    'עלון',
    need(() => L().exitEdit()),
    { icon: '✓' }
  )
}
def('sample', 'חיבורים לדוגמה', 'קובץ', () => services.file.openSample(), { icon: '📘' })
def('snapshot', 'שמירת נקודת שחזור (גרסה)', 'קובץ', () => services.file.snapshot(), { key: 'Mod-Alt-s', icon: '📌' })
def('layout_trial', 'ניסיון עימוד', 'פריסה', () => services.ui.layoutTrial(), { icon: '▤' })
def('proof_review', 'בדיקת חיבור לפני הפקה', 'סקירה', () => services.ui.proofReview(), { icon: '✓' })
def('bookmarks', 'סימניות בחיבור', 'סקירה', () => services.ui.bookmarks(), { icon: '⌑' })
def('versions', 'היסטוריית החיבור', 'קובץ', () => services.ui.versions(), { icon: '🕘' })
// קבצים אחרונים (ui/dialogs/recent.js)
def(
  'template_save',
  'שמירה כתבנית…',
  'קובץ',
  () => {
    import('../io/fileops/templates.js').then(m => m.saveTemplateDialog())
    return true
  },
  { icon: '📐', desc: 'הסגנונות, העימוד ומערכות הביאורים (ואם רוצים גם התוכן) נשמרים ב"התבניות שלי" במסמך חדש' }
)
def(
  'recent_files',
  'קבצים אחרונים',
  'קובץ',
  () => {
    import('../ui/dialogs/recent.js').then(m => m.recentDialog())
    return true
  },
  { icon: '🕘', desc: 'הקבצים שנפתחו או נשמרו לאחרונה, עם אפשרות לנעוץ' }
)
def('library', 'טיוטות ומסמכים שמורים', 'קובץ', () => services.ui.library(), { icon: '🗄' })
def('export_html', 'ייצוא HTML', 'קובץ', () => services.file.exportAs('html'), { icon: 'HTML' })
def('export_txt', 'ייצוא טקסט', 'קובץ', () => services.file.exportAs('txt'), { icon: 'TXT' })
def('export_md', 'ייצוא Markdown', 'קובץ', () => services.file.exportAs('md'), { icon: 'MD' })
def('export_docx', 'ייצוא Word (DOCX)', 'קובץ', () => services.file.exportAs('docx'), { icon: 'DOCX' })
def('print', 'הדפסה / שמירה כ-PDF', 'קובץ', () => services.ui.print(), { key: 'Mod-p', icon: '🖨' })
def('settings', 'הגדרות', 'יישום', () => services.ui.settings(), { icon: '⚙' })
def('layout_settings', 'הגדרות עימוד ומדורים', 'פריסה', () => services.ui.layoutSettings(), { icon: '▤⚙' })
def('text_height', 'הטקסט לגובה העמוד…', 'פריסה', () => services.ui.layoutSettings('text'), {
  icon: '↕',
  desc: 'בעמוד שלא מתמלא: הטקסט למעלה, באמצע, למטה, או מפוזר לכל הגובה'
})
def(
  'heading_drop',
  'פרק שמתחיל נמוך בעמוד…',
  'פריסה',
  () => {
    const { $from } = docState.view.state.selection
    services.ui.headingStyle($from.parent.type.name === 'heading' ? $from.parent.attrs.level : 1)
  },
  { icon: '⤓', desc: 'בסגנון הכותרת: רווח מראש העמוד, ובאיזה עמוד הכותרת מתחילה' }
)
def('systems_settings', 'הגדרת מערכות הערות', 'הערות', () => services.ui.settings('systems'), { icon: '❖⚙' })
def(
  'note_title_font',
  'גופן שמות המדורים (מעל ההערות)',
  'הערות',
  () => {
    services.ui.settings('systems')
    setTimeout(() => document.getElementById('note-title-font')?.focus(), 100)
  },
  { icon: '❖', desc: 'הגופן של שמות הביאורים ("משנה ברורה" וכו׳) בעימוד הספר ועל קו המפריד' }
)
def('outline', 'הצגה/הסתרה של חלונית הצד', 'תצוגה', () => services.ui.toggleOutline(), { key: 'Mod-\\', icon: '☰' })
def(
  'view_notes',
  'עריכת ביאורים בנפרד',
  'תצוגה',
  () => services.ui.setView(userPrefs.prefs.view === 'notes' ? userPrefs.prefs.prevView || 'write' : 'notes'),
  { key: 'F8', icon: '❖' }
)
def('view_write', 'תצוגת כתיבה', 'תצוגה', () => services.ui.setView('write'), { key: 'F5', icon: '✎' })
def('view_split', 'כתיבה לצד העימוד', 'תצוגה', () => services.ui.setView('split'), { key: 'F6', icon: '✎▯' })
def(
  'view_pages',
  'תצוגת עמודים',
  'תצוגה',
  () => {
    if (userPrefs.prefs.onPage && userPrefs.prefs.view === 'pages') {
      userPrefs.prefs.onPage = false
      services.ui.applyLayout()
    } else services.ui.setView('pages')
  },
  { key: 'F7', icon: '▯▯' }
)
def('view_onpage', 'כתיבה על הדף (עריכה בעימוד)', 'תצוגה', () => services.ui.setView('onpage'), {
  key: 'Shift-F7',
  icon: '✍',
  desc: 'כותבים ומתקנים ישירות בעמודי הספר המעומדים'
})
