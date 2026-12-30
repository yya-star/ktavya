// פקודות של תמונה מסומנת, לפי הסדר של "עיצוב תמונה" ב־Word: תיקונים, סגנונות, סידור, גודל.
// הוספה, מאפיינים, חיתוך, כיתוב, עטיפה ועיגון – commands/insert.js.
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { CROP_RATIOS, cropToRatio, ratioName, ratioOf } from '../doc/cropratio.js'
import { isPicture } from '../doc/inlinepicture.js'
import { fitSize, naturalMm, roomFor, sizeMm } from '../doc/picturesize.js'
import { ImageFigure } from '../editor/figure.js'
import { PICTURE_DEFAULTS, turn } from '../editor/picturefx.js'
import { pictureAttrs } from '../editor/pictureplace.js'
import { PICTURE_STYLES, PICTURE_TONES, PLAIN_TONE, styleOf } from '../editor/picturestyles.js'
import { def } from './registry.js'
import { pickPictures, withImage } from './insert.js'
import { pictureIcon } from '../ui/pictures/icons.js'

const GROUP = 'תמונה'

const selected = state => {
  const node = state.selection.node
  return isPicture(node) ? node.attrs : null
}
const when = test => state => {
  const a = selected(state)
  return !!a && test(a)
}

// שינוי אחד במאפייני התמונה המסומנת. change מחזירה את המאפיינים החדשים (או null כשאין מה לשנות)
const change = f =>
  withImage(async (m, s) => {
    // הטעינה הראשונה אורכת רגע, ובינתיים ייתכן שפקודה קודמת כבר שינתה את התמונה – ממשיכים ממה שיש עכשיו
    const view = docState.view,
      here = () => {
        const n = view.isDestroyed ? null : view.state.doc.nodeAt(s.pos)
        return n?.type === s.node.type && n.attrs.id === s.node.attrs.id ? n : null
      },
      a = here() && s.attrs,
      size = {}
    if (!a) return
    // בתמונות ישנות המידות הטבעיות לא נשמרו, והן נחוצות לחישוב המקום של תמונה מסובבת או ממוסגרת
    if (!a.natW || !a.natH) [size.natW, size.natH] = await ImageFigure.natSize(a.src)
    const node = here()
    if (!node) return
    const attrs = f({ ...pictureAttrs(view.state.doc, s.pos, docState.meta), ...size })
    if (attrs) m.ImageView.setAttrs(view, s.pos, { ...size, ...attrs })
  })

const openAt = part =>
  withImage((m, s) => import('../ui/imagedlg.js').then(d => d.ImageDialog.open(docState.view, s.pos, part)))

// קו, צבע וחיתוך של צורה נקבעים בחלון שלה ולא כאפקט של תמונה
const picturesOnly = a => {
  if (!a.shape) return true
  services.toast('זו צורה שצוירה ברושם. את הצבע והקו שלה משנים ב"עריכת הצורה" (לחיצה כפולה).')
  return false
}

// ----- סיבוב והיפוך -----
const rotated = by => a => {
  const ratio = ImageFigure.ratio(a) || 1,
    room = roomFor(docState.meta, a),
    rot = turn((a.rot || 0) + by)
  return { rot, ...fitSize(sizeMm(a, ratio, room.w), { ...a, rot }, ratio, room) }
}
def('image_rotate_right', 'סיבוב התמונה 90° ימינה', GROUP, change(rotated(90)), {
  icon: pictureIcon('rotateRight'),
  short: 'סיבוב ימינה'
})
def('image_rotate_left', 'סיבוב התמונה 90° שמאלה', GROUP, change(rotated(-90)), {
  icon: pictureIcon('rotateLeft'),
  short: 'סיבוב שמאלה'
})
// היפוך של תמונה מסובבת: הזווית מתהפכת איתה, כמו ב־Word
const flipped = key => a => ({ [key]: !a[key], rot: turn(-(a.rot || 0)) })
def('image_flip_h', 'היפוך אופקי של התמונה', GROUP, change(flipped('flipH')), {
  icon: pictureIcon('flipH'),
  short: 'היפוך אופקי',
  active: when(a => a.flipH)
})
def('image_flip_v', 'היפוך אנכי של התמונה', GROUP, change(flipped('flipV')), {
  icon: pictureIcon('flipV'),
  short: 'היפוך אנכי',
  active: when(a => a.flipV)
})

