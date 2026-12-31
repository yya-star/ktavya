// עלון בעימוד חופשי – מבנה הנתונים, קטגוריות ותבניות.
// מסמך עלון הוא חיבור רגיל (doc + meta) שבו meta.leaflet מתאר עמודים ומסגרות, והטקסט עצמו נמצא בעורך:
// כל "סיפור" (טקסט של שרשרת מסגרות מקושרות) מתחיל בסמן page_break עם attrs.story. כך כל העורך של רושם –
// גופנים, ניקוד, סגנונות, ביאורים, ביטול, חיפוש ושמירה – עובד גם בעלון בלי שינוי.
import { schema } from '../doc/schema.js'
import { newId } from '../util.js'
import { newDocMeta } from '../doc/model.js'

export const CATEGORIES = [
  { id: 'book', name: 'ספר תורני', desc: 'חיבור רציף עם מערכות ביאורים ועימוד תורני אוטומטי' },
  { id: 'leaflet', name: 'עלון (ניסיוני)', desc: 'עמודים עם מסגרות חופשיות: טקסט מקושר, תמונות, צורות ורקעים' },
  { id: 'ad', name: 'מודעה / הזמנה (ניסיוני)', desc: 'עמוד אחד מעוצב' }
]

export const PAGE_SIZES = { A4: [210, 297], A5: [148, 210], A3: [297, 420], Letter: [216, 279] }

// ---------- בניית תבניות ----------
const P = (text, attrs = {}) =>
  schema.nodes.paragraph.create({ id: newId(), ...attrs }, text ? schema.text(text) : null)
const H = (text, level = 1) => schema.nodes.heading.create({ id: newId(), level, numbered: false }, schema.text(text))
const marker = (story, name) => schema.nodes.page_break.create({ id: newId(), story, name })

const T = (story, page, x, y, w, h, o = {}) => ({
  id: newId('f'),
  type: 'text',
  page,
  x,
  y,
  w,
  h,
  rot: 0,
  story,
  seq: o.seq || 0,
  cols: 1,
  gap: 4,
  pad: 0,
  valign: 'top',
  ...o
})
const IMG = (page, x, y, w, h, o = {}) => ({
  id: newId('f'),
  type: 'image',
  page,
  x,
  y,
  w,
  h,
  rot: 0,
  src: '',
  fit: 'cover',
  wrap: true,
  wrapGap: 3,
  ...o
})
const SH = (page, x, y, w, h, shape, o = {}) => ({
  id: newId('f'),
  type: 'shape',
  page,
  x,
  y,
  w,
  h,
  rot: 0,
  shape,
  fill: '#f3ead8',
  stroke: '#8a6a2c',
  strokeW: 0.6,
  wrap: false,
  wrapGap: 3,
  ...o
})

const LOREM =
  'בפרשתנו מבואר שהדברים נאמרו בדרך כלל, ומכל מקום יש לעיין בפרטיהם. וכבר כתבו הראשונים שהעיקר כדברי המפרשים, ודבריהם מאירים את כל הסוגיא. '

function storyBlocks(kind) {
  switch (kind) {
    case 'title':
      return [H('גליון שבת קודש', 1), P('פרשת השבוע · גליון מס׳ 1', { align: 'center' })]
    case 'main':
      return [
        H('דבר תורה', 2),
        P(LOREM.repeat(3)),
        P(LOREM.repeat(2)),
        H('מן המקורות', 3),
        P(LOREM.repeat(3)),
        P(LOREM.repeat(3))
      ]
    case 'side':
      return [H('זמני השבת', 3), P('הדלקת נרות: ‎16:05'), P('צאת השבת: ‎17:20'), P('שיעור לפני מנחה בבית הכנסת')]
    case 'sources':
      return [
        H('דף מקורות', 1),
        H('א. המקור', 3),
        P(LOREM.repeat(3)),
        H('ב. ביאור', 3),
        P(LOREM.repeat(3)),
        H('ג. להלכה', 3),
        P(LOREM.repeat(3))
      ]
    case 'ad':
      return [
        H('הנכם מוזמנים', 1),
        P('לשמחת', { align: 'center' }),
        H('בר מצוה', 2),
        P('שתתקיים אי״ה ביום ...', { align: 'center' }),
        P('באולם ...', { align: 'center' })
      ]
    case 'notice':
      return [H('מודעה לציבור', 1), P('פרטים נוספים בהמשך', { align: 'center' })]
    case 'back':
      return [H('לעילוי נשמת', 3), P('ניתן להקדיש את הגליון', { align: 'center' })]
    default:
      return [P('')]
  }
}

