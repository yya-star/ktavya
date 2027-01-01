// תצוגה לדוגמה בלבד: משתמשת באותם ערכי סגנון, בלי לגעת במסמך או להפעיל מנוע עימוד.
import { el, headingNumber } from '../../util.js'
import { cssFont, schema } from '../../doc/schema.js'
import { leadRange } from '../../editor/plugins.js'
import { hangStart } from '../../doc/hangindent.js'
import { frameCss } from '../../doc/paraframe.js'
import { spacingCss } from '../../doc/spacing.js'
import { headInk, headLookCss } from '../../ornaments/looks.js'

const TEXT =
  'ועיקר הדברים. ככל שהלימוד מסודר והדברים כתובים בלשון בהירה, אפשר לעיין בהם בנחת ולשוב אליהם בעת הצורך. כך מתברר הקשר בין הפרטים ובין הכלל.'
const NOTE =
  'עיין בדברים שנתבארו לעיל. יש להוסיף שגם בפרטים אלו ראוי להבחין בין עיקר הדין ובין אופן השימוש בו, והכל לפי העניין.'

function typography(sample, d) {
  Object.assign(sample.style, {
    fontFamily: cssFont(d.font),
    fontSize: (d.size || 12) + 'pt',
    fontWeight: d.bold ? '700' : '',
    fontStyle: d.italic ? 'italic' : '',
    textDecoration: d.underline ? 'underline' : '',
    color: d.color || '',
    letterSpacing: '',
    wordSpacing: '',
    textAlign: d.align || 'right',
    lineHeight: String(d.lh || 1.4),
    textAlignLast: d.lastCenter ? 'center' : 'auto',
    overflowWrap: 'anywhere'
  })
  sample.style.cssText += ';' + spacingCss(d).join(';')
}
// hang – איפה מתחילות שאר השורות בהזחה תלויה לפי הטקסט
function indent(p, first, second, text, sample, hang = 0) {
  let n = first || 0
  if (second) {
    const ctx = document.createElement('canvas').getContext('2d')
    if (ctx) {
      ctx.font = (sample.style.fontWeight || '400') + ' ' + sample.style.fontSize + ' ' + sample.style.fontFamily
      n = -Math.min(
        hang ? 12 : 8,
        ctx.measureText(hang ? text.slice(0, hang) : text.split(' ')[0] + ' ').width /
          ((parseFloat(sample.style.fontSize) * 4) / 3)
      )
    } else n = -3
  }
  p.style.textIndent = n + 'em'
  p.style.paddingInlineStart = Math.max(0, -n) + 'em'
}
export function renderParagraphPreview(sample, d, extra = {}) {
  typography(sample, d)
  const p = el('div', { class: 'style-preview-text' })
  p.style.cssText = frameCss(d).join(';')
  p.style.marginBlock = (d.spaceBefore || 0) + 'pt ' + (d.spaceAfter || 0) + 'pt'
  if (extra.heading) {
    const num = headingNumber(d, 1, [1])
    p.dataset.headingDeco = extra.headingDeco || 'plain'
    // הגודל בתצוגה מוקטן, והעיטור לפיו
    p.style.cssText += ';' + headLookCss(extra.headingDeco, parseFloat(sample.style.fontSize) || 14, headInk(d))
    p.textContent = [num, 'כותרת לדוגמה'].filter(Boolean).join(' · ')
  } else {
    const text = extra.text || TEXT
    const previewNode = schema.nodes.paragraph.create(null, schema.text(text))
    const range = leadRange(previewNode, +d.lead || 0, d.lead === 'until' ? d.leadEnd || '.' : '')
    indent(p, d.firstIndent, d.indent2, text, sample, Math.max(0, hangStart(text, d.indent2, range?.to || 0)))
    if (range) {
      const own = d.leadFmt || {},
        base = extra.leadBase || {}
      p.append(
        el(
          'span',
          {
            class: 'style-preview-lead',
            style: {
              fontFamily: cssFont(own.font || base.font),
              fontWeight: (own.bold ?? base.bold) ? '700' : '400',
              fontSize: (own.scale || base.scale || 1) + 'em'
            }
          },
          text.slice(0, range.to)
        ),
        text.slice(range.to)
      )
    } else p.textContent = text
  }
  sample.replaceChildren(p)
}
export function renderNotePreview(sample, n, d) {
  typography(sample, { ...n, ...d })
  const p = el('div', { class: 'style-preview-text' }, el('strong', {}, 'א. '), NOTE)
  indent(p, 0, d.smartIndent && +d.cols <= 1, NOTE, sample)
  p.style.columnCount = String(Math.max(1, Math.min(3, +d.cols || 1)))
  p.style.columnGap = '12px'
  sample.replaceChildren(p)
}
