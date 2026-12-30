// @ts-check
// חלון "הוספת כיתוב": תווית, טקסט, מקום וצורת המספר. ההוספה עצמה – commands/captions.js.
import { captionPlace, captionTr, currentCaption, setCaption, usualCaption } from '../../commands/captions.js'
import { docState } from '../../ctx/doc.js'
import { CAPTION_FORMATS, captionLabels, listCaptions } from '../../doc/captions.js'
import { el, MARK_FORMATS } from '../../util.js'
import { dialog } from '../dom.js'
import { stop } from './actionForm.js'
import { chk, row, sel } from './controls.js'

const NEW = '\n' // תווית אי אפשר להתחיל בירידת שורה, ולכן הערך לא מתנגש

export function captionDialog() {
  const place = captionPlace()
  if (!place) return
  const now = currentCaption(place),
    first = place.table ? 'טבלה' : 'איור',
    usual = label => usualCaption(label) || { label, body: '', above: label === 'טבלה', fmt: 'num', chap: false }
  // כיתוב חופשי שכבר כתוב מתחת לתמונה נשאר, והמספר נוסף לפניו
  const st = now ? { ...now } : { ...usual(first), body: (place.kind === 'image' && place.node.attrs.caption) || '' }

  const own = el('input', { type: 'text', maxlength: 40, placeholder: 'למשל: מפה', 'aria-label': 'תווית חדשה' }),
    labels = captionLabels(docState.view.state.doc, docState.meta),
    label = sel([...labels.map(l => [l, l]), [NEW, 'תווית חדשה…']], st.label, v => {
      own.hidden = v !== NEW
      if (v === NEW) own.focus()
      else choose(v)
    })
  own.hidden = true
  own.oninput = () => choose(own.value.trim(), false)
  const body = el('input', { type: 'text', value: st.body, placeholder: 'לא חובה' })
  body.oninput = () => {
    st.body = body.value.trim()
    draw()
  }
  const where = sel(
      [
        ['below', 'מתחת'],
        ['above', 'מעל']
      ],
      st.above ? 'above' : 'below',
      v => {
        st.above = v === 'above'
        draw()
      }
    ),
    format = sel(
      CAPTION_FORMATS.map(([k]) => [k, MARK_FORMATS[k].name]),
      st.fmt,
      v => {
        st.fmt = v
        draw()
      }
    ),
    chapter = chk(
      st.chap,
      v => {
        st.chap = v
        draw()
      },
      'עם מספר הפרק (לפי כותרת 1)'
    ),
    sample = el('output', { class: 'cap-sample' })

  // תווית שכבר יש בחיבור: אותה צורה ואותו מקום
  function choose(name, known = true) {
    st.label = name
    if (known && !now) {
      const { above, fmt, chap } = usual(name)
      Object.assign(st, { above, fmt, chap })
      where.value = above ? 'above' : 'below'
      format.value = fmt
      chapter.querySelector('input').checked = chap
    }
    draw()
  }
  function draw() {
    if (!st.label) return void (sample.textContent = '')
    const tr = captionTr(place, st),
      id = place.kind === 'image' || place.kind === 'caption' ? place.node.attrs.id : tr.selection.$from.parent.attrs.id
    sample.textContent = listCaptions(tr.doc, docState.meta).find(c => c.id === id)?.text || ''
  }
  draw()
  dialog({
    title: now ? 'עריכת כיתוב' : 'הוספת כיתוב',
    size: 'small ref-dialog cap-dialog',
    focus: place.kind === 'caption' ? label : body,
    body: el(
      'div',
      { class: 'frm' },
      ...row('תצוגה', sample),
      ...row('תווית', el('span', { class: 'cap-label' }, label, own)),
      ...(place.kind === 'caption' ? [] : row('טקסט', body)),
      ...row('מיקום', where),
      ...row('מספור', format),
      ...row('', chapter),
      el(
        'div',
        { class: 'hint', style: { gridColumn: '1 / -1' } },
        'המספרים מתעדכנים לבד כשמוסיפים, מוחקים או מעבירים. צורת המספור היא של כל הכיתובים באותה תווית.'
      )
    ),
    buttons: [
      {
        label: now ? 'עדכון' : 'הוספה',
        cls: 'pri',
        click: () => (st.label ? setCaption(place, st) : stop('כתבו תווית.'))
      },
      { label: 'ביטול' }
    ]
  })
}
