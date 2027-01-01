// חלון "גוף וביאורים": שלוש אפשרויות הפסקה – הזחת שורה שנייה, דיבור המתחיל, שורה אחרונה במרכז – בטבלה אחת
// לגוף (לפי סגנון הפסקה) ולביאורים (לפי מערכת). הנתונים – אותם שדות שכבר קיימים:
//   גוף: styles.para[k].indent2 / lead / leadEnd / lastCenter
//   ביאורים "בכל התבניות": systems[].smartIndent / lastCenter, והדיבור המתחיל – בכל המדורים של המערכת בכל התבניות
//   ביאורים "רק בתבנית": המדור של המערכת בתבנית הנוכחית – sections[].indent2 / lastCenter / lead / leadN
// במדור ובמערכת הערך נקרא כ"או" (layout/flow/records.js), ולכן ביטול בתבנית אחת של מה שמוגדר לכל התבניות
// מעביר את ההגדרה הכללית לשאר התבניות.
import { leadChars } from './leadfield.js'
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { editorHooks } from '../../ctx/editor.js'
import { TEMPLATES, templateLayout } from '../../doc/model.js'
import { mbLayoutLook } from '../../doc/mblook.js'
import { templateName } from '../../doc/mylayout.js'
import { dialog } from '../dom.js'
import { leadRange } from '../../editor/plugins.js'
import { cssFont } from '../../doc/schema.js'

const MAIN_STYLES = ['body']
const MAIN_ROLES = ['main', 'ext', 'source', 'foot']
export const LEAD_CHOICES = [
  ['none', 'בלי'],
  ['1', 'מילה אחת'],
  ['2', 'שתי מילים'],
  ['3', 'שלוש מילים'],
  ['until', 'עד תו לבחירה']
]
const SAMPLE =
  'ועיקר הדברים כך הוא. ככל שהלימוד מסודר והדברים כתובים בלשון בהירה, אפשר לעיין בהם בנחת ולשוב אליהם בעת הצורך, וכך מתברר הקשר בין הפרטים ובין הכלל.'

// ציורים קטנים: איך כל אפשרות נראית בדף. שורות טקסט מימין לשמאל; החלק שהאפשרות משנה – בצבע ההדגשה
const svg = body =>
  `<svg viewBox="0 0 34 26" width="34" height="26" aria-hidden="true"><g fill="currentColor" opacity=".45">${body[0]}</g><g fill="var(--acc)">${body[1]}</g></svg>`
export const PICTURES = {
  indent2: svg([
    '<rect x="2" y="2" width="30" height="4" rx="1"/><rect x="2" y="11" width="22" height="4" rx="1"/><rect x="2" y="20" width="22" height="4" rx="1"/>',
    '<rect x="27" y="10" width="2" height="15" rx="1"/>'
  ]),
  lead: svg([
    '<rect x="2" y="3" width="17" height="2.5" rx="1"/><rect x="2" y="12" width="30" height="2.5" rx="1"/><rect x="2" y="21" width="30" height="2.5" rx="1"/>',
    '<rect x="21" y="1.5" width="11" height="5.5" rx="1"/>'
  ]),
  lastCenter: svg([
    '<rect x="2" y="2" width="30" height="4" rx="1"/><rect x="2" y="11" width="30" height="4" rx="1"/>',
    '<rect x="9" y="20" width="16" height="4" rx="1"/>'
  ])
}

export const leadOfStyle = st => (st.leadEnd ? 'until' : st.lead ? String(st.lead) : 'none')
export const leadOfSection = sec =>
  !sec || !sec.lead || sec.lead === 'none' ? 'none' : sec.lead === 'until' ? sec.lead : String(sec.leadN || 2)