// ----- יישור -----
for (const [side, name] of [
  ['right', 'לימין'],
  ['center', 'למרכז'],
  ['left', 'לשמאל']
])
  def(
    'image_align_' + side,
    'יישור התמונה ' + name,
    GROUP,
    // תמונה שהטקסט עוטף עומדת תמיד בצד; יישור למרכז מבטל את העטיפה
    change(a => ({ align: side, ...(side === 'center' && a.wrap === 'around' ? { wrap: 'none' } : {}) })),
    { icon: pictureIcon('align_' + side), short: 'יישור ' + name, active: when(a => a.align === side) }
  )

// ----- המקום: בתוך הטקסט או בשורה משלה -----
def('image_here', 'תמונה בתוך השורה…', GROUP, () => pickPictures(true), {
  icon: pictureIcon('inline'),
  short: 'תמונה במקום הסמן',
  desc: 'התמונה נכנסת במקום הסמן, בתוך הטקסט, כמו אות. בתא של טבלה תמונה נכנסת תמיד כך'
})
const isInline = state => state.selection.node?.type.name === 'inline_image'
def(
  'image_inline',
  'תמונה בשורה עם הטקסט',
  GROUP,
  change(a => (a.wrap === 'inline' ? null : { wrap: 'inline' })),
  {
    icon: pictureIcon('inline'),
    short: 'בשורה עם הטקסט',
    desc: 'התמונה נכנסת לתחילת הפסקה הסמוכה וזזה עם הטקסט. אפשר לגרור אותה למקום אחר בשורה',
    active: isInline
  }
)
def(
  'image_block',
  'תמונה בשורה משלה',
  GROUP,
  change(a => (a.wrap === 'none' ? null : { wrap: 'none' })),
  {
    icon: pictureIcon('align_center'),
    short: 'בשורה משלה',
    desc: 'התמונה עומדת בין הפסקאות, בלי טקסט לצידה',
    active: when(a => a.wrap === 'none')
  }
)

// ----- חיתוך ליחס קבוע ולצורה -----
for (const [ratio, name] of CROP_RATIOS)
  def(
    'image_crop_' + ratio.replace(':', '_'),
    'חיתוך התמונה: ' + name,
    GROUP,
    change(a => (picturesOnly(a) ? cropToRatio(a, ratioOf(ratio)) : null)),
    { icon: '✂', short: name, active: when(a => ratioName(a) === ratio) }
  )
def(
  'image_crop_ellipse',
  'חיתוך התמונה לאליפסה או לעיגול',
  GROUP,
  change(a => (picturesOnly(a) ? { cut: a.cut ? '' : 'ellipse' } : null)),
  {
    icon: pictureIcon('ellipse'),
    short: 'אליפסה',
    desc: 'אחרי חיתוך לריבוע מתקבל עיגול. לחיצה נוספת מחזירה מלבן',
    active: when(a => a.cut === 'ellipse')
  }
)

// ----- מראה -----
for (const { id, name, look } of PICTURE_STYLES)
  def(
    'image_look_' + id,
    'סגנון תמונה: ' + name,
    GROUP,
    change(a => (picturesOnly(a) ? look : null)),
    { icon: pictureIcon('look'), short: name, active: when(a => styleOf(a) === id) }
  )
for (const [id, name, look] of PICTURE_TONES)
  def(
    'image_tone_' + (id || 'none'),
    'צבע התמונה: ' + name,
    GROUP,
    change(a => (picturesOnly(a) ? { ...PLAIN_TONE, ...look } : null)),
    { icon: pictureIcon('tone'), short: name }
  )
