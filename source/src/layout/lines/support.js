// מה מנוע השורות יודע לעמד. מה שלא – החיבור כולו עובר למנוע הקודם (layout/choose.js), כדי ששום תוכן לא ייעלם
import { ownPage } from '../../doc/sections.js'

const BLOCKS = new Set([
  'paragraph',
  'heading',
  'divider',
  'image',
  'table',
  'ordered_list',
  'bullet_list',
  'blockquote',
  'toc',
  'bib_block',
  'index_block',
  'title_page',
  'page_break',
  'section_break',
  'column_break'
])
const INLINE = new Set([
  'text',
  'hard_break',
  'xref',
  'seq',
  'cite',
  'index_entry',
  'word_object',
  'list_mark',
  'inline_image'
])
/** תמונות ותיבות שעומדות בתוך השורה: כל אחת היא תו אחד, ברוחב שלה */
export const OBJECTS = '.word-object, .inpic'
const PLACES = new Set(['bottom', 'margin', 'end', 'inline'])

// תבניות שבהן שני פירושים עומדים בצדי הגוף (around.js)
const SIDE_PLACES = new Set(['inner', 'outer', 'right', 'left'])
export const hasSides = L => L.template === 'gemara' || L.template === 'sa'

/** זורקים כשמתגלה באמצע העימוד דבר שהמנוע לא תומך בו */
export const notSupported = why => Object.assign(Error(why), { unsupported: why })

/** מה בחיבור לא נתמך (טקסט להודעה), או null
 * @param {import('prosemirror-model').Node} doc @param {any} meta
 * @param {{ sectionFor: Map<string, any>, sides?: boolean, parted?: boolean }} ctx sides – מותר לעמד פירושים בצדי הגוף;
 * parted – החיבור כבר מחולק לקטעים לפי הדף שלהם (parts.js) */
export function unsupported(doc, meta, { sectionFor, sides = false, parted = false }) {
  const L = meta.layout,
    beside = sides && hasSides(L),
    nested = new Set(meta.systems.filter(s => s.nestedOnly).map(s => s.id))
  if (typeof Intl.v8BreakIterator !== 'function') return 'הדפדפן הזה'
  if (!beside && !['regular', 'mb'].includes(L.template)) return 'התבנית הזו'
  if (L.body.engine === 'classic') return 'המנוע הישן של החיבור'
  if (L.template === 'regular' && L.body.notesPlace === 'group' && (L.body.columns || 1) > 1)
    return 'ביאורים אחרי כל פסקה'
  if (L.justLadder) return 'סולם יישור'
  if (meta.settings?.bidi === 'auto') return 'כיווניות אוטומטית'
  let why = null
  doc.forEach(block => {
    if (why) return
    const type = block.type.name
    if (!BLOCKS.has(type)) return (why = 'סוג פסקה: ' + type)
    if (type === 'section_break' && !parted && ownPage(block.attrs)) return (why = 'מקטע עם דף משלו')
    if (type === 'heading' && block.attrs.tpl) return (why = 'תבנית משלו לפרק')
    if (type === 'paragraph' && block.attrs.wl) return (why = 'מספור של Word')
    block.descendants(n => {
      if (why) return false
      const t = n.type.name
      if (t === 'note') {
        if (nested.has(n.attrs.sys)) return false
        const place = sectionFor.get(n.attrs.sys)?.position || 'hidden'
        if (place === 'hidden') return false
        if (!PLACES.has(place) && !(beside && SIDE_PLACES.has(place))) why = 'ביאורים בצד העמוד'
      } else if (n.isInline && !INLINE.has(t)) why = 'רכיב בתוך השורה: ' + t
      return !why
    })
  })
  return why
}
