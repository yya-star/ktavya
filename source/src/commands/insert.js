// הוספה (טבלה, תמונה, מפריד, דף שער...) והערות. רשימות – lists.js
import { TextSelection } from 'prosemirror-state'
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { gotoNote, closeNote } from '../editor/notes.js'
import { newId } from '../util.js'
import { moveMarkerBy, markerAtCursor } from '../editor/markermove.js'
import { shiftPicked } from './headingtree.js'
import { V, def } from './registry.js'
import { insertBlock, insertBreak } from './breaks.js'
import { findCover, isCover, pageAround } from './coverpage.js'
import { currentSection } from './sectionscope.js'
import { canWrite, stillSelected } from './transaction.js'
import { switchNoteOpen, noteOpenPref } from '../ui/shell/docview.js'
import { toggleFold, foldAll, foldByType } from '../editor/notes/fold.js'

// ----- הוספה -----
export { insertBlock }
def('page_break', 'מעבר עמוד', 'הוספה', () => insertBreak('page_break'), {
  key: 'Mod-Enter',
  icon: '⤓עמ׳',
  desc: 'הטקסט שאחרי הסמן מתחיל בעמוד הבא'
})
// מעבר מקטע (ui/dialogs/section.js) ומעבר טור – כמו ב־Word (Ctrl+Shift+Enter)
def(
  'section_break',
  'מעבר מקטע…',
  'הוספה',
  () => {
    if (docState.meta.word) {
      services.toast('במסמך Word במצב תאימות המקטעים נשמרים כמו שהם. להוספת מקטע – המרה לחיבור רושם')
      return false
    }
    import('../ui/dialogs/section.js').then(m => m.sectionDialog(null))
    return true
  },
  { icon: '§', desc: 'מכאן מתחיל מקטע חדש: בעמוד חדש, זוגי או אי־זוגי, עם טורים ושוליים משלו' }
)
def(
  'section_edit',
  'מאפייני המקטע…',
  'הוספה',
  () => {
    const v = V(),
      sel = v.state.selection,
      n = sel.node
    // מעבר מסומן, או המקטע שבו הסמן
    const at = n?.type.name === 'section_break' ? sel.from : v === docState.view ? currentSection()?.pos : null
    if (at == null) {
      services.toast('בחרו מעבר מקטע (לחיצה עליו), או לחצו עליו לחיצה כפולה')
      return false
    }
    import('../ui/dialogs/section.js').then(m => m.sectionDialog(at))
    return true
  },
  { icon: '§✎', desc: 'הדף, השוליים, הטורים והמספור של המקטע המסומן' }
)
def('column_break', 'מעבר טור', 'הוספה', () => insertBreak('column_break'), {
  key: 'Mod-Shift-Enter',
  icon: '⫼',
  desc: 'הטקסט שאחרי ממשיך בטור הבא (בגוף של טור אחד – בעמוד הבא)'
})
def(
  'hard_break',
  'שורה חדשה בתוך הפסקה',
  'הוספה',
  () => {
    const v = V()
    v.dispatch(v.state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView())
    return true
  },
  { icon: '↵', desc: 'השורה נגמרת כאן, והטקסט ממשיך באותה פסקה' }
)
for (const [k, n] of [
  ['ornament', 'מפריד מעוטר ❦'],
  ['stars', 'מפריד כוכבים ✻ ✻ ✻'],
  ['line', 'קו מפריד'],
  ['double', 'קו כפול']
]) {
  def('divider_' + k, n, 'הוספה', () => insertBlock(schema.nodes.divider.create({ id: newId(), kind: k })), {
    icon: k === 'ornament' ? '❦' : k === 'stars' ? '✻✻' : k === 'line' ? '—' : '═'
  })
}
// חמשת המראות + כיתוב במרכז
for (const [k, n, ic] of [
  ['diamond', 'מעוין וקו דק', '─◆─'],
  ['leaves', 'עלי דפוס', '❧'],
  ['pearls', 'שרשרת פנינים', '•••'],
  ['label', 'תווית ממוסגרת', '▭'],
  ['bars', 'פסים כפולים', '═✧═']
]) {
  def('divider_' + k, 'מפריד ' + n, 'הוספה', () => insertBlock(schema.nodes.divider.create({ id: newId(), kind: k })), {
    icon: ic
  })
}
def(
  'divider_caption',
  'מפריד עם כיתוב…',
  'הוספה',
  () => {
    import('../ui/dividerdlg.js').then(m => m.dividerDialog(null))
    return true
  },
  { icon: '─א─' }
)
def(
  'divider_edit',
  'עריכת המפריד (כיתוב ומראה)',
  'הוספה',
  () => {
    const v = V(),
      sel = v.state.selection,
      n = sel.node
    if (!n || n.type.name !== 'divider') {
      services.toast('בחרו מפריד (לחיצה עליו), או לחצו עליו לחיצה כפולה')
      return false
    }
    import('../ui/dividerdlg.js').then(m => m.dividerDialog(sel.from))
    return true
  },
  { icon: '✎' }
)
def('toc', 'תוכן עניינים', 'הוספה', () => insertBlock(schema.nodes.toc.create({ id: newId() })), { icon: '☷' })
/** בחירת קובצי תמונה והוספתם. inline – בתוך הטקסט, במקום הסמן; אחרת בשורה משלהם @param {boolean} [inline] */
export function pickPictures(inline = false) {
  const view = docState.view
  const state = view.state
  const inp = document.createElement('input')
  inp.type = 'file'
  inp.accept = 'image/*'
  inp.multiple = true
  inp.onchange = async () => {
    if (!inp.files.length) return
    try {
      const [{ ImageView }, { ImageFigure }] = await Promise.all([
        import('../editor/imageview.js'),
        import('../editor/figure.js')
      ])
      const files = Array.from(inp.files).filter(ImageFigure.isImageFile)
      if (!files.length) return services.toast('לא נבחרה תמונה בפורמט נתמך.')
      const nodes = []
      for (const file of files) {
        const attributes = await ImageFigure.fromFile(file)
        if (!attributes.natW || !attributes.natH) throw Error('Invalid image')
        nodes.push(schema.nodes.image.create({ id: newId(), ...attributes }))
      }
      if (!stillSelected(view, state))
        return services.toast('המסמך או הבחירה השתנו. יש לבחור מחדש היכן להוסיף את התמונות.')
      ImageView.insertNodes(view, nodes, null, inline)
    } catch {
      services.toast('לא ניתן להוסיף את התמונות שנבחרו. בדקו את הקבצים ונסו שוב.')
    }
  }
  inp.click()
  return true
}
def('image', 'תמונה', 'הוספה', () => pickPictures(), { icon: '🖼' })
// תמונה מסומנת
export const withImage = f => () =>
  import('../editor/imageview.js').then(m => {
    const s = m.ImageView.selected()
    if (!s) {
      services.toast('סמנו תמונה (לחיצה עליה)')
      return
    }
    return f(m, s)
  })