function setStyleLead(st, v) {
  if (v === 'until') {
    st.lead = 0
    st.leadEnd ||= '.'
  } else {
    st.lead = v === 'none' ? 0 : +v
    delete st.leadEnd
  }
}
/** התווים שמסיימים את הדיבור המתחיל במדור (doc/leadto.js) @param {any} sec @param {string} v */
export function setLeadTo(sec, v) {
  if (v === '.') delete sec.leadTo
  else sec.leadTo = v
}
export function setSectionLead(sec, v) {
  if (v === 'none') sec.lead = 'none'
  else if (v === 'until') sec.lead = v
  else {
    sec.lead = 'words'
    sec.leadN = +v
  }
}

// כל הפריסות של החיבור: הנוכחית והשמורות לשאר התבניות
const allLayouts = meta => [meta.layout, ...Object.values(meta.layouts || {}).filter(L => L && L !== meta.layout)]
const sectionOf = (L, sysId) => (L?.sections || []).find(s => s.systems?.includes(sysId)) || null

/** הערכים שמוצגים לשורה של ביאור, לפי ההיקף */
function noteValues(meta, sys, scope) {
  const sec = sectionOf(meta.layout, sys.id)
  if (scope === 'all')
    return {
      indent2: !!sys.smartIndent,
      lead: leadOfSection(sec),
      leadTo: sec?.leadTo,
      lastCenter: !!sys.lastCenter,
      special: false
    }
  return {
    indent2: !!(sys.smartIndent || sec?.indent2),
    lead: leadOfSection(sec),
    leadTo: sec?.leadTo,
    lastCenter: !!(sys.lastCenter || sec?.lastCenter),
    special: !!(sec && (sec.indent2 || sec.lastCenter))
  }
}

// שינוי של ביאור. field: indent2 | lastCenter | lead
export function setNoteOption(meta, sys, scope, field, value) {
  const sysField = field === 'indent2' ? 'smartIndent' : field
  if (field === 'lead' || field === 'leadTo') {
    const targets = scope === 'all' ? allLayouts(meta) : [meta.layout]
    for (const L of targets) {
      const sec = sectionOf(L, sys.id)
      if (sec && field === 'leadTo') setLeadTo(sec, value)
      else if (sec) setSectionLead(sec, value)
    }
    return
  }
  const here = sectionOf(meta.layout, sys.id)
  if (scope === 'all') {
    sys[sysField] = !!value && value !== 'run' // "במרכז רק בסוף הרצף" קיים רק במדור של תבנית
    // הגדרה כללית מבטלת את ההגדרה המיוחדת של כל תבנית (כדי שהערך שבחרו הוא מה שיודפס)
    for (const L of allLayouts(meta)) {
      const sec = sectionOf(L, sys.id)
      if (sec) delete sec[field]
    }
    return
  }
  if (!here) return
  if (value) here[field] = value
  else {
    delete here[field]
    if (sys[sysField]) {
      // מוגדר לכל התבניות – עובר לשאר התבניות כהגדרה מיוחדת, וכאן מתבטל
      sys[sysField] = false
      for (const L of allLayouts(meta)) {
        const sec = sectionOf(L, sys.id)
        if (sec && sec !== here) sec[field] = true
      }
    }
  }
}

/** "ביאורים כמו בתבנית…": הדיבור המתחיל, ההזחה והשורה האחרונה של המדורים בתבנית קבועה, לפי תפקיד המערכת */
export function notesLikeTemplate(meta, tpl, scope) {
  const ref = mbLayoutLook(templateLayout(tpl, meta.systems))
  for (const sys of meta.systems) {
    if (sys.nestedOnly) continue
    const src = sectionOf(ref, sys.id)
    if (!src) continue
    setNoteOption(meta, sys, scope, 'lead', leadOfSection(src))
    setNoteOption(meta, sys, scope, 'indent2', src.indent2 || false)
    setNoteOption(meta, sys, scope, 'lastCenter', src.lastCenter || false)
  }
}