// כל תבנית: גודל, עמודים, סיפורים (מזהה → סוג תוכן) ומסגרות. המידות במ״מ.
export const TEMPLATES = {
  shabbat: {
    cat: 'leaflet',
    name: 'עלון שבת',
    desc: 'כותרת עם מסגרת, דבר תורה בשני טורים, תיבת זמנים ותמונה',
    size: 'A4',
    pages: 1,
    build(st) {
      return [
        SH(0, 12, 10, 186, 34, 'roundrect', { fill: '#f6efe0', stroke: '#8a6a2c', strokeW: 0.8 }),
        T(st.title, 0, 16, 13, 178, 28, { valign: 'middle' }),
        T(st.main, 0, 12, 52, 186, 232, { cols: 2, gap: 6 }),
        IMG(0, 140, 60, 58, 52, { wrapSide: 'auto' }),
        SH(0, 12, 232, 70, 52, 'rect', { fill: '#fbf7ee', stroke: '#8a6a2c', wrap: true }),
        T(st.side, 0, 15, 235, 64, 46)
      ]
    },
    stories: { title: 'title', main: 'main', side: 'side' }
  },
  sources: {
    cat: 'leaflet',
    name: 'דף מקורות',
    desc: 'כותרת ומקורות ממוספרים בטור רחב',
    size: 'A4',
    pages: 1,
    build(st) {
      return [SH(0, 15, 12, 180, 0.1, 'line', { stroke: '#555', strokeW: 1 }), T(st.sources, 0, 15, 16, 180, 268)]
    },
    stories: { sources: 'sources' }
  },
  folded: {
    cat: 'leaflet',
    name: 'עלון מקופל (4 עמודים)',
    desc: 'גיליון A4 מקופל לארבעה עמודי A5, טקסט שעובר מעמוד לעמוד',
    size: 'A5',
    pages: 4,
    build(st) {
      return [
        SH(0, 8, 8, 132, 194, 'rect', { fill: 'transparent', stroke: '#8a6a2c', strokeW: 1.2 }),
        T(st.title, 0, 14, 40, 120, 40, { valign: 'middle' }),
        IMG(0, 34, 90, 80, 70, { wrap: false }),
        T(st.main, 1, 12, 12, 124, 186, { seq: 0 }),
        T(st.main, 2, 12, 12, 124, 186, { seq: 1 }),
        T(st.back, 3, 14, 80, 120, 50, { valign: 'middle' })
      ]
    },
    stories: { title: 'title', main: 'main', back: 'back' }
  },
  ad: {
    cat: 'ad',
    name: 'הזמנה',
    desc: 'עמוד אחד עם מסגרת מעוטרת ותוכן במרכז',
    size: 'A5',
    pages: 1,
    build(st) {
      return [
        SH(0, 8, 8, 132, 194, 'roundrect', { fill: '#fffaf0', stroke: '#9b7a2f', strokeW: 1.6 }),
        SH(0, 12, 12, 124, 186, 'roundrect', { fill: 'transparent', stroke: '#9b7a2f', strokeW: 0.5 }),
        T(st.ad, 0, 20, 30, 108, 150, { valign: 'middle' })
      ]
    },
    stories: { ad: 'ad' }
  },
  notice: {
    cat: 'ad',
    name: 'מודעה',
    desc: 'כותרת גדולה, תמונה וטקסט',
    size: 'A4',
    pages: 1,
    build(st) {
      return [
        SH(0, 0, 0, 210, 60, 'rect', { fill: '#2d4a6b', stroke: 'transparent', strokeW: 0 }),
        T(st.title, 0, 15, 12, 180, 38, { valign: 'middle', color: '#ffffff' }),
        IMG(0, 55, 75, 100, 80, { wrap: false }),
        T(st.main, 0, 20, 170, 170, 110)
      ]
    },
    stories: { title: 'notice', main: 'side' }
  },
  blank: {
    cat: 'leaflet',
    name: 'עמוד ריק',
    desc: 'עמוד A4 ומסגרת טקסט אחת',
    size: 'A4',
    pages: 1,
    build(st) {
      return [T(st.text, 0, 20, 20, 170, 257)]
    },
    stories: { text: 'empty' }
  }
}

export function newLeaflet(key, title) {
  const t = TEMPLATES[key] || TEMPLATES.blank
  const meta = newDocMeta(title || t.name)
  const [w, h] = PAGE_SIZES[t.size] || PAGE_SIZES.A4
  const st = {},
    blocks = []
  for (const [sid, kind] of Object.entries(t.stories)) {
    const id = newId('st')
    st[sid] = id
    blocks.push(marker(id, sid), ...storyBlocks(kind))
  }
  meta.leaflet = {
    template: key,
    cat: t.cat,
    size: t.size,
    w,
    h,
    pages: Array.from({ length: t.pages }, () => ({ id: newId('pg'), bg: '#ffffff' })),
    frames: t.build(st).map((f, i) => ({ ...f, z: i + 1 }))
  }
  meta.settings.defaultStyle = meta.settings.defaultStyle || 'body'
  return { doc: schema.nodes.doc.create(null, blocks), meta }
}

// ---------- סיפורים בתוך המסמך ----------
// טווחי הסיפורים: id → {marker, from, to} (from/to = תחילת וסוף התוכן, אחרי הסמן)
export function storyRanges(doc) {
  const out = new Map()
  let cur = null
  doc.forEach((n, pos) => {
    if (n.type.name === 'page_break' && n.attrs.story) {
      if (cur) cur.to = pos
      cur = { id: n.attrs.story, name: n.attrs.name, marker: pos, from: pos + n.nodeSize, to: doc.content.size }
      out.set(cur.id, cur)
    }
  })
  return out
}

// מסמך נפרד עם התוכן של סיפור אחד (לציור במסגרות)
export function storyDoc(doc, r) {
  const kids = []
  doc.nodesBetween(r.from, r.to, (n, pos) => {
    if (pos >= r.from && pos < r.to) kids.push(n)
    return false
  })
  if (!kids.length) kids.push(schema.nodes.paragraph.create())
  return schema.nodes.doc.create(null, kids)
}

// סיפור חדש בסוף המסמך
export function addStoryTr(tr, name = 'טקסט') {
  const id = newId('st')
  tr.insert(tr.doc.content.size, [marker(id, name), P('')])
  return id
}

export const isLeaflet = meta => !!meta?.leaflet
export const chainOf = (meta, story) =>
  meta.leaflet.frames
    .filter(f => f.type === 'text' && f.story === story)
    .sort((a, b) => a.seq - b.seq || a.page - b.page)