def(
  'image_props',
  'מאפייני תמונה',
  'הוספה',
  withImage((m, s) => import('../ui/imagedlg.js').then(d => d.ImageDialog.open(docState.view, s.pos))),
  { icon: '🖼⚙' }
)
def(
  'image_crop',
  'חיתוך תמונה',
  'הוספה',
  withImage((m, s) => import('../ui/imagedlg.js').then(d => d.ImageDialog.open(docState.view, s.pos, 'crop'))),
  { icon: '✂' }
)
def(
  'image_caption',
  'כיתוב לתמונה',
  'הוספה',
  withImage((m, s) => m.ImageView.caption(docState.view, s.pos)),
  { icon: '🖼א' }
)
def(
  'image_wrap',
  'עטיפת טקסט סביב התמונה',
  'הוספה',
  withImage((m, s) =>
    m.ImageView.setAttrs(docState.view, s.pos, {
      wrap: s.attrs.wrap === 'around' ? 'none' : 'around',
      align: s.attrs.align === 'center' ? 'right' : s.attrs.align
    })
  ),
  { icon: '▤', active: state => state.selection.node?.attrs.wrap === 'around' }
)
for (const [k, n] of [
  ['para', 'עם הפסקה'],
  ['top', 'בראש העמוד'],
  ['bottom', 'בתחתית העמוד']
])
  def(
    'image_anchor_' + k,
    'עיגון תמונה: ' + n,
    'הוספה',
    withImage((m, s) => m.ImageView.setAttrs(docState.view, s.pos, { anchor: k })),
    { icon: k === 'para' ? '¶' : k === 'top' ? '⤒' : '⤓' }
  )
