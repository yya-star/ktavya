// רשימות, הוספה (טבלה, תמונה, מפריד, דף שער...) והערות
import { wordToggleList, wordLevel, wordRestart } from '../word/wordlists.js'
import { wrapInList, liftListItem, sinkListItem } from 'prosemirror-schema-list'
import { TextSelection } from 'prosemirror-state'
import { schema } from '../doc/schema.js'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { editorHooks } from '../ctx/editor.js'
import { gotoNote, closeNote } from '../editor/notes.js'
import { newId } from '../util.js'
import { moveMarkerBy, markerAtCursor } from '../editor/markermove.js'
import { V, def, run } from './registry.js'
import { stillSelected } from './transaction.js'
import { switchNoteOpen, noteOpenPref } from '../ui/shell/docview.js'
import { toggleFold, foldAll, foldByType } from '../editor/notes/fold.js'

// ----- רשימות -----
export const inList = state => {
  const $f = state.selection.$from
  for (let d = $f.depth; d > 0; d--) if ($f.node(d).type.name === 'list_item') return true
  return false
}
def(
  'list_bullet',
  'רשימת תבליטים',
  'רשימות',
  () => (docState.meta?.word ? wordToggleList('bullet') : toggleList(schema.nodes.bullet_list, {})),
  { key: 'Mod-Shift-8', icon: '•≡' }
)
def(
  'list_heb',
  'רשימה באותיות עבריות',
  'רשימות',
  () => (docState.meta?.word ? wordToggleList('heb') : toggleList(schema.nodes.ordered_list, { kind: 'heb' })),
  { key: 'Mod-Shift-7', icon: 'א.≡' }
)
def(
  'list_num',
  'רשימה ממוספרת',
  'רשימות',
  () => (docState.meta?.word ? wordToggleList('decimal') : toggleList(schema.nodes.ordered_list, { kind: 'decimal' })),
  { icon: '1.≡' }
)
def(
  'list_hebg',
  'רשימה א׳ ב׳ ג׳',
  'רשימות',
  () => (docState.meta?.word ? wordToggleList('hebg') : toggleList(schema.nodes.ordered_list, { kind: 'heb-g' })),
  { icon: 'א׳≡' }
)
for (const [id, kind, title, icon] of [
  ['list_alpha', 'alpha', 'מספור באותיות לטיניות', 'a.'],
  ['list_heb_paren', 'heb-paren', 'מספור עברי עם סוגר', 'א)']
]) {
  def(
    id,
    title,
    'רשימות',
    () => (docState.meta?.word ? wordToggleList(kind) : toggleList(schema.nodes.ordered_list, { kind })),
    { icon }
  )
}
def(
  'list_restart',
  'התחלת מספור מחדש / המשך רשימה קודמת',
  'רשימות',
  () => {
    if (docState.meta?.word) return wordRestart()
    const v = docState.view
    const $f = v.state.selection.$from
    for (let d = $f.depth; d > 0; d--) {
      const n = $f.node(d)
      if (n.type.name === 'ordered_list') {
        v.dispatch(v.state.tr.setNodeMarkup($f.before(d), null, { ...n.attrs, cont: !n.attrs.cont }))
        services.toast(n.attrs.cont ? 'המספור מתחיל מחדש' : 'המספור ממשיך מהרשימה הקודמת')
        return true
      }
    }
    return false
  },
  { icon: '↻1' }
)
def(
  'list_sink',
  'הורדת רמה ברשימה',
  'רשימות',
  () => (docState.meta?.word ? wordLevel(1) : run(sinkListItem(schema.nodes.list_item))()),
  { icon: '→•' }
)
def(
  'list_lift',
  'העלאת רמה ברשימה',
  'רשימות',
  () => (docState.meta?.word ? wordLevel(-1) : run(liftListItem(schema.nodes.list_item))()),
  { icon: '•←' }
)
function toggleList(type, attrs) {
  const v = docState.view
  const $f = v.state.selection.$from
  for (let d = $f.depth; d > 0; d--) {
    const n = $f.node(d)
    if (n.type === schema.nodes.ordered_list || n.type === schema.nodes.bullet_list) {
      if (n.type === type && (!attrs.kind || n.attrs.kind === attrs.kind))
        return liftListItem(schema.nodes.list_item)(v.state, v.dispatch)
      v.dispatch(v.state.tr.setNodeMarkup($f.before(d), type, { ...n.attrs, ...attrs }))
      return true
    }
  }
  const r = wrapInList(type, attrs)(v.state, v.dispatch)
  v.focus()
  return r
}

