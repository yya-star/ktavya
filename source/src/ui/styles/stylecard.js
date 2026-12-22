// חלון עריכת סגנון (פסקה, כותרת, גוף הביאורים): אותן לשוניות ואותם שמות כמו בחלון "הגדרות פסקה" –
// גופן · פסקה · דיבור המתחיל · עימוד. מה שלא שייך לסוג הסגנון לא מוצג; התצוגה המקדימה קבועה בצד.
import { el, HEADING_FORMATS } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { HEADING_DECOS } from '../../doc/model.js'
import { renderParagraphPreview } from './stylepreview.js'
import { dialog } from '../dom.js'
import { START_ON } from '../../doc/pagerules.js'
import { specialIndentCtl } from '../dialogs/paragraph.js'
import { chk, num, row, sel, txt } from '../dialogs/controls.js'
import { innerTabs } from '../dialogs/innertabs.js'
import { leadCountSel, leadLookCtl, ALIGN_OPTS, styleColOpts } from './styleparts.js'

export function createStyleEditor(entry, { manager = false } = {}) {
  const st = entry.st
  const para = entry.kind === 'para'
  // "גוף הביאורים": הגופן, הגודל והריווח של כל מערכות הביאורים; ההזחה והשורה האחרונה – לכל מערכת בנפרד
  const noteBody = para && entry.id === 'note'
  const word = !!docState.meta.word
  // טיוטה: השדות נכתבים לסגנון רק ב"עדכון"
  const d = {
    font: st.font || '',
    size: st.size || 12,
    align: st.align || 'right',
    lh: st.lh || 1.4,
    spaceBefore: st.spaceBefore || 0,
    spaceAfter: st.spaceAfter || 0,
    ctxSpace: !!(st.ctxSpace || st.ctx),
    firstIndent: st.firstIndent ?? null,
    indent2: !!st.indent2,
    lastCenter: !!st.lastCenter,
    lead: st.leadEnd ? 'until' : String(st.lead || ''),
    leadFmt: { ...(st.leadFmt || {}) },
    cols: st.cols ? String(st.cols) : '',
    startOn: st.startOn || '',
    keepLines: st.keepLines || 0,
    name: st.name || entry.name,
    next: st.next || entry.id,
    deco: st.deco || 'plain',
    num: st.num || 'none'
  }

  const sample = el('div', { class: 'style-specimen', dir: 'rtl' })
  const documentSample = docState.view.state.selection.$from.parent.textContent.slice(0, 160).trim()
  let useDocumentSample = !manager && !!documentSample
  const previewChoice =
    para && documentSample
      ? chk(
          useDocumentSample,
          v => {
            useDocumentSample = v
            paint()
          },
          'טקסט מהפסקה הנוכחית'
        )
      : null
  if (previewChoice) {
    previewChoice.classList.add('style-preview-choice')
    previewChoice.addEventListener('input', e => e.stopPropagation())
    previewChoice.addEventListener('change', e => e.stopPropagation())
  }
  const next = el('p', { class: 'next-sample' }, 'הפסקה הבאה ממחישה את הרווח בין הפסקאות.')
  const paint = () =>
    renderParagraphPreview(sample, d, {
      heading: !para,
      text: useDocumentSample ? documentSample : '',
      leadBase: docState.meta.styles.chars?.lead,
      bold: !!st.bold,
      italic: !!st.italic,
      color: st.color,
      headingNumber: !para ? d.num : '',
      headingDeco: !para ? d.deco : ''
    })
  const set = (k, fix) => v => {
    d[k] = fix ? fix(v) : v
    paint()
  }

  // כמה פסקאות משתמשות בסגנון, ובכמה מהן יש הגדרה מקומית שגוברת עליו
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
      [
        'font',
        'size',
        'align',
        'lineHeight',
        'lineExact',
        'spaceBefore',
        'spaceAfter',
        'cols',
        'lastCenter',
        'indent2'
      ].some(k => node.attrs[k] != null)
    )
      overrides++
  })
  const impact = el(
    'p',
    { class: 'style-impact' },
    noteBody
      ? 'הגופן, הגודל והריווח של כל הביאורים בדפי הכתיבה ובפריסת הדפסה (בעימוד התורני הגופן נקבע לכל מדור). הזחה, שורה אחרונה וטורים – בסגנון של כל מערכת ביאורים.'
      : 'הסגנון משמש ' + count + ' פסקאות או כותרות. ב־' + overrides + ' מהן יש הגדרת פסקה מקומית.'
  )

  // ---- גופן ----
  const size = num(
    d.size,
    set('size', v => v || 12),
    0.5,
    5,
    144
  )
  size.required = true
  const fontSel = sel('font-req', d.font, set('font'))
  const fontTab = [...row('גופן', fontSel), ...row('גודל (נק׳)', size)]
  // השדות שטעינה מחיבור פתוח ממלאת
  const fields = { font: fontSel, size }
  const sources = word ? [] : docState.tabs.filter(t => t !== docState.tab && !t.meta.word && !t.meta.leaflet)
  const options = []
  for (const tab of sources)
    for (const [id, source] of Object.entries(para ? tab.meta.styles.para : tab.meta.styles.heading))
      options.push([String(options.length), tab.meta.title + ' · ' + (source.name || 'כותרת ' + id), source])
  // טעינה מחיבור פתוח: ממלאת את השדות; נכתב לסגנון רק ב"עדכון"
  if (options.length) {
    const from = sel([['', 'בחירת חיבור וסגנון'], ...options.map(([k, n]) => [k, n])], '', k => {
      if (k === '') return
      const s = options[+k][2]
      if (s.font && ![...fontSel.options].some(o => o.value === s.font))
        fontSel.append(el('option', { value: s.font }, s.font))
      Object.assign(d, { font: s.font || '', size: s.size || 12, align: s.align || 'right' })
      if (para) Object.assign(d, { lh: s.lh || 1.4, spaceBefore: s.spaceBefore || 0, spaceAfter: s.spaceAfter || 0 })
      for (const [k, f] of Object.entries(fields)) f.value = String(d[k])
      paint()
    })
    from.setAttribute('aria-label', 'טעינת עיצוב מחיבור פתוח')
    fontTab.push(...row('טעינת עיצוב מחיבור פתוח', from))
  }

  // ---- פסקה ----
  fields.align = sel(ALIGN_OPTS, d.align, set('align'))
  const paraTab = [...row('יישור', fields.align)]
  if (para && !noteBody)
    paraTab.push(
      ...row('שורה אחרונה במרכז', chk(d.lastCenter, set('lastCenter'))),
      ...row(
        'הזחה מיוחדת',
        specialIndentCtl(
          { firstIndent: d.firstIndent, indent2: d.indent2 },
          ch => {
            d.firstIndent = ch.firstIndent ?? null
            d.indent2 = !!ch.indent2
            paint()
          },
          false
        )
      )
    )
  if (para) {
    const before = num(
        d.spaceBefore,
        set('spaceBefore', v => v || 0),
        0.5,
        0,
        144
      ),
      after = num(
        d.spaceAfter,
        set('spaceAfter', v => v || 0),
        0.5,
        0,
        144
      )
    const lh = num(
      d.lh,
      set('lh', v => v || 1.4),
      0.05,
      0.8,
      5
    )
    Object.assign(fields, { spaceBefore: before, spaceAfter: after, lh })
    paraTab.push(
      el('h4', { class: 'frm-sec' }, 'ריווח'),
      ...row(
        'רווח לפני / אחרי (נק׳)',
        el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } }, before, after)
      ),
      ...row('ריווח שורות (מכפיל)', lh),
      ...row('בין פסקאות באותו סגנון', chk(d.ctxSpace, set('ctxSpace'), 'בלי רווח לפני ואחרי'))
    )
    before.setAttribute('aria-label', 'רווח לפני (נק׳)')
    after.setAttribute('aria-label', 'רווח אחרי (נק׳)')
  }

  // ---- דיבור המתחיל ----
  const look = leadLookCtl(d.leadFmt, fmt => {
    d.leadFmt = fmt
    paint()
  })
  const leadTab = [
    ...row(
      'כמה מילים מודגשות',
      leadCountSel(d.lead, v => {
        d.lead = v
        look.forEach(x => (x.hidden = !v))
        paint()
      })
    ),
    ...look
  ]
  look.forEach(x => (x.hidden = !d.lead))

  // ---- עימוד ----
  const pageTab = []
  if (!word && !noteBody) {
    const cols = sel(styleColOpts(para), d.cols, set('cols'))
    cols.setAttribute('aria-label', 'טורים')
    pageTab.push(...row(para ? 'טורים' : 'בחיבור בטורים', cols))
  }
  if (!para && !word) {
    // כללי עימוד לכותרת (doc/pagerules.js): איפה מתחילה, וכמה שורות לפחות אחריה באותו עמוד
    const startOn = sel(START_ON, d.startOn, set('startOn'))
    startOn.setAttribute('aria-label', 'הכותרת מתחילה')
    const keepLines = num(
      d.keepLines,
      set('keepLines', v => Math.max(0, Math.min(10, Math.round(v || 0)))),
      1,
      0,
      10
    )
    keepLines.setAttribute('aria-label', 'לפחות שורות אחרי הכותרת')
    pageTab.push(...row('הכותרת מתחילה', startOn), ...row('לפחות שורות אחריה', keepLines))
    pageTab.push(
      el(
        'div',
        { class: 'hint' },
        '"פתיחת פרק" הכללית – בהגדרות › עימוד ספר. כאן לרמת הכותרת הזו בלבד, וגוברת עליה. "לפחות שורות אחריה": 0 – הכלל הרגיל (כותרת לא אחרונה בעמוד).'
      )
    )
  }

  const managementTab = []
  if (manager && !word && para && !noteBody) {
    const name = txt(d.name, set('name'), { required: true, 'aria-label': 'שם הסגנון' })
    const nextOpts = Object.entries(docState.meta.styles.para)
      .filter(([id]) => id !== 'note')
      .map(([id, style]) => [id, style.name || id])
    if (!nextOpts.some(([id]) => id === d.next)) nextOpts.push([d.next, d.next])
    managementTab.push(...row('שם הסגנון', name), ...row('סגנון הפסקה הבאה', sel(nextOpts, d.next, set('next'))))
  }
  if (manager && !word && !para) {
    const decoOpts = Object.entries(HEADING_DECOS)
    if (!decoOpts.some(([key]) => key === d.deco)) decoOpts.push([d.deco, d.deco])
    const numOpts = Object.entries(HEADING_FORMATS)
      .filter(([key]) => key !== 'hier' || key === d.num)
      .map(([key, value]) => [key, value.name])
    if (!numOpts.some(([key]) => key === d.num)) numOpts.push([d.num, d.num])
    managementTab.push(
      ...row('צורת הכותרת', sel(decoOpts, d.deco, set('deco'))),
      ...row('מספור', sel(numOpts, d.num, set('num')))
    )
  }
  const pages = [['גופן', fontTab]]
  if (paraTab.length) pages.push(['פסקה', paraTab])
  if (para && !noteBody) pages.push(['דיבור המתחיל', leadTab])
  if (pageTab.length) pages.push(['עימוד', pageTab])
  if (managementTab.length) pages.push(['ניהול', managementTab])
  const body = el(
    'div',
    { class: 'style-ed' },
    impact,
    el('div', { class: 'style-ed-main' }, innerTabs(pages, manager ? 'styleManagerTab-' + entry.kind : 'styleTab')),
    el(
      'div',
      { class: 'style-preview-box' },
      previewChoice,
      sample,
      para ? next : null,
      el('small', { class: 'style-preview-note' }, 'המחשה בלבד – לפי הערכים שבחרת')
    )
  )
  // תצוגה מקדימה כבר בזמן ההקלדה במספר, לא רק כשעוזבים את השדה
  body.addEventListener('input', e => {
    if (e.target.matches('input[type=number]')) e.target.dispatchEvent(new Event('change'))
  })
  paint()

  function apply() {
    if (!validateStyleFields(body)) return false
    if (manager && !word && para && !noteBody) {
      const name = d.name.trim()
      if (
        !name ||
        Object.entries(docState.meta.styles.para).some(([id, value]) => id !== entry.id && value.name?.trim() === name)
      ) {
        const field = body.querySelector('[aria-label="שם הסגנון"]')
        field?.setCustomValidity('יש לבחור שם ייחודי שאינו ריק')
        validateStyleFields(body)
        field?.setCustomValidity('')
        return false
      }
      st.name = name
      st.next = d.next
    }
    if (manager && !word && !para) {
      st.deco = d.deco
      st.num = d.num
    }
    Object.assign(st, { font: d.font, size: d.size, align: d.align })
    if (para) {
      if (d.lh !== (st.lh || 1.4)) {
        st.lh = d.lh
        delete st.lineExact
      }
      st.spaceBefore = d.spaceBefore
      st.spaceAfter = d.spaceAfter
      if (d.ctxSpace) st.ctxSpace = true
      else {
        delete st.ctxSpace
        delete st.ctx
      }
      if (!noteBody) {
        st.indent2 = d.indent2
        st.firstIndent = d.indent2 ? 0 : d.firstIndent || 0
        st.lastCenter = d.lastCenter
        if (d.lead === 'until') {
          st.lead = 0
          st.leadEnd = '.'
        } else {
          st.lead = +d.lead || 0
          delete st.leadEnd
        }
        if (Object.keys(d.leadFmt).length) st.leadFmt = { ...d.leadFmt }
        else delete st.leadFmt
      }
    }
    if (!word && !noteBody) {
      if (d.cols) st.cols = +d.cols
      else delete st.cols
    }
    if (!para && !word) {
      if (d.startOn) st.startOn = d.startOn
      else delete st.startOn
      if (d.keepLines) st.keepLines = d.keepLines
      else delete st.keepLines
    }
    if (word && st.word) st.wordDirty = true
    editorHooks.metaChanged()
    return true
  }
  return { body, apply, draft: d }
}

export function validateStyleFields(body) {
  const invalid = [...body.querySelectorAll('input, select')].find(field => !field.checkValidity())
  if (!invalid) return true
  const panel = invalid.closest('[role=tabpanel]')
  if (panel?.hidden) {
    const tabs = panel.parentElement
    const index = [...tabs.querySelectorAll(':scope > [role=tabpanel]')].indexOf(panel)
    tabs.querySelectorAll(':scope > .inner-tabs .tab2')[index]?.click()
  }
  invalid.reportValidity()
  return false
}

export function editStyleCard(entry) {
  const { body, apply } = createStyleEditor(entry)
  dialog({
    title: 'עריכת הסגנון · ' + entry.name,
    size: 'mid',
    body,
    buttons: [{ label: 'עדכון הסגנון בחיבור', cls: 'pri', click: apply }, { label: 'ביטול' }]
  })
}