// דף שער; תבניות שער: פשוט, מסגרת קלאסית, שער גמרא, שער מלא. כשהסמן בתוך שער – מחליפים את צורתו
export const TITLE_LOOKS = [
  ['plain', 'שער פשוט', '📖'],
  ['frame', 'שער במסגרת קלאסית', '🖼'],
  ['gate', 'שער גמרא (עמודים וקשת)', '⛩'],
  ['full', 'שער מלא: מחבר, הסכמות ושנה', '📜'],
  // דפים מיוחדים – עמוד שלם, בלי כותרת ובלי מספר
  ['dedication', 'דף הקדשה', '✿'],
  ['memorial', 'דף לעילוי נשמת', '🕯'],
  ['section', 'שער פנימי (חלק / מדור)', '❦'],
  ['blank', 'עמוד ריק', '▭']
]
function titlePage(look) {
  const v = docState.view
  if (!canWrite(v)) return false
  const $p = v.state.selection.$from
  // דף מאותו סוג שכבר נמצא מקבל את הצורה החדשה, והטקסט שלו נשאר
  const around = pageAround($p),
    inCover = !!around && isCover(around.node.attrs.look),
    old = isCover(look) ? findCover(v.state.doc, $p) : inCover ? null : around
  if (old) {
    v.dispatch(v.state.tr.setNodeMarkup(old.pos, null, { ...old.node.attrs, look }).scrollIntoView())
    v.focus()
    services.toast('צורת השער: ' + TITLE_LOOKS.find(x => x[0] === look)[1])
    return true
  }
  const P = (text, size, extra = {}) =>
    schema.nodes.paragraph.create({ id: newId(), align: 'center', size, ...extra }, text ? schema.text(text) : null)
  const t = docState.meta?.title && docState.meta.title !== 'חיבור חדש' ? docState.meta.title : 'שם הספר'
  const content = {
    plain: () => [
      P(t, 36, { spaceAfter: 18 }),
      P('על ענייני…', 16, { spaceAfter: 36 }),
      P('חובר על ידי', 13),
      P('שם המחבר', 18, { spaceAfter: 48 }),
      P('מקום · שנת תשפ״ז', 13)
    ],
    frame: () => [
      P('ספר', 15, { spaceAfter: 4 }),
      P(t, 38, { spaceAfter: 14 }),
      P('❦', 16, { spaceAfter: 14 }),
      P('על ענייני…', 16, { spaceAfter: 30 }),
      P('חוברו ונערכו בעזה״י', 13),
      P('על ידי', 13),
      P('שם המחבר', 18, { spaceAfter: 40 }),
      P('מקום', 13),
      P('שנת תשפ״ז לפ״ק', 13)
    ],
    gate: () => [
      P('ספר', 16, { spaceAfter: 2 }),
      P(t, 40, { spaceAfter: 12 }),
      P('על ענייני…', 15, { spaceAfter: 10 }),
      P('עם פירושים וחידושים', 13, { spaceAfter: 26 }),
      P('חוברו על ידי', 12),
      P('שם המחבר', 17, { spaceAfter: 30 }),
      P('נדפס בשנת', 12),
      P('תשפ״ז לפ״ק', 14)
    ],
    dedication: () => [
      P('❦', 18, { spaceAfter: 20 }),
      P('הספר מוקדש', 15, { spaceAfter: 12 }),
      P('לכבוד הורי היקרים', 20, { spaceAfter: 10 }),
      P('שיחיו לאורך ימים ושנים טובות', 14, { spaceAfter: 20 }),
      P('❦', 18)
    ],
    memorial: () => [
      P('לעילוי נשמת', 17, { spaceAfter: 16 }),
      P('אבי מורי', 14),
      P('ר׳ … ב״ר … ז״ל', 22, { spaceAfter: 10 }),
      P('נלב״ע … לחודש … תשפ״…', 13, { spaceAfter: 18 }),
      P('ת.נ.צ.ב.ה.', 15)
    ],
    section: () => [P('חלק ראשון', 30, { spaceAfter: 18 }), P('❦', 18, { spaceAfter: 18 }), P('שם החלק', 20)],
    blank: () => [P('', 12)],
    full: () => [
      P('ספר', 15),
      P(t, 38, { spaceAfter: 10 }),
      P('והוא חיבור על…', 15, { spaceAfter: 6 }),
      P('בו יבוארו…', 13, { spaceAfter: 18 }),
      P('❦  ❦  ❦', 13, { spaceAfter: 18 }),
      P('חוברו ונערכו בעזה״י על ידי', 13),
      P('שם המחבר', 19, { spaceAfter: 6 }),
      P('בן לאאמו״ר…', 12, { spaceAfter: 20 }),
      P('ונלוו אליו הסכמות גדולי ישראל שליט״א', 13, { spaceAfter: 30 }),
      P('יוצא לאור על ידי…', 12),
      P('מקום · שנת תשפ״ז לפ״ק', 13)
    ]
  }[look]()
  const node = schema.nodes.title_page.create({ id: newId(), look }, content)
  // דף אחר, כשהסמן בשער – אחרי השער
  const pos = isCover(look) ? 0 : around ? around.pos + around.node.nodeSize : $p.depth === 0 ? $p.pos : $p.before(1)
  const tr = v.state.tr.insert(pos, node)
  const first = { plain: 0, section: 0, blank: 0, dedication: 2, memorial: 2 }[look] ?? 1,
    at = pos + 1 + [...Array(first).keys()].reduce((a, i) => a + node.child(i).nodeSize, 0)
  tr.setSelection(TextSelection.create(tr.doc, at + 1, at + 1 + node.child(first).content.size))
  v.dispatch(tr.scrollIntoView())
  v.focus()
  return true
}
def('title_page', 'דף שער', 'הוספה', () => titlePage('plain'), { icon: '📖' })
for (const [k, n, ic] of TITLE_LOOKS)
  def('title_page_' + k, n, 'הוספה', () => titlePage(k), {
    icon: ic,
    desc: isCover(k)
      ? 'מוסיף דף שער בראש החיבור. אם כבר יש שער – מחליף את צורתו בלי לגעת בטקסט'
      : 'מוסיף דף כזה לפני הפסקה שבסמן. כשהסמן בתוך דף מיוחד אחר – מחליף את צורתו'
  })