// ----- הוספה -----
export function insertBlock(node) {
  const v = docState.view
  const { state } = v
  const $t = state.selection.$to
  // כשבלוק שלם מסומן (למשל מעבר מקטע) הבחירה מסתיימת ברמת המסמך, ו־after(1) נכשל – מוסיפים במקום הזה
  const pos = $t.depth ? $t.after(1) : $t.pos
  const tr = state.tr.insert(pos, node)
  if (node.isAtom) {
    const after = pos + node.nodeSize
    if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, schema.nodes.paragraph.create())
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(after + 1, tr.doc.content.size))))
  }
  v.dispatch(tr.scrollIntoView())
  v.focus()
  return true
}
def('page_break', 'מעבר עמוד', 'הוספה', () => insertBlock(schema.nodes.page_break.create({ id: newId() })), {
  key: 'Mod-Enter',
  icon: '⤓עמ׳'
})
// מעבר מקטע (ui/dialogs/section.js) ומעבר טור – כמו ב־Word (Ctrl+Shift+Enter)
def(
  'section_break',
  'מעבר מקטע…',
  'הוספה',
  () => {
    if (docState.meta.word) {
      services.toast('במסמך Word במצב תאימות המקטעים נשמרים כמו שהם. להוספת מקטע – המרה לחיבור כתביא')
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
    if (!n || n.type.name !== 'section_break') {
      services.toast('בחרו מעבר מקטע (לחיצה עליו), או לחצו עליו לחיצה כפולה')
      return false
    }
    import('../ui/dialogs/section.js').then(m => m.sectionDialog(sel.from))
    return true
  },
  { icon: '§✎' }
)
def('column_break', 'מעבר טור', 'הוספה', () => insertBlock(schema.nodes.column_break.create({ id: newId() })), {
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
  { icon: '↵' }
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
def(
  'image',
  'תמונה',
  'הוספה',
  () => {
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
        ImageView.insertNodes(view, nodes)
      } catch {
        services.toast('לא ניתן להוסיף את התמונות שנבחרו. בדקו את הקבצים ונסו שוב.')
      }
    }
    inp.click()
    return true
  },
  { icon: '🖼' }
)
// תמונה מסומנת
const withImage = f => () =>
  import('../editor/imageview.js').then(m => {
    const s = m.ImageView.selected()
    if (!s) {
      services.toast('סמנו תמונה (לחיצה עליה)')
      return
    }
    f(m, s)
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
      wrap: s.node.attrs.wrap === 'around' ? 'none' : 'around',
      align: s.node.attrs.align === 'center' ? 'right' : s.node.attrs.align
    })
  ),
  { icon: '▤' }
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
  const v = docState.view,
    $p = v.state.selection.$from
  for (let d = $p.depth; d > 0; d--)
    if ($p.node(d).type.name === 'title_page') {
      v.dispatch(v.state.tr.setNodeMarkup($p.before(d), null, { ...$p.node(d).attrs, look }))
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
  const pos = $p.depth === 0 ? $p.pos : $p.before(1)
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
    desc: 'מוסיף דף שער בצורה זו. כשהסמן בתוך דף שער קיים – מחליף את צורתו בלי לגעת בטקסט'
  })
// ליטוש עמוד
const PL = f => () => import('../ui/pages/polish.js').then(m => f(m.Polish))
const plActive = k => st => {
  const $f = st.selection.$from
  return $f.depth >= 1 && !!$f.node(1).attrs[k]
}
def(
  'pl_break',
  'התחלה בעמוד חדש',
  'ליטוש',
  PL(P => P.toggle('breakBefore', 'page')),
  {
    icon: '⤒',
    active: st => {
      const $f = st.selection.$from
      return $f.depth >= 1 && $f.node(1).attrs.breakBefore === 'page'
    }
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
def('marker_fwd', 'הזזת הציון מילה קדימה (עם הביאור)', 'הערות', () => moveMarkerBy(markerView(), 1), {
  key: 'Alt-Shift-ArrowLeft',
  icon: '⇠¹',
  desc: 'הסמן צמוד לציון; תוכן הביאור עובר איתו. אפשר גם לגרור את הציון בעכבר'
})
def('marker_back', 'הזזת הציון מילה אחורה (עם הביאור)', 'הערות', () => moveMarkerBy(markerView(), -1), {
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
