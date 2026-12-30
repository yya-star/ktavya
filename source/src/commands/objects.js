// ציורים שנשארים ניתנים לעריכה: צורות, תיבת טקסט, תרשים וכתב מעוצב (objects/model.js). בחיבור הם צמתי תמונה.
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { def } from './registry.js'
import { withImage } from './insert.js'
import { pictureIcon } from '../ui/pictures/icons.js'

const GROUP = 'הוספה'
const create = kind => () => import('../ui/objects/open.js').then(m => m.createObject(kind))

def('shape_insert', 'צורה…', GROUP, create('shape'), {
  icon: pictureIcon('shapes'),
  short: 'צורות',
  desc: 'קו, חץ, מלבן, אליפסה, כוכב ועוד, עם טקסט בפנים'
})
def('text_box', 'תיבת טקסט…', GROUP, create('text'), {
  icon: pictureIcon('textBox'),
  short: 'תיבת טקסט',
  desc: 'טקסט במסגרת, באמצע השורה או לצד הטקסט'
})
def('word_art', 'כתב מעוצב…', GROUP, create('art'), {
  icon: pictureIcon('wordArt'),
  short: 'כתב מעוצב',
  desc: 'כותרת גדולה עם קו מתאר, צל, קשת או גל'
})
def('chart_insert', 'תרשים…', GROUP, create('chart'), {
  icon: pictureIcon('chart'),
  short: 'תרשים',
  desc: 'תרשים עמודות, קווים או עוגה מטבלה קטנה'
})
def(
  'object_edit',
  'עריכת הצורה…',
  'תמונה',
  withImage((m, s) => {
    if (!s.node.attrs.shape) return services.toast('זו תמונה ולא צורה. לשינוי שלה: "מאפייני תמונה".')
    return import('../ui/objects/open.js').then(o => o.editObject(docState.view, s.pos))
  }),
  { icon: pictureIcon('shapes'), short: 'עריכת הצורה', desc: 'שינוי הצורה, הטקסט או הנתונים של ציור שנעשה ברושם' }
)