// ליטוש עמוד
const PL = f => () => import('../ui/pages/polish.js').then(m => f(m.Polish))
const plActive = k => st => !!st.selection.$from.parent.attrs[k]
def(
  'pl_break',
  'התחלה בעמוד חדש',
  'ליטוש',
  PL(P => P.toggle('breakBefore', 'page')),
  {
    icon: '⤒',
    active: st => st.selection.$from.parent.attrs.breakBefore === 'page'
  }
)
def(
  'pl_keep',
  'לא לפצל את הפסקה בין עמודים',
  'ליטוש',
  PL(P => P.toggle('keepTogether', true)),
  { icon: '⊟', active: plActive('keepTogether') }
)
def(
  'pl_keepnext',
  'צמודה לפסקה הבאה',
  'ליטוש',
  PL(P => P.toggle('keepNext', true)),
  { icon: '⇣', active: plActive('keepNext') }
)
def(
  'pl_nudge',
  'העברת שורה לעמוד הבא',
  'ליטוש',
  PL(P => P.nudge(1)),
  { icon: '↧', active: plActive('nudge') }
)
def(
  'pl_unnudge',
  'החזרת שורה לעמוד',
  'ליטוש',
  PL(P => P.nudge(-1)),
  { icon: '↥' }
)
def(
  'pl_tighter',
  'צמצום אותיות',
  'ליטוש',
  PL(P => P.track(-3)),
  {
    icon: '→←',
    active: st => {
      const $f = st.selection.$from
      return $f.depth >= 1 && $f.node(1).attrs.track < 0
    }
  }
)
def(
  'pl_looser',
  'ריווח אותיות',
  'ליטוש',
  PL(P => P.track(3)),
  {
    icon: '←→',
    active: st => {
      const $f = st.selection.$from
      return $f.depth >= 1 && $f.node(1).attrs.track > 0
    }
  }
)
def(
  'pl_track0',
  'ריווח רגיל',
  'ליטוש',
  PL(P => P.track(0)),
  { icon: '↔' }
)
def(
  'pl_fit_less',
  'צמצום עד חיסכון שורה',
  'ליטוש',
  PL(P => P.fit(-1)),
  { icon: '⇥⇤' }
)
def(
  'pl_fit_more',
  'ריווח עד שורה נוספת',
  'ליטוש',
  PL(P => P.fit(1)),
  { icon: '⇤⇥' }
)
def(
  'pl_lock',
  'נעילת העמוד',
  'ליטוש',
  PL(P => P.lockPage()),
  { icon: '🔒' }
)
def(
  'pl_unlock',
  'שחרור כל הנעילות',
  'ליטוש',
  PL(P => P.unlockAll()),
  { icon: '🔓' }
)
def(
  'pl_clear',
  'ניקוי הליטוש מהפסקה',
  'ליטוש',
  PL(P => P.clear(false)),
  { icon: '⌫' }
)
def(
  'pl_clear_all',
  'ניקוי הליטוש מכל החיבור',
  'ליטוש',
  PL(P => P.clear(true)),
  { icon: '⌫⌫' }
)
def(
  'fill_page',
  'מילוי עמודים (בלי רווח בין הגוף לביאורים)',
  'ליטוש',
  () => {
    docState.meta.layout.fillPage = docState.meta.layout.fillPage === false
    editorHooks.metaChanged()
    services.toast(docState.meta.layout.fillPage === false ? 'מילוי עמודים כבוי' : 'מילוי עמודים פועל')
    return true
  },
  { icon: '▤', active: () => docState.meta?.layout.fillPage !== false }
)
// איפה הביאורים נפתחים (בתצוגה הרציפה) – לחיבור הזה, נשמר מקומית (ui/shell/docview.js). השמות הישנים נשארו (קיצורים מותאמים)
for (const [k, n, ic] of [
  ['line', 'ביאורים נפתחים: מתחת לשורה', '⤓'],
  ['popup', 'ביאורים נפתחים: מרחפת', '◳'],
  ['inline', 'ביאורים נפתחים: בזרימה', '▭'],
  ['paragraph', 'ביאורים נפתחים: מתחת לפסקה', '¶'],
  ['panel', 'ביאורים נפתחים: חלונית בתחתית החלון', '▁']
])
  def('note_edit_' + k, n, 'הערות', () => switchNoteOpen(k), {
    icon: ic,
    active: () => noteOpenPref() === k,
    desc: 'בתצוגה הרציפה כל סוגי הביאורים נפתחים כך (חוץ ממערכת שנבחרה לה צורה משלה בהגדרות המערכת). נשמר לחיבור הזה במחשב, לא בקובץ. בתצוגת דפים הביאורים תמיד בתחתית העמוד'
  })