function preview(box, row) {
  const v = row.values()
  const look = row.look()
  const p = el('p', { class: 'bn-sample' })
  Object.assign(p.style, {
    fontFamily: cssFont(look.font),
    fontSize: (look.size || 12) + 'pt',
    lineHeight: String(look.lh || 1.4),
    textAlignLast: v.lastCenter ? 'center' : 'auto'
  })
  const prefix = row.kind === 'note' ? 'א. ' : ''
  // הדיבור המתחיל – בדיוק כמו בעימוד (leadRange)
  const fake = { forEach: f => f({ isText: true, text: SAMPLE }, 0) }
  const range = v.lead === 'none' ? null : leadRange(fake, +v.lead || 0, v.lead === 'until' ? v.leadTo || '.' : null)
  const bold = range ? SAMPLE.slice(0, range.to) : ''
  const rest = SAMPLE.slice(bold.length)
  // המילה הראשונה בנפרד, כדי למדוד אותה: בהזחת שורה שנייה השורות שאחריה מתחילות מתחת למילה השנייה
  const first = (bold || rest).match(/^\S+\s*/)[0]
  const firstEl = el(bold ? 'b' : 'span', {}, (prefix || '') + first)
  p.append(firstEl)
  if (bold) p.append(el('b', {}, bold.slice(first.length)), rest)
  else p.append(rest.slice(first.length))
  box.replaceChildren(el('div', { class: 'bn-label' }, row.name), p)
  if (v.indent2) {
    const w = firstEl.getBoundingClientRect().width
    p.style.paddingInlineStart = w + 'px'
    p.style.textIndent = -w + 'px'
    p.style.setProperty('--bn-i2', w + 'px')
    p.classList.add('bn-i2')
  }
}

