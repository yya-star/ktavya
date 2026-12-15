// סגנונות הביאורים בחלונית הסגנונות: "גוף הביאורים" (גופן וגודל לכל המערכות) ושורה לכל מערכת ביאורים.
// הערכים נשמרים במערכת עצמה (אותם שדות כמו בהגדרות › מערכות הערות), כך שיש להם מקום אחד בלבד.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { cssFont } from '../../doc/schema.js'
import { dialog } from '../dom.js'

const check = (on, text) => {
  const box = el('input', { type: 'checkbox', checked: on ? true : null })
  return [box, el('label', { style: { flexDirection: 'row', gap: '6px', alignItems: 'center' } }, box, text)]
}

export function describeSystem(sys) {
  const parts = []
  if (sys.smartIndent) parts.push('הזחת שורה שנייה')
  if (sys.lastCenter) parts.push('שורה אחרונה במרכז')
  return parts.join(', ')
}

export function editSystemStyle(sys) {
  const N = docState.meta.styles.para.note || docState.meta.styles.para.body || {}
  const [indent, indentRow] = check(sys.smartIndent, 'הזחת שורה שנייה (עד המילה השנייה)')
  const [last, lastRow] = check(sys.lastCenter, 'שורה אחרונה במרכז')
  const sample = el(
    'div',
    { class: 'style-specimen', dir: 'rtl' },
    'כך ייראה ביאור במערכת הזאת: שורה ראשונה ארוכה מספיק כדי לרדת לשורה שנייה, ואחריה עוד כמה מילים לסיום.'
  )
  const paint = () =>
    Object.assign(sample.style, {
      fontFamily: cssFont(N.font),
      fontSize: (N.size || 11) + 'pt',
      lineHeight: '1.4',
      textAlign: 'justify',
      textAlignLast: last.checked ? 'center' : 'auto',
      textIndent: '0'
    })
  const form = el('div', { class: 'page-setup' }, indentRow, lastRow)
  form.onchange = paint
  paint()
  dialog({
    title: 'סגנון הביאור · ' + (sys.name || sys.id),
    body: el(
      'div',
      {},
      el(
        'p',
        { class: 'style-impact' },
        'חל על כל ביאור במערכת הזאת. הגופן והגודל – ב"גוף הביאורים"; בעימוד התורני – לפי המדור.'
      ),
      form,
      el('div', { class: 'style-preview-box' }, sample)
    ),
    buttons: [
      {
        label: 'עדכון',
        cls: 'pri',
        click: () => {
          sys.smartIndent = indent.checked
          sys.lastCenter = last.checked
          editorHooks.metaChanged()
        }
      },
      { label: 'כל ההגדרות של המערכת', click: () => services.ui.settings('systems') },
      { label: 'ביטול' }
    ]
  })
}