// פתיחה וסגירה של ביאורים בתצוגה "בזרימה" (editor/notes/fold.js)
def('note_fold', 'פתיחה/סגירה של הביאור (או של הביאורים בבחירה)', 'הערות', () => toggleFold(), {
  key: 'Alt-Shift-o',
  icon: '⊟',
  desc: 'בתצוגה "בזרימה": סגור = הציון בלבד, פתוח = התוכן בתוך הטקסט'
})
def('note_open_all', 'פתיחת כל הביאורים', 'הערות', () => foldAll(false), { key: 'Alt-Shift-=', icon: '⊞' })
def('note_close_all', 'סגירת כל הביאורים', 'הערות', () => foldAll(true), { key: 'Alt-Shift--', icon: '⊟' })
def('note_fold_type', 'פתיחה/סגירה לפי סוג ביאור…', 'הערות', () => foldByType(), { icon: '☰' })
def(
  'print_press',
  'הפקה לדפוס (PDF)',
  'קובץ',
  () => (docState.meta?.leaflet ? services.ui.print() : import('../ui/pages/press.js').then(m => m.PressDialog.open())),
  { icon: '🖶' }
)
def(
  'tab',
  'טאב',
  'הוספה',
  () => {
    const v = V()
    v.dispatch(v.state.tr.insertText('\t'))
    return true
  },
  { icon: '⇥' }
)

