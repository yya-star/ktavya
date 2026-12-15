// כרטיס עריכת סגנון עם דוגמה חיה
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { fontSelect } from '../../doc/fonts.js'
import { cssFont } from '../../doc/schema.js'
import { dialog } from '../dom.js'
import { START_ON } from '../../doc/pagerules.js'
import { specialIndentCtl } from '../dialogs/paragraph.js'

export function editStyleCard(entry) {
  const st = entry.st
  const font = fontSelect({ current: st.font })
  const size = el('input', { type: 'number', min: 5, max: 144, step: 0.5, value: st.size || 12, required: true })
  const align = el(
    'select',
    {},
    ...Object.entries({ right: 'לימין', center: 'למרכז', left: 'לשמאל', justify: 'לשני הצדדים' }).map(([k, v]) =>
      el('option', { value: k, selected: k === st.align }, v)
    )
  )
  const sample = el(
    'div',
    { class: 'style-specimen', dir: 'rtl' },
    docState.view.state.selection.$from.parent.textContent.slice(0, 160) ||
      'כך תיראה הפסקה בגופן ובגודל שנבחרו. אפשר לבדוק גם ניקוד, למשל שָׁלוֹם, ומספרים 123.'
  )
  const para = entry.kind === 'para'
  // "גוף הביאורים": הגופן, הגודל והריווח של כל מערכות הביאורים; ההזחה והשורה האחרונה – לכל מערכת בנפרד
  const noteBody = para && entry.id === 'note'
  const number = (value, max) =>
    el('input', { type: 'number', min: 0, max, step: 'any', value: value || 0, required: true })
  const before = number(st.spaceBefore, 144),
    after = number(st.spaceAfter, 144),
    leading = number(st.lh || 1.4, 5)
  leading.min = 0.8
  const next = el('p', { class: 'next-sample' }, 'השורה הבאה ממחישה את הרווח בין הפסקאות.')
  const preview = el('div', { class: 'style-preview-box' }, sample, para ? next : null)
  const changed = () => {
    Object.assign(sample.style, {
      fontFamily: cssFont(font.value),
      fontSize: size.value + 'pt',
      textAlign: align.value,
      lineHeight: para ? String(leading.value) : '1.35',
      marginTop: (para ? +before.value : 0) + 'pt',
      marginBottom: (para ? +after.value : 0) + 'pt',
      textAlignLast: para && lastCenter.checked ? 'center' : 'auto'
    })
  }
  let count = 0,
    overrides = 0
  const matched = entry.kind === 'heading' ? 'heading' : 'paragraph'
  docState.view.state.doc.descendants(node => {
    if (node.type.name !== matched) return
    const id =
      matched === 'heading' ? 'h' + node.attrs.level : node.attrs.style || docState.meta.settings.defaultStyle || 'body'
    if (id !== entry.id) return
    count++
    if (
      ['font', 'size', 'align', 'lineHeight', 'lineExact', 'spaceBefore', 'spaceAfter'].some(k => node.attrs[k] != null)
    )
      overrides++
  })
  const impact = el(
    'p',
    { class: 'style-impact' },
    noteBody
      ? 'הגופן והגודל של כל הביאורים בדפי הכתיבה ובפריסת הדפסה. בעימוד התורני הגופן נקבע לכל מדור.'
      : 'הסגנון משמש ' + count + ' פסקאות או כותרות. ב־' + overrides + ' מהן יש הגדרת פסקה מקומית.'
  )
  const form = el(
    'div',
    { class: 'page-setup' },
    el('label', {}, 'גופן', font),
    el('label', {}, 'גודל בנקודות', size),
    el('label', {}, 'יישור', align)
  )
  // בלי רווח בין פסקאות באותו סגנון (Word: contextualSpacing; במצב Word הסגנון שיובא שומר אותו ב־ctx)
  const ctx = el('input', { type: 'checkbox', checked: st.ctxSpace || st.ctx ? true : null })
  // הזחה מיוחדת (כולל הזחת שורה שנייה עד המילה השנייה) ושורה אחרונה במרכז – של הסגנון כולו
  const indent = { firstIndent: st.firstIndent ?? null, indent2: !!st.indent2 }
  const indentCtl = specialIndentCtl(
    indent,
    ch => {
      indent.firstIndent = ch.firstIndent ?? null
      indent.indent2 = !!ch.indent2
      changed()
    },
    false
  )
  const lastCenter = el('input', { type: 'checkbox', checked: st.lastCenter ? true : null })
  // דיבור המתחיל לכל הפסקאות בסגנון (פסקה יכולה לשנות). העיצוב – לפי סגנון התו "מילה פותחת",
  // ומה שנבחר כאן (הדגשה, גופן, גודל) גובר עליו בסגנון הזה בלבד (st.leadFmt; editor/plugins.js leadLook)
  const leadNow = st.leadEnd ? 'until' : String(st.lead || '')
  const leadOpts = [
    ['', 'בלי'],
    ...[1, 2, 3, 4, 5, 6].map(k => [String(k), k === 1 ? 'מילה אחת' : k + ' מילים']),
    ['until', 'עד נקודה או נקודתיים']
  ]
  const lead = el(
    'select',
    { 'aria-label': 'דיבור המתחיל' },
    ...leadOpts.map(([k, v]) => el('option', { value: k, selected: k === leadNow ? true : null }, v))
  )
  const LF = st.leadFmt || {}
  const leadBold = el(
    'select',
    { 'aria-label': 'הדגשת הדיבור המתחיל' },
    ...[
      ['', 'כמו "מילה פותחת"'],
      ['1', 'מודגש'],
      ['0', 'לא מודגש']
    ].map(([k, v]) =>
      el('option', { value: k, selected: (LF.bold == null ? '' : LF.bold ? '1' : '0') === k ? true : null }, v)
    )
  )
  const leadFont = fontSelect({
    current: LF.font || '',
    empty: 'כמו "מילה פותחת"',
    attrs: { 'aria-label': 'גופן הדיבור המתחיל' }
  })
  const leadSize = el('input', {
    type: 'number',
    min: 0,
    max: 300,
    step: 5,
    value: LF.scale ? Math.round(LF.scale * 100) : '',
    placeholder: 'כרגיל',
    'aria-label': 'גודל הדיבור המתחיל (%)'
  })
  const leadLook = el(
    'div',
    { class: 'lead-look', style: { display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' } },
    leadBold,
    leadFont,
    leadSize,
    '%'
  )
  const leadLookOn = () => (leadLook.hidden = !lead.value)
  lead.addEventListener('change', leadLookOn)
  leadLookOn()
  if (para && !noteBody)
    form.append(
      el('label', {}, 'הזחה מיוחדת', indentCtl),
      el('label', { title: 'כמה מילים בראש כל פסקה בסגנון מקבלות את עיצוב הדיבור המתחיל' }, 'דיבור המתחיל', lead),
      el(
        'label',
        { title: 'הדגשה, גופן וגודל של הדיבור המתחיל בסגנון הזה. ריק – לפי סגנון התו "מילה פותחת"' },
        'עיצוב הדיבור המתחיל',
        leadLook
      ),
      el(
        'label',
        { style: { flexDirection: 'row', gap: '6px', alignItems: 'center' } },
        lastCenter,
        'שורה אחרונה במרכז'
      )
    )
  if (para)
    form.append(
      el('label', {}, 'ריווח שורות (מכפיל)', leading),
      el('label', {}, 'רווח לפני (נק׳)', before),
      el('label', {}, 'רווח אחרי (נק׳)', after),
      el(
        'label',
        { style: { flexDirection: 'row', gap: '6px', alignItems: 'center' } },
        ctx,
        'בלי רווח בין פסקאות בסגנון הזה'
      )
    )
  // טורים לסגנון – כל רצף פסקאות בסגנון הזה נכנס לטורים (בתבנית "רגיל"; ב־Word – מקטע רציף לפני ואחרי)
  // גם לכותרות – "ברוחב מלא" = הכותרת מעל הטורים (והטורים שלפניה מתאזנים), עד 6 טורים
  const colOpts = [
    ['', para ? 'כמו המקטע' : 'בתוך הטור'],
    ['1', para ? 'טור אחד' : 'ברוחב מלא, מעל הטורים'],
    ['2', 'שני טורים'],
    ['3', 'שלושה טורים'],
    ['4', 'ארבעה טורים'],
    ['5', 'חמישה טורים'],
    ['6', 'שישה טורים']
  ]
  const cols = el(
    'select',
    { 'aria-label': 'טורים' },
    ...colOpts.map(([k, v]) => el('option', { value: k, selected: String(st.cols || '') === k ? true : null }, v))
  )
  if (!docState.meta.word && !noteBody)
    form.append(
      el(
        'label',
        {
          title: para
            ? 'כל רצף פסקאות בסגנון הזה יסודר בטורים (בתבנית "רגיל")'
            : 'כותרת בחיבור בטורים: ברוחב מלא מעל הטורים, או בתוך הטור (בתבנית "רגיל")'
        },
        para ? 'טורים' : 'בחיבור בטורים',
        cols
      )
    )
  // כללי עימוד לכותרת (doc/pagerules.js): איפה מתחילה, וכמה שורות לפחות אחריה באותו עמוד
  const startOn = el(
    'select',
    { 'aria-label': 'הכותרת מתחילה' },
    ...START_ON.map(([k, v]) => el('option', { value: k, selected: (st.startOn || '') === k ? true : null }, v))
  )
  const keepLines = el('input', {
    type: 'number',
    min: 0,
    max: 10,
    step: 1,
    value: st.keepLines || 0,
    'aria-label': 'לפחות שורות אחרי הכותרת'
  })
  if (!para && !docState.meta.word)
    form.append(
      el(
        'label',
        { title: '"פתיחת פרק" הכללית נמצאת בהגדרות › עימוד ספר. כאן – לרמת הכותרת הזו בלבד, וגוברת עליה' },
        'הכותרת מתחילה',
        startOn
      ),
      el(
        'label',
        {
          title:
            'כמה שורות לפחות מהפסקה שאחרי הכותרת צריכות להיות באותו עמוד; אחרת הכותרת עוברת לעמוד הבא. 0 – הכלל הרגיל (כותרת לא אחרונה בעמוד)'
        },
        'לפחות שורות אחריה',
        keepLines
      )
    )
  if (!docState.meta.word) {
    const sources = docState.tabs.filter(t => t !== docState.tab && !t.meta.word && !t.meta.leaflet)
    const select = el(
      'select',
      { 'aria-label': 'טעינת עיצוב מחיבור פתוח' },
      el('option', { value: '' }, 'בחירת חיבור וסגנון')
    )
    const options = []
    for (const tab of sources) {
      const styles = para ? tab.meta.styles.para : tab.meta.styles.heading
      for (const [id, source] of Object.entries(styles)) {
        select.append(
          el('option', { value: String(options.length) }, tab.meta.title + ' · ' + (source.name || 'כותרת ' + id))
        )
        options.push(source)
      }
    }
    if (options.length) form.append(el('label', {}, 'טעינת עיצוב מחיבור פתוח', select))
    select.onchange = () => {
      if (select.value === '') return
      const source = options[Number(select.value)]
      if (source.font && ![...font.options].some(o => o.value === source.font))
        font.append(el('option', { value: source.font }, source.font))
      font.value = source.font || ''
      size.value = source.size || 12
      align.value = source.align || 'right'
      if (para) {
        leading.value = source.lh || 1.4
        before.value = source.spaceBefore || 0
        after.value = source.spaceAfter || 0
      }
      changed()
    }
  }
  form.oninput = form.onchange = changed
  changed()
  dialog({
    title: 'עריכת הסגנון · ' + entry.name,
    body: el('div', {}, impact, form, preview),
    buttons: [
      {
        label: 'עדכון הסגנון בחיבור',
        cls: 'pri',
        click: () => {
          if (![size, ...(para ? [leading, before, after] : [])].every(x => x.reportValidity())) return false
          Object.assign(st, { font: font.value, size: size.valueAsNumber, align: align.value })
          if (para) {
            if (+leading.value !== (st.lh || 1.4)) {
              st.lh = +leading.value
              delete st.lineExact
            }
            st.spaceBefore = +before.value
            st.spaceAfter = +after.value
            if (ctx.checked) st.ctxSpace = true
            else {
              delete st.ctxSpace
              delete st.ctx
            }
            if (!noteBody) {
              st.indent2 = indent.indent2
              st.firstIndent = indent.indent2 ? 0 : indent.firstIndent || 0
              st.lastCenter = lastCenter.checked
              if (lead.value === 'until') {
                st.lead = 0
                st.leadEnd = '.'
              } else {
                st.lead = +lead.value || 0
                delete st.leadEnd
              }
              const fmt = {}
              if (leadBold.value) fmt.bold = leadBold.value === '1'
              if (leadFont.value) fmt.font = leadFont.value
              if (+leadSize.value > 0 && +leadSize.value !== 100) fmt.scale = +leadSize.value / 100
              if (Object.keys(fmt).length) st.leadFmt = fmt
              else delete st.leadFmt
            }
          }
          if (!docState.meta.word && !noteBody) {
            if (cols.value) st.cols = +cols.value
            else delete st.cols
          }
          if (!para && !docState.meta.word) {
            if (startOn.value) st.startOn = startOn.value
            else delete st.startOn
            const kl = Math.max(0, Math.min(10, Math.round(+keepLines.value || 0)))
            if (kl) st.keepLines = kl
            else delete st.keepLines
          }
          if (docState.meta.word && st.word) st.wordDirty = true
          editorHooks.metaChanged()
        }
      },
      { label: 'ביטול' }
    ]
  })
}
