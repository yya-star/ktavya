// חלון עריכת סגנון (פסקה, כותרת, גוף הביאורים): העיקר במסך אחד, באותו סדר כמו בחלון "הגדרות פסקה" –
// גופן · צורת הפסקה · ריווח, והשאר בכפתורים שמתחת. מה שלא שייך לסוג הסגנון לא מוצג; התצוגה המקדימה קבועה בצד.
import { leadChars } from './leadfield.js'
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { HEADING_LH } from '../../doc/docstyles.js'
import { renderParagraphPreview } from './stylepreview.js'
import { dialog } from '../dom.js'
import { START_ON } from '../../doc/pagerules.js'
import { specialIndentCtl } from '../dialogs/paragraph.js'
import { checkRow, chk, num, row, sel, txt } from '../dialogs/controls.js'
import { mainAndTopics, innerTabs } from '../dialogs/innertabs.js'
import { leadCountSel, leadLookCtl, ALIGN_OPTS, styleColOpts } from './styleparts.js'
import {
  emphasisFields,
  frameFields,
  headingNumberFields,
  indentFields,
  keyField,
  languageField,
  letterFields,
  lookDraft,
  paraNumberFields,
  tabsFields,
  writeLook
} from './stylelook.js'

export function createStyleEditor(entry, { manager = false, organized = false } = {}) {
  const st = entry.st
  const para = entry.kind === 'para'
  // "גוף הביאורים": הגופן, הגודל והריווח של כל מערכות הביאורים; ההזחה והשורה האחרונה – לכל מערכת בנפרד
  const noteBody = para && entry.id === 'note'
  const word = !!docState.meta.word,
    // בסגנון של Word עיצוב האותיות והמסגרת נשמרים כמו שהם; גוף הביאורים מקבל אותם מהמדור
    formatted = !word && !noteBody
  // טיוטה: השדות נכתבים לסגנון רק ב"עדכון"
  const d = {
    font: st.font || '',
    size: st.size || 12,
    align: st.align || 'right',
    // בכותרת ריק = הרווח הרגיל של כותרות
    lh: st.lh || (para ? 1.4 : HEADING_LH),
    spaceBefore: st.spaceBefore ?? (para ? 0 : null),
    spaceAfter: st.spaceAfter ?? (para ? 0 : null),
    ctxSpace: !!(st.ctxSpace || st.ctx),
    firstIndent: st.firstIndent ?? null,
    indent2: !!st.indent2,
    lastCenter: !!st.lastCenter,
    lead: st.leadEnd ? 'until' : String(st.lead || ''),
    leadEnd: st.leadEnd || '.',
    leadFmt: { ...(st.leadFmt || {}) },
    cols: st.cols ? String(st.cols) : '',
    startOn: st.startOn || '',
    keepLines: st.keepLines || 0,
    dropTop: st.dropTop ?? null,
    name: st.name || entry.name,
    next: st.next || entry.id,
    deco: st.deco || 'plain',
    ...lookDraft(st, para)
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
  const section = name => el('h4', { class: 'frm-sec' }, name)
  const main = [
    section('גופן'),
    ...row('גופן', fontSel),
    ...row('גודל (נק׳)', size),
    ...(formatted ? [emphasisFields(d, paint)] : [])
  ]
  const more = formatted ? [...letterFields(d, paint), ...languageField(d), ...keyField(d, entry.id)] : []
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
    more.push(...row('טעינת עיצוב מחיבור פתוח', from))
  }

  const fontEnd = main.length
  // ---- צורת הפסקה ----
  fields.align = sel(ALIGN_OPTS, d.align, set('align'))
  main.push(section(para ? 'צורת הפסקה' : 'צורת הכותרת'), ...row('יישור', fields.align))
  if (para && !noteBody) {
    const look = leadLookCtl(d.leadFmt, fmt => {
      d.leadFmt = fmt
      paint()
    })
    look[0].textContent = 'עיצוב המילה הראשונה'
    const showLook = () => look.forEach(x => (x.hidden = !d.lead))
    showLook()
    more.unshift(...look)
    const words = leadCountSel(d.lead, v => {
      d.lead = v
      showLook()
      paint()
    })
    const special = specialIndentCtl(
      { firstIndent: d.firstIndent, indent2: d.indent2 },
      ch => {
        d.firstIndent = ch.firstIndent ?? null
        if (ch.hang && !d.indent) d.indent = ch.hang
        d.indent2 = !!ch.indent2
        paint()
      },
      false
    )
    const until = el('label', {}, 'עד אילו תווים'),
      chars = leadChars(words, d.leadEnd, set('leadEnd'), [until])
    main.push(
      ...checkRow('מילה ראשונה', words, { on: '1', off: '', isOn: v => v !== '' }),
      until,
      chars,
      ...checkRow('הזחה מיוחדת', special, { on: 'first', off: 'none', isOn: v => v !== 'none' }),
      ...row('שורה אחרונה במרכז', chk(d.lastCenter, set('lastCenter')))
    )
  }
  if (formatted) more.push(...indentFields(d, paint))

  // ---- ריווח ----
  if (para || formatted) {
    const blank = v => (para ? v || 0 : v)
    const before = num(d.spaceBefore, set('spaceBefore', blank), 0.5, 0, 144),
      after = num(d.spaceAfter, set('spaceAfter', blank), 0.5, 0, 144)
    const lh = num(
      d.lh,
      set('lh', v => v || (para ? 1.4 : HEADING_LH)),
      0.05,
      0.8,
      5
    )
    Object.assign(fields, { spaceBefore: before, spaceAfter: after, lh })
    if (!para) before.placeholder = after.placeholder = 'רגיל'
    main.push(
      section('ריווח'),
      ...row('ריווח שורות (מכפיל)', lh),
      ...row(
        'רווח לפני / אחרי (נק׳)',
        el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } }, before, after)
      ),
      ...(para ? row('בין פסקאות באותו סגנון', chk(d.ctxSpace, set('ctxSpace'), 'בלי רווח לפני ואחרי')) : [])
    )
    before.setAttribute('aria-label', 'רווח לפני (נק׳)')
    after.setAttribute('aria-label', 'רווח אחרי (נק׳)')
  }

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
    keepLines.setAttribute('aria-label', 'שמירה עם הקטע הבא: כמה שורות')
    const dropTop = num(d.dropTop, set('dropTop'), 1, 0, 200)
    dropTop.placeholder = 'רגיל'
    pageTab.push(
      ...row('הכותרת מתחילה', startOn),
      ...row('רווח מראש העמוד (מ״מ)', dropTop),
      ...row('שמירה עם הקטע הבא (שורות)', keepLines)
    )
    pageTab.push(
      el(
        'div',
        { class: 'hint' },
        '"פתיחת פרק" הכללית – בהגדרות › עימוד ספר. כאן לרמת הכותרת הזו בלבד, וגוברת עליה. ' +
          '"רווח מראש העמוד": כותרת שפותחת עמוד חדש מתחילה נמוך יותר, כמו בספרים. ' +
          '"שמירה עם הקטע הבא": כמה שורות ממנו יהיו לפחות באותו עמוד עם הכותרת; 0 – הכלל הרגיל (כותרת לא אחרונה בעמוד).'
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
  const topics = []
  if (formatted) {
    topics.push(['מסגרת', frameFields(d, paint, para)])
    topics.push(['מספור', para ? paraNumberFields(d, paint) : headingNumberFields(d, paint)])
  }
  const tabs = formatted ? tabsFields(d, paint) : []
  if (tabs.length) topics.push(['טאבים', tabs])
  if (pageTab.length) topics.push([para ? 'טורים' : 'עימוד', pageTab])
  if (more.length) topics.push(['עוד הגדרות', more])
  if (managementTab.length) topics.push(['שם הסגנון', managementTab])
  const form = organized
    ? innerTabs([
        ['כללי וגופן', [...managementTab, ...main.slice(0, fontEnd)]],
        ['פסקה וריווח', main.slice(fontEnd)],
        ...(formatted
          ? [['מסגרת ומספור', topics.slice(0, 2).flatMap(([name, nodes]) => [section(name), ...nodes])]]
          : []),
        ...(tabs.length ? [['טאבים', tabs]] : []),
        ...(pageTab.length ? [['עימוד', pageTab]] : []),
        ...(more.length ? [['עוד הגדרות', more]] : [])
      ])
    : mainAndTopics(main, topics)
  const body = el(
    'div',
    { class: 'style-ed' },
    impact,
    el('div', { class: 'style-ed-main' }, form),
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
    if (formatted) {
      writeLook(st, d, para)
      if (!para) {
        st.deco = d.deco
        if (d.lh !== (st.lh || HEADING_LH)) st.lh = d.lh
        for (const k of ['spaceBefore', 'spaceAfter', 'dropTop'])
          if (d[k] != null) st[k] = d[k]
          else delete st[k]
      }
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
          st.leadEnd = d.leadEnd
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
  invalid.closest('.inner-tabs-box > .frm')?.dispatchEvent(new Event('show-panel'))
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
