// Context changes never write to the document. The panel delegates edits to
// the same commands and selection guards used by the ribbon.
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { commands, runCommand } from '../../commands.js'
import { isPicture } from '../../doc/inlinepicture.js'
import { wordCommandLimit } from '../../commands/availability.js'
import { tableHeaderCount } from '../../doc/tableheaders.js'
import { measureGroup, refreshMeasures } from './ribbon/paragraph.js'
import { formatOrigin } from './formatorigin.js'

function action(id, label, active) {
  const cmd = commands.get(id)
  if (!cmd) return null
  const reason = wordCommandLimit(id, docState)
  return el(
    'button',
    {
      type: 'button',
      'data-property': id,
      disabled: !!reason,
      title: reason || cmd.desc || cmd.name,
      'aria-pressed': active === undefined ? null : String(active),
      onmousedown: e => e.preventDefault(),
      onclick: () => runCommand(id)
    },
    label || cmd.name
  )
}
function section(title, ...controls) {
  return el('section', {}, el('h4', {}, title), el('div', { class: 'vp-buttons' }, controls))
}
function heading(label, detail) {
  return el('header', {}, el('strong', {}, label), el('span', {}, detail))
}
function tableDetails(node, pos, depth) {
  const columns = node.firstChild.content.content.reduce((sum, cell) => sum + cell.attrs.colspan, 0)
  const rows = node.childCount,
    heads = tableHeaderCount(node)
  const here = pos.index(depth) + 1
  return [
    heading('טבלה', rows + ' שורות · ' + columns + ' עמודות'),
    section(
      'שורה ' + here + ' מתוך ' + rows,
      action('table_row_before', 'שורה מעל'),
      action('table_row', 'שורה מתחת'),
      action('table_col_before', 'עמודה מימין'),
      action('table_col', 'עמודה משמאל')
    ),
    section(
      heads ? 'שורות כותרת חוזרות · ' + heads : 'כותרות חוזרות',
      action('table_header', heads ? 'ביטול הכותרות' : 'שורה ראשונה', !!heads),
      action('table_header_through', 'עד שורה ' + here)
    ),
    section('תאים', action('table_fill'), action('table_merge', 'מיזוג'), action('table_split', 'פיצול')),
    section('מידות', action('table_props', 'מאפייני טבלה'))
  ]
}
function imageDetails(node) {
  const a = node.attrs,
    width = a.width ? 'רוחב ' + a.width + '%' : a.w ? 'רוחב ' + Math.round(a.w) / 10 + ' ס״מ' : 'גודל מקורי'
  const items = [heading('תמונה', width)]
  if (/^data:image\/(?:png|gif|jpeg|webp);base64,/i.test(a.src))
    items.push(el('img', { src: a.src, alt: a.caption || 'תצוגה מקדימה' }))
  items.push(
    section(
      'תמונה וכיתוב',
      action('image_props', 'גודל ומיקום'),
      action('image_crop', 'חיתוך'),
      action('image_caption', 'כיתוב'),
      action('image_wrap', 'גלישת טקסט')
    ),
    section(
      'עיגון',
      action('image_anchor_para', 'בפסקה', (a.anchor || 'para') === 'para'),
      action('image_anchor_top', 'ראש העמוד', a.anchor === 'top'),
      action('image_anchor_bottom', 'תחתית העמוד', a.anchor === 'bottom')
    )
  )
  return items
}
function paragraphDetails(node, selection, marks) {
  const { meta } = docState,
    a = node.attrs,
    headingNode = node.type.name === 'heading'
  const style =
    (headingNode ? meta.styles.heading[a.level] : meta.styles.para[a.style || meta.settings.defaultStyle || 'body']) ||
    {}
  const mark = k => marks.find(m => m.type.name === k)
  const size = mark('size')?.attrs.pt || a.size || style.size || 13
  const font = mark('font')?.attrs.family || a.font || style.font || ''
  const align = a.align || style.align || 'justify'
  let sample = ''
  node.forEach(child => {
    if (sample.length < 160)
      sample += child.isText ? child.text.slice(0, 160 - sample.length) : child.type.name === 'note' ? '⁕' : ' '
  })
  sample = sample.trim() || 'דוגמה לעיצוב הטקסט'
  const display = el(
    'div',
    {
      class: 'vp-preview',
      dir: a.dir || 'rtl',
      style: {
        fontFamily: font,
        fontSize: Math.min(24, Math.max(10, Number(size))) + 'pt',
        fontWeight: mark('bold') || style.bold ? '700' : '400',
        fontStyle: mark('italic') || style.italic ? 'italic' : 'normal',
        color: mark('color')?.attrs.color || style.color || '',
        textDecoration: [mark('underline') ? 'underline' : '', mark('strike') ? 'line-through' : '']
          .filter(Boolean)
          .join(' '),
        textAlign: align === 'both' ? 'justify' : align,
        backgroundColor: a.shade || style.shade || ''
      }
    },
    sample
  )
  const multi = !selection.$from.sameParent(selection.$to)
  const measures = measureGroup()
  return [
    heading(
      multi ? 'בחירת פסקאות' : headingNode ? 'כותרת ' + a.level : 'פסקה',
      multi ? 'קו מפריד מציין ערכים שונים' : style.name || 'עיצוב מקומי'
    ),
    el(
      'div',
      { class: 'vp-sample' },
      display,
      el('small', {}, [multi ? 'תחילת הבחירה' : '', font, size + ' נק׳'].filter(Boolean).join(' · '))
    ),
    ...formatOrigin(docState.view),
    section('עיצוב', action('font_dialog', 'גופן'), action('styles_pane', 'סגנונות'), action('para_dialog', 'פסקה')),
    section(
      'יישור',
      ...['right', 'center', 'left', 'justify'].map((k, i) =>
        action(
          'align_' + k,
          ['ימין', 'מרכז', 'שמאל', 'יישור לשני הצדדים'][i],
          multi ? undefined : align === k || (k === 'justify' && align === 'both')
        )
      )
    ),
    measures,
    section('כניסות ומרווחים', action('para_measure_reset', 'איפוס לפי הסגנון')),
    section(
      'טורים לפסקה',
      action('cols_1', 'אחד', a.cols === 1),
      action('cols_2', 'שניים', a.cols === 2),
      action('cols_3', 'שלושה', a.cols === 3),
      action('columns_dialog', 'אפשרויות')
    )
  ]
}
export function showProperties(body) {
  const view = docState.view
  if (!view || !docState.meta) return
  const selection = view.state.selection,
    f = selection.$from
  let items, kind
  if (docState.activeInner) {
    kind = 'note'
    items = [
      heading('עריכת ביאור', 'פעולות בתוך הביאור'),
      ...formatOrigin(docState.activeView()),
      section('ניווט', action('back_to_anchor', 'חזרה לציון'), action('note_nested', 'ביאור פנימי'))
    ]
  } else if (isPicture(selection.node)) {
    kind = 'image'
    items = imageDetails(selection.node)
  } else {
    for (let d = f.depth; d > 0; d--)
      if (f.node(d).type.name === 'table') {
        kind = 'table'
        items = tableDetails(f.node(d), f, d)
        break
      }
    if (!items && f.parent.isTextblock) {
      kind = 'paragraph'
      items = paragraphDetails(f.parent, selection, selection.empty ? view.state.storedMarks || f.marks() : f.marks())
    }
  }
  const top = body.firstElementChild?.dataset.kind === kind ? body.scrollTop : 0
  const box = el(
    'div',
    { class: 'vp-properties', 'data-kind': kind || 'other' },
    items || [heading('מאפיינים', 'בחרו טקסט, תמונה או תא בטבלה')]
  )
  body.replaceChildren(box)
  if (kind === 'paragraph') refreshMeasures(box.querySelector('.om-measures'))
  body.scrollTop = top
}