def('image_frame', 'מסגרת וצל לתמונה…', GROUP, openAt('frame'), { icon: pictureIcon('look'), short: 'מסגרת וצל' })
def('image_adjust', 'תיקוני צבע לתמונה…', GROUP, openAt('color'), {
  icon: pictureIcon('tone'),
  short: 'בהירות וצבע',
  desc: 'בהירות, ניגודיות, גווני אפור, ספיה ושקיפות'
})
def('image_size', 'גודל התמונה…', GROUP, openAt('size'), {
  icon: pictureIcon('size'),
  short: 'גודל בס״מ',
  desc: 'גובה ורוחב בס״מ, אחוז מהמקור וזווית הסיבוב'
})
def('image_alt', 'טקסט חלופי לתמונה…', GROUP, openAt('text'), {
  icon: pictureIcon('alt'),
  short: 'טקסט חלופי',
  desc: 'תיאור שלא מודפס, למי שלא רואה את התמונה. נשמר גם ב־Word'
})

// ----- איפוס, החלפה, דחיסה ושמירה -----
const KEPT = ['alt', 'gap', 'shape']
const plain = Object.fromEntries(Object.entries(PICTURE_DEFAULTS).filter(([k]) => !KEPT.includes(k)))
def(
  'image_reset',
  'איפוס מראה התמונה',
  GROUP,
  change(() => plain),
  {
    icon: pictureIcon('reset'),
    short: 'איפוס המראה',
    desc: 'הסרת הסיבוב, המסגרת, הצל והצבע. הגודל והחיתוך נשארים'
  }
)
def(
  'image_reset_size',
  'איפוס המראה והגודל של התמונה',
  GROUP,
  change(a => {
    const whole = { ...a, ...plain, cropT: 0, cropR: 0, cropB: 0, cropL: 0 },
      ratio = ImageFigure.ratio(whole) || 1
    if (!whole.natW) return null
    return {
      ...plain,
      cropT: 0,
      cropR: 0,
      cropB: 0,
      cropL: 0,
      ...fitSize(naturalMm(whole), whole, ratio, roomFor(docState.meta, a))
    }
  }),
  { icon: pictureIcon('reset'), short: 'איפוס המראה והגודל', desc: 'חזרה לתמונה המקורית, בלי חיתוך ובגודל הטבעי' }
)
def(
  'image_replace',
  'החלפת התמונה…',
  GROUP,
  withImage(async (m, s) => {
    if (!picturesOnly(s.node.attrs)) return
    const view = docState.view
    const { pickPicture } = await import('../ui/pictures/files.js')
    let image
    try {
      image = await pickPicture()
    } catch {
      return services.toast('קובץ התמונה אינו קריא. התמונה המקורית נשמרה.')
    }
    if (!image) return
    if (view.isDestroyed || view.state.doc.nodeAt(s.pos) !== s.node)
      return services.toast('התמונה או החיבור השתנו. סמנו שוב את התמונה.')
    m.ImageView.setAttrs(view, s.pos, { ...image, stretch: 1, cropT: 0, cropR: 0, cropB: 0, cropL: 0 })
  }),
  { icon: pictureIcon('replace'), short: 'החלפת תמונה', desc: 'תמונה אחרת באותו רוחב, מקום ומראה' }
)
def(
  'image_compress',
  'דחיסת תמונות…',
  GROUP,
  () => import('../ui/pictures/compressdlg.js').then(m => m.compressDialog()),
  { icon: pictureIcon('compress'), short: 'דחיסה', desc: 'הקטנת הקובץ לפי הרזולוציה הדרושה, לתמונה אחת או לכל החיבור' }
)
def(
  'image_save',
  'שמירת התמונה כקובץ…',
  GROUP,
  withImage((m, s) =>
    import('../ui/pictures/files.js').then(async f => {
      if (!(await f.savePicture(s.node.attrs))) services.toast('התמונה הזו אינה שמורה בחיבור, ולכן אי אפשר לשמור אותה.')
    })
  ),
  { icon: pictureIcon('save'), short: 'שמירה כתמונה' }
)