// ----- הערות -----
const markerView = () => {
  const v = docState.activeView?.() || docState.view
  return markerAtCursor(v.state) == null && markerAtCursor(docState.view.state) != null ? docState.view : v
}
// בכותרת, כשהסמן לא על ציון, אותם מקשים משנים את רמת הכותרת, כמו ב־Word. החץ לכיוון תחילת השורה מעלה רמה
const moveMarker = dir => {
  const view = markerView(),
    { $head } = view.state.selection,
    ltr = $head.parent.attrs.dir === 'ltr'
  if (markerAtCursor(view.state) == null && shiftPicked(dir > 0 === !ltr ? 1 : -1)) return true
  return moveMarkerBy(view, dir)
}
def('marker_fwd', 'הזזת הציון מילה קדימה (עם הביאור)', 'הערות', () => moveMarker(1), {
  key: 'Alt-Shift-ArrowLeft',
  icon: '⇠¹',
  desc: 'הסמן צמוד לציון; תוכן הביאור עובר איתו. אפשר גם לגרור את הציון בעכבר'
})
def('marker_back', 'הזזת הציון מילה אחורה (עם הביאור)', 'הערות', () => moveMarker(-1), {
  key: 'Alt-Shift-ArrowRight',
  icon: '¹⇢'
})
def('note_next', 'ביאור הבא', 'הערות', () => gotoNote(1), { key: 'Alt-PageDown', icon: '▼ב' })
def('note_prev', 'ביאור קודם', 'הערות', () => gotoNote(-1), { key: 'Alt-PageUp', icon: '▲ב' })
def(
  'note_next_same',
  'ביאור הבא מאותה מערכת',
  'הערות',
  () => gotoNote(1, docState.activeInner ? docState.activeInner.node.attrs.sys : docState.lastSys || 's1'),
  { key: 'Alt-Shift-PageDown', icon: '▼=' }
)
def(
  'note_prev_same',
  'ביאור קודם מאותה מערכת',
  'הערות',
  () => gotoNote(-1, docState.activeInner ? docState.activeInner.node.attrs.sys : docState.lastSys || 's1'),
  { key: 'Alt-Shift-PageUp', icon: '▲=' }
)
def(
  'note_close',
  'חזרה מהביאור לטקסט',
  'הערות',
  () => {
    if (docState.activeInner) {
      closeNote(docState.activeInner)
      return true
    }
    return false
  },
  { icon: '↩' }
)
def(
  'note_delete',
  'מחיקת הביאור הפתוח (ניתן לביטול)',
  'הערות',
  () => {
    const nv = docState.activeInner
    if (!nv) {
      services.toast('פתח ביאור כדי למחוק אותו')
      return false
    }
    const id = nv.node.attrs.id,
      outer = nv.outerView
    closeNote(nv)
    import('../editor/notes.js').then(m => m.deleteNote(outer, id))
    return true
  },
  { icon: '🗑ב' }
)
