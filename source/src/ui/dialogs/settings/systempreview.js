// דוגמה מקומית להגדרות מערכת, ללא גישה למנוע העימוד או שינוי המסמך.
import { el, formatNumber } from '../../../util.js'
import { markPlacement } from '../../../doc/docstyles.js'
import { ruleStyle } from '../../../doc/notelook.js'
import { noteColsOf } from '../../../doc/model.js'
import { cssFont } from '../../../doc/schema.js'
import { keyName } from '../../../editor/notes.js'

export function systemPreview(meta, s) {
  const paper = el('div', { class: 'sys-sample-paper', dir: 'rtl' })
  const warning = el('div', { class: 'sys-key-warning', role: 'status' })
  const node = el(
    'div',
    { class: 'sys-sample' },
    el('div', { class: 'sys-sample-head' }, el('strong', {}, 'תצוגת המערכת'), el('small', {}, 'המחשה בלבד')),
    paper,
    warning
  )
  function update() {
    const mark = formatNumber(s.markFmt, 1, s.prefix || '', s.suffix || '')
    const label = formatNumber(s.labelFmt || s.markFmt, 1, s.prefix || '', s.suffix || '')
    const markNode = el('span', { class: 'sys-sample-mark' }, mark)
    const placement = markPlacement(s)
    Object.assign(markNode.style, {
      fontFamily: cssFont(s.markFont),
      fontWeight: String(placement.weight),
      fontSize: (s.markSize || 0.75) + 'em',
      verticalAlign: placement.va,
      color: s.markColor === 'system' ? s.color : 'inherit'
    })
    const gap = !mark ? '' : s.markGap === 'attached' ? '' : s.markGap === 'space' ? ' ' : '\u2009'
    const body =
      s.markSide === 'before'
        ? el('div', { class: 'sys-sample-body' }, 'כך ייראה ', markNode, gap, 'הציון בגוף הטקסט.')
        : el('div', { class: 'sys-sample-body' }, 'כך ייראה הציון', gap, markNode, ' בגוף הטקסט.')
    const style = ruleStyle(meta, s.id)
    const separator = el('div', { class: 'sys-sample-divider', 'data-rule': style })
    const ornament = { torah: '◆', orn: '❦', stars: '✻ ✻ ✻', dots: '· · ·' }[style]
    const text = s.sepLabel === 'name' ? s.name : s.sepLabel || ornament || ''
    if (text) separator.append(el('span', {}, text))
    Object.assign(separator.style, {
      width: (s.ruleWidth || (style === 'full' || style === 'thickthin' ? 100 : 58)) + '%',
      color: s.ruleColor || '#7c807b',
      marginBottom: Math.min(18, s.ruleSpace ?? 4) + 'pt'
    })
    separator.style.setProperty('--rule-size', (s.ruleThickness || 0.75) + 'pt')
    separator.hidden = style === 'none'
    const cols = ['end', 'side'].includes(s.role) ? 1 : noteColsOf(meta, s)
    const note = el(
      'div',
      {
        class: 'sys-sample-note',
        style: {
          columnCount: String(cols || 1),
          textAlignLast: s.lastCenter ? 'center' : 'auto',
          paddingInlineStart: s.smartIndent ? '1.2em' : '0',
          textIndent: s.smartIndent ? '-1.2em' : '0'
        }
      },
      el('b', {}, label + (label ? ' ' : '')),
      'דוגמה לביאור המרחיב את הנאמר בגוף הטקסט, ומציג כיצד נראה הסימון בתחילת הביאור.'
    )
    paper.replaceChildren(body, separator, note)
    const dup = s.key ? meta.systems.filter(x => x.id !== s.id && x.key === s.key).map(x => x.name || x.id) : []
    warning.textContent = dup.length ? 'הקיצור ' + keyName(s.key) + ' משויך גם ל־' + dup.join(', ') : ''
    warning.hidden = !dup.length
  }
  update()
  return { node, update }
}