export function bodyNotesDialog() {
  const meta = docState.meta
  if (!meta) return
  let scope = 'all'
  let current = null
  let more = false
  const tplName = templateName(meta) || 'הנוכחית'
  const sample = el('div', { class: 'bn-preview', 'aria-live': 'polite' })
  const table = el('div', { class: 'bn-table' })
  const changed = () => {
    editorHooks.metaChanged()
    draw()
  }

  function rows() {
    const out = []
    const styles = meta.styles.para || {}
    for (const [k, st] of Object.entries(styles)) {
      if (k === 'note' || !st) continue
      out.push({
        id: 'p:' + k,
        kind: 'body',
        main: MAIN_STYLES.includes(k),
        name: k === 'body' ? 'גוף החיבור' : st.name || k,
        look: () => st,
        values: () => ({
          indent2: st.indent2 === true,
          lead: leadOfStyle(st),
          leadTo: st.leadEnd,
          lastCenter: !!st.lastCenter,
          special: false
        }),
        set(field, value) {
          if (field === 'lead') setStyleLead(st, value)
          else if (field === 'leadTo') st.leadEnd = value
          else st[field] = !!value
        }
      })
    }
    const noteLook = styles.note || styles.body || {}
    for (const sys of meta.systems) {
      if (sys.nestedOnly || sys.role === 'review') continue
      out.push({
        id: 's:' + sys.id,
        kind: 'note',
        main: MAIN_ROLES.includes(sys.role),
        name: sys.name,
        look: () => {
          const sec = sectionOf(meta.layout, sys.id)
          return { ...noteLook, font: sec?.font || noteLook.font, size: sec?.fontSize || noteLook.size, lh: sec?.lh }
        },
        values: () => noteValues(meta, sys, scope),
        set: (field, value) => setNoteOption(meta, sys, scope, field, value)
      })
    }
    return out
  }

  function control(row, field) {
    const v = row.values()
    if (field === 'lead') {
      const s = el(
        'select',
        { 'aria-label': 'דיבור המתחיל – ' + row.name, onchange: () => (row.set('lead', s.value), changed()) },
        ...LEAD_CHOICES.map(([k, n]) => el('option', { value: k, selected: v.lead === k }, n))
      )
      const chars = leadChars(s, v.leadTo, x => (row.set('leadTo', x), changed()))
      return el('label', { class: 'bn-cell' }, el('span', { class: 'bn-pic', html: PICTURES.lead }), s, chars)
    }
    const on = v[field]
    const name = field === 'indent2' ? 'הזחת שורה שנייה' : 'שורה אחרונה במרכז'
    return el(
      'button',
      {
        type: 'button',
        class: 'bn-toggle' + (on ? ' on' : ''),
        'aria-pressed': String(on),
        title: name + (on ? ' – פועל' : ' – כבוי'),
        onclick: () => {
          row.set(field, !on)
          changed()
        }
      },
      el('span', { class: 'bn-pic', html: PICTURES[field] }),
      el('span', {}, on ? 'כן' : 'לא')
    )
  }

  function draw() {
    const list = rows()
    if (!current || !list.some(r => r.id === current)) current = list[0]?.id
    const head = el(
      'div',
      { class: 'bn-row bn-head' },
      el('span', {}, ''),
      el('span', {}, 'הזחת שורה שנייה'),
      el('span', {}, 'דיבור המתחיל'),
      el('span', {}, 'שורה אחרונה במרכז')
    )
    table.replaceChildren(head)
    const group = (title, kind) => {
      const items = list.filter(r => r.kind === kind && (more || r.main))
      if (!items.length) return
      table.append(el('div', { class: 'bn-group' }, title))
      for (const r of items) {
        const v = r.values()
        const line = el(
          'div',
          {
            class: 'bn-row' + (r.id === current ? ' sel' : ''),
            onclick: () => {
              current = r.id
              draw()
            }
          },
          el(
            'span',
            { class: 'bn-name' },
            r.name,
            scope === 'tpl' && v.special ? el('small', { class: 'bn-special' }, 'מיוחד לתבנית') : null
          ),
          control(r, 'indent2'),
          control(r, 'lead'),
          control(r, 'lastCenter')
        )
        table.append(line)
      }
    }
    group('גוף', 'body')
    group('ביאורים', 'note')
    const hidden = list.filter(r => !r.main).length
    if (hidden)
      table.append(
        el(
          'button',
          {
            type: 'button',
            class: 'bn-more',
            onclick: () => {
              more = !more
              draw()
            }
          },
          more ? 'פחות' : 'עוד סגנונות ומערכות… (' + hidden + ')'
        )
      )
    const row = list.find(r => r.id === current)
    if (row) preview(sample, row)
    for (const b of scopeBox.querySelectorAll('button')) b.classList.toggle('on', b.dataset.scope === scope)
  }

  const scopeBox = el(
    'div',
    { class: 'bn-scope', role: 'group', 'aria-label': 'חל על' },
    el('span', {}, 'הביאורים –'),
    el('button', { type: 'button', 'data-scope': 'all', onclick: () => ((scope = 'all'), draw()) }, 'בכל התבניות'),
    el(
      'button',
      { type: 'button', 'data-scope': 'tpl', onclick: () => ((scope = 'tpl'), draw()) },
      'רק בתבנית "' + tplName + '"'
    )
  )
  const presets = el(
    'div',
    { class: 'bn-presets' },
    el('span', {}, 'ביאורים כמו ב:'),
    ...Object.entries(TEMPLATES)
      .filter(([k]) => k !== 'parallel')
      .map(([k, t]) =>
        el(
          'button',
          {
            type: 'button',
            class: 'btn sm',
            title: 'הדיבור המתחיל, ההזחה והשורה האחרונה של הביאורים – כמו בתבנית ' + t.name,
            onclick: () => {
              notesLikeTemplate(meta, k, scope)
              changed()
            }
          },
          t.name
        )
      )
  )
  dialog({
    title: 'גוף וביאורים',
    size: 'wide',
    body: el(
      'div',
      { class: 'bn' },
      el('p', { class: 'hint' }, 'מה שבוחרים כאן חל על כל הפסקאות מאותו סוג. התצוגה מימין מראה את השורה המסומנת.'),
      scopeBox,
      el('div', { class: 'bn-main' }, el('div', {}, table, presets), sample)
    ),
    buttons: [{ label: 'סגירה', cls: 'primary' }]
  })
  draw()
}
